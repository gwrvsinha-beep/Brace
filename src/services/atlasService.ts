import { formatContextBlockForPrompt } from '../atlas/systemPrompt';
import type {
  AppSnapshotForAtlas,
  AtlasContextBlock,
  AtlasProposalCard,
  ChatMessage,
  DailyCheckIn,
  Habit,
  HabitCompletionRecord,
  TwelveWeekGoalPlan,
  UserProfile,
  WeeklyReport,
  WeightEntry,
  WorkoutLog,
  WorkoutSessionRecord,
} from '../types/brace';
import {
  analyzeWeeklyTrainingAndPlateaus,
  evaluateGoalPlanProgress,
} from '../utils/atlasCoaching';
import { getLevelForXp, getLocalDateKey, shiftLocalDateKey } from '../utils/xp';

export interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AtlasStreamRequest {
  userMessage: string;
  historyBeforeUser: ChatMessage[];
  contextBlock: AtlasContextBlock;
  allowAtlasEdits?: boolean;
  appSnapshot?: AppSnapshotForAtlas;
  onDelta?: (accumulatedText: string) => void;
  signal?: AbortSignal;
}

export interface AtlasStreamResponse {
  reply: string;
  proposal?: AtlasProposalCard;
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
    workoutLogs?: WorkoutLog[];
    dailyCheckIns?: DailyCheckIn[];
    goalPlan?: TwelveWeekGoalPlan | null;
    weeklyReports?: WeeklyReport[];
    weightHistory?: WeightEntry[];
    fullHistory: ChatMessage[];
    activeSplit?: AtlasContextBlock['activeSplit'];
    focusedSplit?: AtlasContextBlock['focusedSplit'];
    customSplits?: AtlasContextBlock['customSplits'];
    customWorkouts?: AtlasContextBlock['customWorkouts'];
    allowAtlasEdits?: boolean;
    todayKey?: string;
  }): AtlasContextBlock;
  sendMessageStream(req: AtlasStreamRequest): Promise<AtlasStreamResponse>;
  confirmAppliedChanges(params: {
    appliedSummary: string;
    failedItems: string[];
    personality: UserProfile['atlasPersonality'];
    mentionUndo: boolean;
  }): Promise<string>;
  getDailyTip(
    profile: UserProfile,
    streak: number,
    completedToday: number,
    totalHabits: number
  ): string;
}

function summarizeTopics(messages: ChatMessage[]): string {
  if (!Array.isArray(messages) || messages.length === 0) return '';
  const topics = new Set<string>();
  const combined = messages
    .map((m) => (typeof m?.content === 'string' ? m.content.toLowerCase() : ''))
    .join(' ');
  if (/week|split|schedule|plan/.test(combined)) topics.add('weekly training split');
  if (/15|quick|short|express/.test(combined)) topics.add('short express workouts');
  if (/meal|protein|eat|food|nutrition/.test(combined)) topics.add('nutrition and protein habits');
  if (/motivat|tired|slip|missed|hard/.test(combined)) topics.add('consistency and habit scaling');
  if (/knee|back|shoulder|pain|injury/.test(combined)) topics.add('joint-friendly modifications');
  const topicText =
    topics.size > 0 ? Array.from(topics).join(', ') : 'general training check-ins';
  return `Covered ${messages.length} earlier messages focusing on ${topicText}.`;
}

export async function readAtlasSseStreamDetailed(
  body: ReadableStream<Uint8Array>,
  onDelta?: (accumulated: string) => void
): Promise<{ reply: string; proposal?: AtlasProposalCard }> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';
  let proposal: AtlasProposalCard | undefined;

  const processLines = (lines: string[]) => {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadText = line.slice(5).trim();
      if (!payloadText) continue;

      let parsed: {
        delta?: string;
        replaceText?: string;
        proposal?: AtlasProposalCard;
        error?: string;
        done?: boolean;
      };
      try {
        parsed = JSON.parse(payloadText) as {
          delta?: string;
          replaceText?: string;
          proposal?: AtlasProposalCard;
          error?: string;
          done?: boolean;
        };
      } catch {
        continue;
      }

      if (parsed.error) {
        throw new Error(parsed.error);
      }

      if (typeof parsed.replaceText === 'string') {
        accumulated = parsed.replaceText;
        onDelta?.(accumulated);
      }

      if (parsed.delta) {
        accumulated += parsed.delta;
        onDelta?.(accumulated);
      }

      if (parsed.proposal) {
        proposal = parsed.proposal;
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      if (buffer.trim()) {
        processLines(buffer.split('\n'));
      }
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    processLines(lines);
  }

  return { reply: accumulated.trim(), proposal };
}

