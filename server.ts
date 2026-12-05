import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  ThinkingLevel,
  type Content,
  type FunctionCall,
} from '@google/genai';
import { ATLAS_SYSTEM_PROMPT } from './src/atlas/systemPrompt.ts';
import { ATLAS_FUNCTION_DECLARATIONS } from './src/atlas/toolsSchema.ts';
import { validateAndBuildProposals } from './src/atlas/toolValidator.ts';
import type { AppSnapshotForAtlas } from './src/types/brace';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const distDir = path.resolve(__dirname, 'dist');
const hasDistBuild = fs.existsSync(path.join(distDir, 'index.html'));
const isProd =
  process.env.NODE_ENV === 'production' ||
  (hasDistBuild && process.env.NODE_ENV !== 'development');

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

function normalizeContentsForGemini(
  history: IncomingHistoryItem[],
  userMessage: string
): { contents: Content[]; openingModelContext: string } {
  const remaining = [...history];
  const leadingModels: string[] = [];

  while (remaining.length > 0 && remaining[0].role === 'model') {
    const first = remaining.shift();
    if (first?.text.trim()) {
      leadingModels.push(first.text.trim());
    }
  }

  const openingModelContext =
    leadingModels.length > 0
      ? `RECENT OPENING MESSAGE (read-only context):\n${leadingModels.slice(-2).join('\n')}`
      : '';

  const merged: IncomingHistoryItem[] = [];
  const combined: IncomingHistoryItem[] = [...remaining, { role: 'user', text: userMessage }];

  for (const item of combined) {
    const trimmed = item.text.trim();
    if (!trimmed) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.role === item.role) {
      prev.text = `${prev.text}\n\n${trimmed}`;
    } else {
      merged.push({ role: item.role, text: trimmed });
    }
  }

  const contents: Content[] = merged.map((item) => ({
    role: item.role,
    parts: [{ text: item.text }],
  }));

  return { contents, openingModelContext };
}

