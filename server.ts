import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, type Content } from '@google/genai';
import { ATLAS_SYSTEM_PROMPT } from './src/atlas/systemPrompt';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

interface IncomingHistoryItem {
  role: 'user' | 'model';
  text: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeHistory(raw: unknown): IncomingHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-20)
    .filter(
      (item): item is IncomingHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item.role === 'user' || item.role === 'model') &&
        typeof item.text === 'string' &&
        item.text.trim().length > 0
    )
    .map((item) => ({
      role: item.role,
      text: item.text.slice(0, 4000),
    }));
}

function mapApiError(err: unknown): { status: number; message: string } {
  const rawMsg = err instanceof Error ? err.message : String(err);
  if (rawMsg === 'MISSING_API_KEY') {
    return {
      status: 503,
      message: 'Atlas needs a Gemini API key in Settings > Secrets before replying.',
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(rawMsg)) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Check Settings > Secrets and try again.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(rawMsg)) {
    return {
      status: 429,
      message: 'Atlas hit a temporary rate limit. Wait a moment and tap Retry.',
    };
  }
  if (/503|UNAVAILABLE|high demand/i.test(rawMsg)) {
    return {
      status: 503,
      message: 'Atlas is temporarily busy due to high model demand. Tap Retry in a moment.',
    };
  }
  if (/NOT_FOUND|404/i.test(rawMsg)) {
    return {
      status: 404,
      message: 'Configured Gemini model was not found.',
    };
  }
  return {
    status: 502,
    message: 'Could not reach Atlas right now. Tap Retry to send again.',
  };
}

async function streamModelResponse(
  ai: GoogleGenAI,
  contents: Content[],
  systemInstruction: string,
  onDelta: (delta: string) => void
): Promise<string> {
  const attempts: Array<{ model: string; thinkingLevel?: ThinkingLevel; delayMs: number }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 0 },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 650 },
    { model: 'gemini-3.1-flash-lite', delayMs: 300 },
  ];

  let lastErr: unknown;

  for (let i = 0; i < attempts.length; i++) {
    const cfg = attempts[i];
    if (cfg.delayMs > 0) {
      await new Promise((r) => setTimeout(r, cfg.delayMs));
    }

    let emittedAny = false;
    let fullText = '';

    try {
      const stream = await ai.models.generateContentStream({
        model: cfg.model,
        contents,
        config: {
          systemInstruction,
          ...(cfg.thinkingLevel
            ? { thinkingConfig: { thinkingLevel: cfg.thinkingLevel } }
            : {}),
        },
      });

      for await (const chunk of stream) {
        const delta = chunk.text;
        if (delta) {
          emittedAny = true;
          fullText += delta;
          onDelta(delta);
        }
      }

      if (fullText.trim()) {
        return fullText;
      }
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRateLimit = /429|RESOURCE_EXHAUSTED/i.test(msg);
      const isTransient =
        isRateLimit ||
        /503|500|UNAVAILABLE|high demand|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg);
      if (emittedAny || !isTransient) {
        throw err;
      }
      if (isRateLimit) {
        while (i + 1 < attempts.length && attempts[i + 1].model === cfg.model) {
          i++;
        }
      }
    }
  }

  throw lastErr ?? new Error('Empty response from model');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.post('/api/atlas/chat', async (req, res) => {
    const body = req.body as {
      userMessage?: unknown;
      history?: unknown;
      contextBlockText?: unknown;
    };

    const userMessage =
      typeof body?.userMessage === 'string' ? body.userMessage.trim().slice(0, 4000) : '';
    const contextBlockText =
      typeof body?.contextBlockText === 'string'
        ? body.contextBlockText.trim().slice(0, 8000)
        : '';

    if (!userMessage) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch (err) {
      const mapped = mapApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
      return;
    }

    const history = sanitizeHistory(body?.history);
    const fullSystemInstruction = contextBlockText
      ? `${ATLAS_SYSTEM_PROMPT}\n\n${contextBlockText}`
      : ATLAS_SYSTEM_PROMPT;

    const contents: Content[] = [
      ...history.map((h) => ({
        role: h.role,
        parts: [{ text: h.text }],
      })),
      {
        role: 'user',
        parts: [{ text: userMessage }],
      },
    ];

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    try {
      const fullText = await streamModelResponse(
        ai,
        contents,
        fullSystemInstruction,
        (delta) => {
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }
      );

      if (!fullText.trim()) {
        res.write(
          `data: ${JSON.stringify({ error: 'Atlas returned an empty response. Tap Retry.' })}\n\n`
        );
        res.end();
        return;
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      console.error('[atlas/chat] stream error:', err instanceof Error ? err.message : err);
      const mapped = mapApiError(err);
      res.write(`data: ${JSON.stringify({ error: mapped.message })}\n\n`);
      res.end();
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Brace server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
