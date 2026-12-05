import {
  ANTI_CHEAT_RULES,
  BONUS_XP,
  HABIT_XP,
  LEVEL_CURVE_CONFIG,
  WORKOUT_XP,
} from '../config/xp.config.ts';
import type {
  Habit,
  HabitCompletionRecord,
  HabitDifficulty,
  LevelDefinition,
  LevelProgressInfo,
  XpEvent,
} from '../types/brace';

/**
 * Formats a Date into local YYYY-MM-DD using the device's local timezone.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Adds/subtracts days from a local YYYY-MM-DD key safely without UTC drift.
 */
export function shiftLocalDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

/**
 * Computes all 7 level thresholds dynamically from LEVEL_CURVE_CONFIG.
 * Gap 1 = 500, then alternating +70, +45, +70, +45, +70:
 * 0, 500, 1070, 1685, 2370, 3100, 3900.
 */
export function computeLevelDefinitions(): LevelDefinition[] {
  const { initialGap, alternatingIncrements, levels } = LEVEL_CURVE_CONFIG;
  const result: LevelDefinition[] = [];
  let runningTotal = 0;
  let currentGap = initialGap;

  for (let i = 0; i < levels.length; i++) {
    const seed = levels[i];
    const isLast = i === levels.length - 1;
    const gapToNext = isLast ? null : currentGap;

    result.push({
      level: seed.level,
      name: seed.name,
      minXp: runningTotal,
      gapToNext,
      accentHex: seed.accentHex,
      description: seed.description,
      visualSummary: seed.visualSummary,
    });

    if (!isLast) {
      runningTotal += currentGap;
      const increment = alternatingIncrements[i % alternatingIncrements.length];
      currentGap += increment;
    }
  }

  return result;
}

export const LEVEL_DEFINITIONS: LevelDefinition[] = computeLevelDefinitions();

export function getLevelForXp(rawTotalXp: number): LevelProgressInfo {
  const totalXp = Math.max(0, Math.floor(rawTotalXp));
  let currentIdx = 0;

  for (let i = 0; i < LEVEL_DEFINITIONS.length; i++) {
    if (totalXp >= LEVEL_DEFINITIONS[i].minXp) {
      currentIdx = i;
    }
  }

  const current = LEVEL_DEFINITIONS[currentIdx];
  const next = currentIdx < LEVEL_DEFINITIONS.length - 1 ? LEVEL_DEFINITIONS[currentIdx + 1] : null;

  if (!next) {
    return {
      current,
      next: null,
      totalXp,
      xpIntoLevel: totalXp - current.minXp,
      xpRequiredForNext: null,
      progressRatio: 1,
      isMaxLevel: true,
    };
  }

  const span = next.minXp - current.minXp;
  const xpIntoLevel = totalXp - current.minXp;
  const progressRatio = Math.min(1, Math.max(0, xpIntoLevel / span));

  return {
    current,
    next,
    totalXp,
    xpIntoLevel,
    xpRequiredForNext: span,
    progressRatio,
    isMaxLevel: false,
  };
}

export function detectLevelUp(previousXp: number, nextXp: number): LevelDefinition | null {
  const prevInfo = getLevelForXp(previousXp);
  const nextInfo = getLevelForXp(nextXp);
  if (nextInfo.current.level > prevInfo.current.level) {
    // Returns highest level reached even if one action crosses multiple levels
    return nextInfo.current;
  }
  return null;
}

export function getHabitXpAmount(difficulty: HabitDifficulty): number {
  return HABIT_XP[difficulty];
}

export function getWorkoutXpAmount(durationSeconds: number): number {
  if (durationSeconds < ANTI_CHEAT_RULES.minWorkoutDurationSeconds) {
    return 0;
  }
  const minutes = durationSeconds / 60;
  if (minutes < 20) return WORKOUT_XP.under20Min;
  if (minutes <= 45) return WORKOUT_XP.between20And45Min;
  return WORKOUT_XP.over45Min;
}

export function hasHabitXpForDay(
  xpEvents: XpEvent[],
  habitId: string,
  dateKey: string
): boolean {
  return xpEvents.some(
    (evt) =>
      evt.type === 'habit' &&
      evt.referenceId === habitId &&
      evt.dateKey === dateKey
  );
}