function shouldAttemptToolRecovery(
  fullText: string,
  userMessage: string,
  appSnapshot: AppSnapshotForAtlas
): boolean {
  const textLower = fullText.trim();
  const msgTrim = userMessage.trim();
  const isRestricted =
    appSnapshot.profile.ageRange === 'under_18' || Boolean(appSnapshot.profile.healthCaution);

  // Never override a proper safety refusal on restricted weight/calorie plans
  if (
    isRestricted &&
    /\b(?:lose|loss|cut|deficit|burn fat|weight loss)\b/i.test(msgTrim) &&
    /\b(?:cannot|can't|won't|not safe|under 18|strength|consistency)\b/i.test(textLower)
  ) {
    return false;
  }

  // Case A: Model emitted phantom tool/card confirmation language without calling a tool
  if (
    /\b(?:ready to apply|tap apply|confirmation card|here(?:'s| is) the (?:update|plan|report|check-?in|habit)|i(?:'ve| have) (?:added|created|updated|logged|saved|built|set|swapped|paused|resumed|deleted))\b/i.test(
      textLower
    )
  ) {
    return true;
  }

  // If the model asked a genuine clarifying question, let the user answer first
  if (textLower.endsWith('?')) {
    return false;
  }

  // Case B: Unmistakable explicit coaching/edit command that missed calling a tool
  const hasBothSleepAndSoreness =
    /\b(?:sleep|slept|hours?|h|poor|fair|good|great)\b/i.test(msgTrim) &&
    /\b(?:sore|soreness|fresh|mild|moderate|very sore|high)\b/i.test(msgTrim) &&
    /\b(?:check-?in|morning|adjust|slept)\b/i.test(msgTrim);

  if (hasBothSleepAndSoreness) return true;

  if (
    (/\b12[- ]?week\b.*\bgoal\b/i.test(msgTrim) ||
      /\b(?:want to|goal to|help me)\s+(?:lose|gain)\s+\d+(?:\.\d+)?\s*(?:kg|kgs|lb|lbs)\b/i.test(
        msgTrim
      )) &&
    !/\b(?:why|should i|what do you think)\b/i.test(msgTrim)
  ) {
    return true;
  }

  if (
    /\b(?:weekly report|run weekly report|spot plateaus|next week(?:'s|s)? focus)\b/i.test(msgTrim) &&
    !/\b(?:why|how does)\b/i.test(msgTrim)
  ) {
    return true;
  }

  if (
    /^(?:add|create|make|swap|replace|pause|resume|delete)\b/i.test(msgTrim) &&
    !/\?/.test(msgTrim)
  ) {
    return true;
  }

  return false;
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

interface StreamTurnResult {
  fullText: string;
  functionCalls: FunctionCall[];
  modelContent: Content | undefined;
}

async function streamModelResponse(
  ai: GoogleGenAI,
  contents: Content[],
  systemInstruction: string,
  enableTools: boolean,
  onDelta: (delta: string) => void,
  toolConfigMode?: FunctionCallingConfigMode
): Promise<StreamTurnResult> {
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
    const collectedCalls: FunctionCall[] = [];
    const collectedParts: NonNullable<Content['parts']> = [];

    try {
      const stream = await ai.models.generateContentStream({
        model: cfg.model,
        contents,
        config: {
          systemInstruction,
          ...(enableTools
            ? {
                tools: [{ functionDeclarations: ATLAS_FUNCTION_DECLARATIONS }],
                ...(toolConfigMode
                  ? { toolConfig: { functionCallingConfig: { mode: toolConfigMode } } }
                  : {}),
              }
            : {}),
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
        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          for (const fc of chunk.functionCalls) {
            collectedCalls.push(fc);
          }
        }
        const candParts = chunk.candidates?.[0]?.content?.parts;
        if (candParts && candParts.length > 0) {
          for (const p of candParts) {
            collectedParts.push(p);
          }
        }
      }

      if (fullText.trim() || collectedCalls.length > 0) {
        return {
          fullText,
          functionCalls: collectedCalls,
          modelContent:
            collectedParts.length > 0 ? { role: 'model', parts: collectedParts } : undefined,
        };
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

function parseAppSnapshot(raw: unknown): AppSnapshotForAtlas | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<AppSnapshotForAtlas>;
  if (!obj.profile || typeof obj.profile !== 'object') return null;
  return {
    profile: obj.profile,
    habits: Array.isArray(obj.habits) ? obj.habits : [],
    customWorkouts: Array.isArray(obj.customWorkouts) ? obj.customWorkouts : [],
    activeSplitId: obj.activeSplitId ?? null,
    customSplits: Array.isArray(obj.customSplits) ? obj.customSplits : [],
    weekdaySelectionBySplit: obj.weekdaySelectionBySplit ?? {},
    exerciseSwaps: obj.exerciseSwaps ?? {},
    soundEffectsEnabled: Boolean(obj.soundEffectsEnabled),
    reduceMotion: Boolean(obj.reduceMotion),
    activeSplitSchedule: Array.isArray(obj.activeSplitSchedule) ? obj.activeSplitSchedule : [],
    focusedSplitId:
      typeof obj.focusedSplitId === 'string'
        ? obj.focusedSplitId
        : obj.focusedSplitId === null
        ? null
        : undefined,
    focusedSplitSchedule: Array.isArray(obj.focusedSplitSchedule)
      ? obj.focusedSplitSchedule
      : undefined,
    todayCheckIn: obj.todayCheckIn ?? null,
    goalPlan: obj.goalPlan ?? null,
    weeklyReports: Array.isArray(obj.weeklyReports) ? obj.weeklyReports : [],
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '2mb' }));
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && typeof err === 'object' && ('type' in err || 'status' in err)) {
      const status = Number((err as { status?: number }).status) || 400;
      const type = String((err as { type?: string }).type || '');
      const message =
        type === 'entity.too.large'
          ? 'Atlas request payload was too large. Try clearing old chat history and retry.'
          : 'Invalid request payload sent to Atlas.';
      if (req.path.startsWith('/api/')) {
        res.status(status).json({ error: message });
        return;
      }
    }
    next(err);
  });

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.post('/api/atlas/chat', async (req, res) => {
    const body = req.body as {
      userMessage?: unknown;
      history?: unknown;
      contextBlockText?: unknown;
      allowAtlasEdits?: unknown;
      appSnapshot?: unknown;
    };

    const userMessage =
      typeof body?.userMessage === 'string' ? body.userMessage.trim().slice(0, 4000) : '';
    const contextBlockText =
      typeof body?.contextBlockText === 'string'
        ? body.contextBlockText.trim().slice(0, 24000)
        : '';
    const allowAtlasEdits = body?.allowAtlasEdits !== false;
    const appSnapshot = parseAppSnapshot(body?.appSnapshot);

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
    const { contents, openingModelContext } = normalizeContentsForGemini(history, userMessage);
    const fullSystemInstruction = [
      ATLAS_SYSTEM_PROMPT,
      contextBlockText,
      openingModelContext,
    ]
      .filter(Boolean)
      .join('\n\n');

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    if (req.httpVersionMajor < 2) {
      res.setHeader('Connection', 'keep-alive');
    }
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientClosed = false;
    const writeSse = (payload: Record<string, unknown>) => {
      if (!clientClosed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };
    const writeComment = (comment: string) => {
      if (!clientClosed && !res.writableEnded) {
        res.write(`: ${comment}\n\n`);
      }
    };

    writeComment('connected');
    const keepAliveTimer = setInterval(() => {
      writeComment('ping');
    }, 12000);

    const cleanup = () => {
      if (!res.writableFinished) {
        clientClosed = true;
      }
      clearInterval(keepAliveTimer);
    };
    res.on('close', cleanup);

    const toolsEnabled = allowAtlasEdits && Boolean(appSnapshot);

    try {
      let bufferedPreToolText = '';
      const turn1 = await streamModelResponse(
        ai,
        contents,
        fullSystemInstruction,
        toolsEnabled,
        (delta) => {
          bufferedPreToolText += delta;
          writeSse({ delta });
        }
      );

      if (turn1.functionCalls.length > 0 && appSnapshot) {
        const validation = validateAndBuildProposals({
          toolCalls: turn1.functionCalls.map((fc) => ({
            id: fc.id,
            name: fc.name,
            args: (fc.args ?? {}) as Record<string, unknown>,
          })),
          latestUserMessage: userMessage,
          appSnapshot,
          allowAtlasEdits,
        });

        if (validation.ok && validation.proposalCard) {
          if (!bufferedPreToolText.trim()) {
            const intro =
              validation.proposalCard.isDestructiveBulk
                ? 'Please review this change carefully before applying.'
                : 'Here is the update ready to apply.';
            writeSse({ delta: intro });
          }
          writeSse({ proposal: validation.proposalCard });
          writeSse({ done: true });
          res.end();
          return;
        }

        // Validation rejected tool call(s): if recoverable, ask model once to fix with functionResponse
        if (validation.shouldRetryWithModel && turn1.modelContent && validation.toolErrorDetails) {
          if (bufferedPreToolText) {
            writeSse({ replaceText: '' });
          }
          const retryContents: Content[] = [
            ...contents,
            turn1.modelContent,
            {
              role: 'user',
              parts: validation.toolErrorDetails.map((errItem) => ({
                functionResponse: {
                  id: errItem.id,
                  name: errItem.name,
                  response: { error: errItem.error },
                },
              })),
            },
          ];

          const turn2 = await streamModelResponse(
            ai,
            retryContents,
            fullSystemInstruction,
            allowAtlasEdits,
            (delta) => {
              writeSse({ delta });
            }
          );

          if (turn2.functionCalls.length > 0) {
            const validation2 = validateAndBuildProposals({
              toolCalls: turn2.functionCalls.map((fc) => ({
                id: fc.id,
                name: fc.name,
                args: (fc.args ?? {}) as Record<string, unknown>,
              })),
              latestUserMessage: userMessage,
              appSnapshot,
              allowAtlasEdits,
            });
            if (validation2.ok && validation2.proposalCard) {
              if (!turn2.fullText.trim()) {
                writeSse({ delta: 'Here is the updated change to review.' });
              }
              writeSse({ proposal: validation2.proposalCard });
            } else if (validation2.rejectionReason) {
              writeSse({ replaceText: validation2.rejectionReason });
            }
          } else if (!turn2.fullText.trim() && validation.rejectionReason) {
            writeSse({ delta: validation.rejectionReason });
          }

          writeSse({ done: true });
          res.end();
          return;
        }

        // Non-retryable block (e.g. XP, mark done, minor calorie deficit, editing off)
        if (validation.rejectionReason) {
          writeSse({ replaceText: validation.rejectionReason });
        }
        writeSse({ done: true });
        res.end();
        return;
      }

      // Recover from phantom text-only tool claims or missed explicit tool calls
      if (
        toolsEnabled &&
        appSnapshot &&
        turn1.functionCalls.length === 0 &&
        shouldAttemptToolRecovery(turn1.fullText, userMessage, appSnapshot)
      ) {
        const recoveryContents: Content[] = [
          ...contents,
          turn1.modelContent ?? { role: 'model', parts: [{ text: turn1.fullText }] },
          {
            role: 'user',
            parts: [
              {
                text:
                  'You did not invoke a tool function call yet. Call the appropriate tool function right now with exact parameters so the confirmation card appears. Do not reply with prose without calling the tool.',
              },
            ],
          },
        ];

        const recoveryTurn = await streamModelResponse(
          ai,
          recoveryContents,
          fullSystemInstruction,
          true,
          () => {
            // Buffer prose until validated
          },
          FunctionCallingConfigMode.ANY
        );

        if (recoveryTurn.functionCalls.length > 0) {
          const validation2 = validateAndBuildProposals({
            toolCalls: recoveryTurn.functionCalls.map((fc) => ({
              id: fc.id,
              name: fc.name,
              args: (fc.args ?? {}) as Record<string, unknown>,
            })),
            latestUserMessage: userMessage,
            appSnapshot,
            allowAtlasEdits,
          });

          if (validation2.ok && validation2.proposalCard) {
            const intro =
              recoveryTurn.fullText.trim() ||
              (validation2.proposalCard.isDestructiveBulk
                ? 'Please review this change carefully before applying.'
                : 'Here is the update ready to apply.');
            writeSse({ replaceText: intro });
            writeSse({ proposal: validation2.proposalCard });
            writeSse({ done: true });
            res.end();
            return;
          }

          if (validation2.rejectionReason) {
            writeSse({ replaceText: validation2.rejectionReason });
            writeSse({ done: true });
            res.end();
            return;
          }
        }
      }

      if (!turn1.fullText.trim()) {
        writeSse({ error: 'Atlas returned an empty response. Tap Retry.' });
        res.end();
        return;
      }

      writeSse({ done: true });
      res.end();
    } catch (err) {
      console.error('[atlas/chat] stream error:', err instanceof Error ? err.message : err);
      const mapped = mapApiError(err);
      writeSse({ error: mapped.message });
      if (!res.writableEnded) res.end();
    } finally {
      clearInterval(keepAliveTimer);
    }
  });

  app.post('/api/atlas/confirm', async (req, res) => {
    const body = req.body as {
      appliedSummary?: unknown;
      failedItems?: unknown;
      personality?: unknown;
      mentionUndo?: unknown;
    };
    const appliedSummary =
      typeof body?.appliedSummary === 'string' ? body.appliedSummary.trim().slice(0, 1000) : '';
    const failedItems = Array.isArray(body?.failedItems) ? body.failedItems.map(String) : [];
    const personality = typeof body?.personality === 'string' ? body.personality : 'Balanced';
    const mentionUndo = Boolean(body?.mentionUndo);

    if (!appliedSummary && failedItems.length === 0) {
      res.status(400).json({ error: 'Result summary required.' });
      return;
    }

    const fallbackText =
      failedItems.length > 0 && !appliedSummary
        ? `Could not apply that change (${failedItems[0]}).`
        : `${appliedSummary}.${mentionUndo ? ' Tap Undo anytime if you want to revert.' : ''}`;

    try {
      const ai = getGeminiClient();
      const prompt = [
        `Coach tone: ${personality}.`,
        `The user tapped Apply on your confirmation card.`,
        appliedSummary ? `Applied changes: ${appliedSummary}.` : 'No changes succeeded.',
        failedItems.length > 0 ? `Failed changes: ${failedItems.join('; ')}.` : '',
        mentionUndo
          ? `Reply in ONE short natural sentence confirming what changed, and briefly mention they can tap Undo.`
          : `Reply in ONE short natural sentence confirming what changed. Do NOT mention Undo.`,
        `Report any failure honestly and never say failed items worked.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          systemInstruction:
            'You are Atlas in Brace. Reply with exactly one short plain-text confirmation sentence.',
        },
      });
      const reply = response.text?.trim() || fallbackText;
      res.json({ reply });
    } catch {
      res.json({ reply: fallbackText });
    }
  });

  if (!isProd) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base.startsWith('workbox-')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Brace server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
