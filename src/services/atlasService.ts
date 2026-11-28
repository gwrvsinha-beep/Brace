import { formatContextBlockForPrompt } from '../atlas/systemPrompt';
import type {
  AtlasContextBlock,
  ChatMessage,
  Habit,
  HabitCompletionRecord,
  UserProfile,
  WorkoutSessionRecord,
} from '../types/brace';
import { getLevelForXp, getLocalDateKey, shiftLocalDateKey } from '../utils/xp';

export interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AtlasStreamRequest {
  userMessage: string;
  historyBeforeUser: ChatMessage[];
  contextBlock: AtlasContextBlock;
  onDelta?: (accumulatedText: string) => void;
  signal?: AbortSignal;
}

export interface AtlasStreamResponse {
  reply: string;
  historySentCount: number;
  contextBlockText: string;
}

export interface AtlasService {
  buildRollingSummary(olderMessages: ChatMessage[]): string;
  buildConversationHistory(messages: ChatMessage[]): HistoryTurn[];
  buildContextBlock(params: {
    profile: UserProfile;
    totalXp: number;
    currentStreak: number;
    habits: Habit[];
    completions: HabitCompletionRecord[];
    workoutSessions: WorkoutSessionRecord[];
    fullHistory: ChatMessage[];
    activeSplit?: AtlasContextBlock['activeSplit'];
    todayKey?: string;
  }): AtlasContextBlock;
  sendMessageStream(req: AtlasStreamRequest): Promise<AtlasStreamResponse>;
  getDailyTip(
    profile: UserProfile,
    streak: number,
    completedToday: number,
    totalHabits: number
  ): string;
}

function summarizeTopics(messages: ChatMessage[]): string {
  if (messages.length === 0) return '';
  const topics = new Set<string>();
  const combined = messages.map((m) => m.content.toLowerCase()).join(' ');
  if (/week|split|schedule|plan/.test(combined)) topics.add('weekly training split');
  if (/15|quick|short|express/.test(combined)) topics.add('short express workouts');
  if (/meal|protein|eat|food|nutrition/.test(combined)) topics.add('nutrition and protein habits');
  if (/motivat|tired|slip|missed|hard/.test(combined)) topics.add('consistency and habit scaling');
  if (/knee|back|shoulder|pain|injury/.test(combined)) topics.add('joint-friendly modifications');
  const topicText =
    topics.size > 0 ? Array.from(topics).join(', ') : 'general training check-ins';
  return `Covered ${messages.length} earlier messages focusing on ${topicText}.`;
}

export async function readAtlasSseStream(
  body: ReadableStream<Uint8Array>,
  onDelta?: (accumulated: string) => void
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadText = line.slice(5).trim();
      if (!payloadText) continue;

      let parsed: { delta?: string; error?: string; done?: boolean };
      try {
        parsed = JSON.parse(payloadText) as { delta?: string; error?: string; done?: boolean };
      } catch {
        continue;
      }

      if (parsed.error) {
        throw new Error(parsed.error);
      }

      if (parsed.delta) {
        accumulated += parsed.delta;
        onDelta?.(accumulated);
      }
    }
  }

  return accumulated.trim();
}

export const atlasService: AtlasService = {
  buildRollingSummary(olderMessages) {
    return summarizeTopics(olderMessages);
  },

  buildConversationHistory(messages) {
    return messages
      .filter((m) => m.status !== 'failed' && m.content.trim().length > 0)
      .slice(-20)
      .map((m) => ({
        role: m.role === 'atlas' ? 'model' : 'user',
        text: m.content,
      }));
  },

  buildContextBlock({
    profile,
    totalXp,
    currentStreak,
    habits,
    completions,
    workoutSessions,
    fullHistory,
    activeSplit,
    todayKey = getLocalDateKey(),
  }) {
    const levelInfo = getLevelForXp(totalXp);
    const activeHabits = habits.filter((h) => h.accepted);

    const last7DaysCompletions = Array.from({ length: 7 }, (_, i) => {
      const dk = shiftLocalDateKey(todayKey, -(6 - i));
      const completedCount = completions.filter(
        (c) => c.dateKey === dk && activeHabits.some((h) => h.id === c.habitId)
      ).length;
      return {
        dateKey: dk,
        completedCount,
        totalHabits: activeHabits.length,
      };
    });

    const recentWorkouts = workoutSessions
      .slice(-6)
      .reverse()
      .map((s) => ({
        title: s.workoutTitle,
        category: s.category,
        durationMinutes: Math.max(1, Math.round(s.durationSeconds / 60)),
        dateKey: s.dateKey,
      }));

    const validHistory = fullHistory.filter((m) => m.status !== 'failed');
    const olderMessages =
      validHistory.length > 20 ? validHistory.slice(0, validHistory.length - 20) : [];
    const rollingSummary = summarizeTopics(olderMessages);

    return {
      name: profile.name || 'Athlete',
      goal: profile.goal,
      experience: profile.experience,
      daysPerWeek: profile.daysPerWeek,
      equipment: profile.equipment,
      injuriesOrLimits: profile.injuriesOrLimits,
      ageRange: profile.ageRange,
      personality: profile.atlasPersonality,
      levelName: levelInfo.current.name,
      levelNumber: levelInfo.current.level,
      totalXp,
      currentStreak,
      activeHabits: activeHabits.map((h) => ({
        title: h.title,
        difficulty: h.difficulty,
        trigger: h.trigger,
        category: h.category,
      })),
      last7DaysCompletions,
      recentWorkouts,
      activeSplit,
      rollingSummary,
    };
  },

  async sendMessageStream({
    userMessage,
    historyBeforeUser,
    contextBlock,
    onDelta,
    signal,
  }) {
    const history = this.buildConversationHistory(historyBeforeUser);
    const contextBlockText = formatContextBlockForPrompt(contextBlock);

    const response = await fetch('/api/atlas/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal,
      body: JSON.stringify({
        userMessage,
        history,
        contextBlockText,
      }),
    });

    if (!response.ok) {
      let errorMsg = 'Could not reach Atlas right now. Tap Retry.';
      try {
        const errBody = (await response.json()) as { error?: string };
        if (errBody?.error) errorMsg = errBody.error;
      } catch {
        // Ignore JSON parse failure on non-JSON error responses
      }
      throw new Error(errorMsg);
    }

    if (!response.body) {
      throw new Error('Streaming response unavailable. Tap Retry.');
    }

    const reply = await readAtlasSseStream(response.body, onDelta);
    if (!reply) {
      throw new Error('Atlas returned an empty response. Tap Retry.');
    }

    return {
      reply,
      historySentCount: history.length,
      contextBlockText,
    };
  },

  getDailyTip(profile, streak, completedToday, totalHabits) {
    if (totalHabits > 0 && completedToday === totalHabits) {
      return `All ${totalHabits} habits cleared today. Keep your evening recovery light and protect tomorrow's first trigger.`;
    }
    if (streak >= 14) {
      return `${streak}-day streak active. Keep intensity measured today and lock in your next habit trigger early.`;
    }
    if (profile.atlasPersonality === 'Tough') {
      return 'Show up before motivation does: complete one habit trigger in the next hour.';
    }
    if (profile.atlasPersonality === 'Gentle') {
      return 'Shrink the friction today. Even 5 minutes of movement counts toward your steady baseline.';
    }
    return 'Anchor your next habit right after a routine you already do—consistency beats intensity every week.';
  },
};