export function getWorkoutXpCountForDay(xpEvents: XpEvent[], dateKey: string): number {
  return xpEvents.filter(
    (evt) => evt.type === 'workout' && evt.dateKey === dateKey
  ).length;
}

export interface AwardHabitResult {
  events: XpEvent[];
  totalAwarded: number;
  newStreak: number;
  streakMilestoneReached: number | null;
}

/**
 * Evaluates current habit streak based on local calendar days.
 * A missed day resets the streak; XP and levels are never lost.
 */
export function computeHabitStreak(
  completions: HabitCompletionRecord[],
  habits: Habit[],
  todayKey: string = getLocalDateKey()
): number {
  const acceptedIds = new Set(habits.filter((h) => h.accepted).map((h) => h.id));
  if (acceptedIds.size === 0) return 0;

  const activeDates = new Set(
    completions
      .filter((c) => acceptedIds.has(c.habitId))
      .map((c) => c.dateKey)
  );

  let cursor = todayKey;
  if (!activeDates.has(cursor)) {
    const yesterday = shiftLocalDateKey(todayKey, -1);
    if (!activeDates.has(yesterday)) {
      return 0;
    }
    cursor = yesterday;
  }

  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = shiftLocalDateKey(cursor, -1);
  }
  return streak;
}

function evaluateDailyAndStreakBonuses(params: {
  allHabits: Habit[];
  completionsAfterToggle: HabitCompletionRecord[];
  existingEvents: XpEvent[];
  dateKey: string;
  nowIso: string;
  streakBefore: number;
}): {
  events: XpEvent[];
  bonusAwarded: number;
  newStreak: number;
  streakMilestoneReached: number | null;
} {
  const {
    allHabits,
    completionsAfterToggle,
    existingEvents,
    dateKey,
    nowIso,
    streakBefore,
  } = params;

  const events: XpEvent[] = [];
  let bonusAwarded = 0;

  const acceptedHabits = allHabits.filter((h) => h.accepted && !h.paused);
  const completedTodayIds = new Set(
    completionsAfterToggle
      .filter((c) => c.dateKey === dateKey)
      .map((c) => c.habitId)
  );

  const allCompletedToday =
    acceptedHabits.length > 0 &&
    acceptedHabits.every((h) => completedTodayIds.has(h.id));

  const alreadyAwardedAllBonus = existingEvents.some(
    (e) => e.type === 'all_habits_bonus' && e.dateKey === dateKey
  );

  if (allCompletedToday && !alreadyAwardedAllBonus) {
    events.push({
      id: `xp_all_habits_${dateKey}_${Date.now()}`,
      type: 'all_habits_bonus',
      label: 'All daily habits completed',
      amount: BONUS_XP.allDailyHabitsCompleted,
      timestamp: nowIso,
      dateKey,
    });
    bonusAwarded += BONUS_XP.allDailyHabitsCompleted;
  }

  const newStreak = computeHabitStreak(completionsAfterToggle, allHabits, dateKey);
  let streakMilestoneReached: number | null = null;

  const milestoneBonus = BONUS_XP.streaks[newStreak];
  if (milestoneBonus && newStreak > streakBefore) {
    const milestoneRef = `streak_${newStreak}_${dateKey}`;
    const alreadyAwardedMilestone = existingEvents.some(
      (e) => e.type === 'streak_bonus' && e.referenceId === `streak_${newStreak}`
    );
    if (!alreadyAwardedMilestone) {
      events.push({
        id: `xp_${milestoneRef}_${Date.now()}`,
        type: 'streak_bonus',
        label: `${newStreak}-Day Streak Milestone`,
        amount: milestoneBonus,
        timestamp: nowIso,
        dateKey,
        referenceId: `streak_${newStreak}`,
      });
      bonusAwarded += milestoneBonus;
      streakMilestoneReached = newStreak;
    }
  }

  return {
    events,
    bonusAwarded,
    newStreak,
    streakMilestoneReached,
  };
}