export async function readAtlasSseStream(
  body: ReadableStream<Uint8Array>,
  onDelta?: (accumulated: string) => void
): Promise<string> {
  const { reply } = await readAtlasSseStreamDetailed(body, onDelta);
  return reply;
}

export const atlasService: AtlasService = {
  buildRollingSummary(olderMessages) {
    return summarizeTopics(olderMessages);
  },

  buildConversationHistory(messages) {
    if (!Array.isArray(messages)) return [];
    return messages
      .filter((m) => m && m.status !== 'failed' && typeof m.content === 'string' && m.content.trim().length > 0)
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
    workoutLogs = [],
    dailyCheckIns = [],
    goalPlan = null,
    weeklyReports = [],
    weightHistory = [],
    fullHistory,
    activeSplit,
    focusedSplit,
    customSplits,
    customWorkouts,
    allowAtlasEdits = true,
    todayKey = getLocalDateKey(),
  }) {
    const levelInfo = getLevelForXp(totalXp);
    const activeHabits = habits.filter((h) => h.accepted && !h.paused);
    const pausedHabits = habits.filter((h) => h.accepted && h.paused);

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

    const todayCheckInEntry = dailyCheckIns.find((c) => c.dateKey === todayKey) ?? null;
    const evaluatedGoal = goalPlan
      ? evaluateGoalPlanProgress(goalPlan, {
          currentWeightKg: profile.bodyStats?.weightKg,
          workoutSessions,
          completions,
          habits,
          todayKey,
        })
      : null;
    const weeklyAnalysis = analyzeWeeklyTrainingAndPlateaus({
      workoutLogs,
      workoutSessions,
      habits,
      completions,
      checkIns: dailyCheckIns,
      weightHistory,
      profile,
      todayKey,
    });
    const latestReport = weeklyReports[0] ?? null;

    return {
      name: profile.name || 'Athlete',
      goal: profile.goal,
      experience: profile.experience,
      daysPerWeek: profile.daysPerWeek,
      equipment: profile.equipment,
      injuriesOrLimits: profile.injuriesOrLimits,
      ageRange: profile.ageRange,
      healthCaution: Boolean(profile.healthCaution),
      bodyStats: profile.bodyStats,
      units: profile.units,
      sessionMinutes: profile.sessionMinutes,
      diet: profile.diet,
      personality: profile.atlasPersonality,
      allowAtlasEdits,
      levelName: levelInfo.current.name,
      levelNumber: levelInfo.current.level,
      totalXp,
      currentStreak,
      activeHabits: activeHabits.map((h) => ({
        id: h.id,
        title: h.title,
        difficulty: h.difficulty,
        trigger: h.trigger,
        category: h.category,
      })),
      pausedHabits: pausedHabits.map((h) => ({
        id: h.id,
        title: h.title,
        difficulty: h.difficulty,
        trigger: h.trigger,
        category: h.category,
        paused: true,
      })),
      last7DaysCompletions,
      recentWorkouts,
      customWorkouts,
      activeSplit,
      ...(focusedSplit ? { focusedSplit } : {}),
      customSplits,
      todayCheckIn: todayCheckInEntry
        ? {
            dateKey: todayCheckInEntry.dateKey,
            sleepQuality: todayCheckInEntry.sleepQuality,
            sleepHours: todayCheckInEntry.sleepHours,
            soreness: todayCheckInEntry.soreness,
            adjustmentMode: todayCheckInEntry.adjustment.mode,
            adjustmentHeadline: todayCheckInEntry.adjustment.headline,
          }
        : null,
      goalPlan:
        goalPlan && evaluatedGoal
          ? {
              title: goalPlan.title,
              category: goalPlan.category,
              currentWeek: evaluatedGoal.currentWeek,
              startWeightKg: goalPlan.startWeightKg,
              currentWeightKg: profile.bodyStats?.weightKg,
              targetWeightKg: goalPlan.targetWeightKg,
              nextCheckpoint: evaluatedGoal.nextCheckpoint
                ? {
                    weekNumber: evaluatedGoal.nextCheckpoint.weekNumber,
                    title: evaluatedGoal.nextCheckpoint.title,
                    targetMetricLabel: evaluatedGoal.nextCheckpoint.targetMetricLabel,
                    completed: evaluatedGoal.nextCheckpoint.completed,
                  }
                : undefined,
              completedCheckpoints: evaluatedGoal.completedCount,
              totalCheckpoints: evaluatedGoal.totalCheckpoints,
            }
          : null,
      weeklyAnalysis,
      latestWeeklyReport: latestReport
        ? {
            weekStartKey: latestReport.weekStartKey,
            nextWeekFocus: latestReport.nextWeekFocus,
            summary: latestReport.summary,
          }
        : null,
      rollingSummary,
    };
  },

  async sendMessageStream({
    userMessage,
    historyBeforeUser,
    contextBlock,
    allowAtlasEdits = true,
    appSnapshot,
    onDelta,
    signal,
  }) {
    const history = this.buildConversationHistory(historyBeforeUser);
    const contextBlockText = formatContextBlockForPrompt(contextBlock);

    const response = await fetch('/api/atlas/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
      body: JSON.stringify({
        userMessage,
        history,
        contextBlockText,
        allowAtlasEdits,
        appSnapshot,
      }),
    });

    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (response.redirected || contentType.includes('text/html')) {
      throw new Error(
        'Your browser session needs a quick refresh to connect to Atlas. Reload this tab and tap Retry.'
      );
    }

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

    if (contentType.includes('application/json')) {
      const jsonBody = (await response.json()) as {
        reply?: string;
        proposal?: AtlasProposalCard;
        error?: string;
      };
      if (jsonBody.error) {
        throw new Error(jsonBody.error);
      }
      const jsonReply = jsonBody.reply?.trim() || '';
      if (!jsonReply && !jsonBody.proposal) {
        throw new Error('Atlas returned an empty response. Tap Retry.');
      }
      if (jsonReply) onDelta?.(jsonReply);
      return {
        reply: jsonReply || 'Here is the update ready to apply.',
        proposal: jsonBody.proposal,
        historySentCount: history.length,
        contextBlockText,
      };
    }

    if (!response.body) {
      throw new Error('Streaming response unavailable. Tap Retry.');
    }

    const { reply, proposal } = await readAtlasSseStreamDetailed(response.body, onDelta);
    if (!reply && !proposal) {
      throw new Error('Atlas returned an empty response. Tap Retry.');
    }

    return {
      reply: reply || 'Here is the update ready to apply.',
      proposal,
      historySentCount: history.length,
      contextBlockText,
    };
  },

  async confirmAppliedChanges({ appliedSummary, failedItems, personality, mentionUndo }) {
    const fallback =
      failedItems.length > 0 && !appliedSummary
        ? `Could not apply that change (${failedItems[0]}).`
        : `${appliedSummary}.${mentionUndo ? ' Tap Undo anytime if you want to revert.' : ''}`;

    try {
      const response = await fetch('/api/atlas/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ appliedSummary, failedItems, personality, mentionUndo }),
      });
      if (!response.ok) return fallback;
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (response.redirected || !contentType.includes('application/json')) return fallback;
      const data = (await response.json()) as { reply?: string };
      return data.reply?.trim() || fallback;
    } catch {
      return fallback;
    }
  },

  getDailyTip(profile, streak, completedToday, totalHabits) {
    const tone = profile.atlasPersonality;

    if (totalHabits > 0 && completedToday === totalHabits) {
      if (tone === 'Tough') {
        return `All ${totalHabits} habits cleared. Recover well tonight and hit tomorrow's first trigger without hesitation.`;
      }
      if (tone === 'Gentle') {
        return `All ${totalHabits} habits done for today. Take a breath, recover well tonight, and let tomorrow start easy.`;
      }
      return `All ${totalHabits} habits cleared today. Keep your evening recovery light and protect tomorrow's first trigger.`;
    }

    if (streak >= 14) {
      if (tone === 'Tough') {
        return `${streak}-day streak active. Do not coast now—knock out your next habit trigger early and keep the standard high.`;
      }
      if (tone === 'Gentle') {
        return `${streak} days in a row—steady effort pays off. Keep today's next step light and approachable.`;
      }
      return `${streak}-day streak active. Keep intensity measured today and lock in your next habit trigger early.`;
    }

    if (tone === 'Tough') {
      return 'Show up before motivation does: complete one habit trigger in the next hour.';
    }
    if (tone === 'Gentle') {
      return 'Shrink the friction today. Even 5 minutes of movement counts toward your steady baseline.';
    }
    return 'Anchor your next habit right after a routine you already do—consistency beats intensity every week.';
  },
};