export function evaluateHabitCompletionXp(params: {
  habit: Habit;
  allHabits: Habit[];
  completionsAfterToggle: HabitCompletionRecord[];
  existingEvents: XpEvent[];
  dateKey: string;
  nowIso: string;
  streakBefore: number;
}): AwardHabitResult {
  const {
    habit,
    allHabits,
    completionsAfterToggle,
    existingEvents,
    dateKey,
    nowIso,
    streakBefore,
  } = params;

  const events: XpEvent[] = [];
  let totalAwarded = 0;

  // Anti-cheat: each habit awards XP once per local day
  if (!hasHabitXpForDay(existingEvents, habit.id, dateKey)) {
    const baseXp = getHabitXpAmount(habit.difficulty);
    events.push({
      id: `xp_habit_${habit.id}_${dateKey}_${Date.now()}`,
      type: 'habit',
      label: `${habit.title} (${habit.difficulty})`,
      amount: baseXp,
      timestamp: nowIso,
      dateKey,
      referenceId: habit.id,
    });
    totalAwarded += baseXp;
  }

  const bonuses = evaluateDailyAndStreakBonuses({
    allHabits,
    completionsAfterToggle,
    existingEvents,
    dateKey,
    nowIso,
    streakBefore,
  });

  return {
    events: [...events, ...bonuses.events],
    totalAwarded: totalAwarded + bonuses.bonusAwarded,
    newStreak: bonuses.newStreak,
    streakMilestoneReached: bonuses.streakMilestoneReached,
  };
}

export function evaluateWorkoutXp(params: {
  workoutId: string;
  workoutTitle: string;
  durationSeconds: number;
  existingEvents: XpEvent[];
  weeklyWorkoutCountAfter: number;
  weeklyWorkoutTarget: number;
  dateKey: string;
  nowIso: string;
}): { events: XpEvent[]; totalAwarded: number; cappedReason?: string } {
  const {
    workoutId,
    workoutTitle,
    durationSeconds,
    existingEvents,
    weeklyWorkoutCountAfter,
    weeklyWorkoutTarget,
    dateKey,
    nowIso,
  } = params;

  if (durationSeconds < ANTI_CHEAT_RULES.minWorkoutDurationSeconds) {
    return {
      events: [],
      totalAwarded: 0,
      cappedReason: 'Workouts under 5 minutes log recovery credit without XP.',
    };
  }

  const sessionsToday = getWorkoutXpCountForDay(existingEvents, dateKey);
  if (sessionsToday >= ANTI_CHEAT_RULES.maxWorkoutXpSessionsPerDay) {
    return {
      events: [],
      totalAwarded: 0,
      cappedReason: 'Daily limit of 2 XP-eligible workouts reached.',
    };
  }

  const events: XpEvent[] = [];
  const workoutXp = getWorkoutXpAmount(durationSeconds);
  events.push({
    id: `xp_workout_${workoutId}_${Date.now()}`,
    type: 'workout',
    label: `${workoutTitle} (${Math.round(durationSeconds / 60)} min)`,
    amount: workoutXp,
    timestamp: nowIso,
    dateKey,
    referenceId: workoutId,
  });

  let totalAwarded = workoutXp;

  // Weekly goal bonus check (once per ISO week / rolling 7-day window)
  const weekStartKey = shiftLocalDateKey(dateKey, -6);
  const alreadyAwardedWeekly = existingEvents.some(
    (e) =>
      e.type === 'weekly_goal_bonus' &&
      e.dateKey >= weekStartKey &&
      e.dateKey <= dateKey
  );

  if (!alreadyAwardedWeekly && weeklyWorkoutCountAfter >= weeklyWorkoutTarget) {
    events.push({
      id: `xp_weekly_goal_${dateKey}_${Date.now()}`,
      type: 'weekly_goal_bonus',
      label: `Weekly workout goal (${weeklyWorkoutTarget} sessions)`,
      amount: BONUS_XP.weeklyGoalCompleted,
      timestamp: nowIso,
      dateKey,
    });
    totalAwarded += BONUS_XP.weeklyGoalCompleted;
  }

  return { events, totalAwarded };
}

export function sumXpEvents(xpEvents: XpEvent[]): number {
  return xpEvents.reduce((acc, e) => acc + e.amount, 0);
}
