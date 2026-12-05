import { EXERCISE_LIBRARY } from '../data/exercises.ts';
import type {
  AtlasPersonality,
  DailyCheckIn,
  DailyWorkoutAdjustment,
  ExercisePlateauSignal,
  GoalCheckpoint,
  GoalPlanCategory,
  Habit,
  HabitCompletionRecord,
  SleepQuality,
  SorenessLevel,
  TwelveWeekGoalPlan,
  UnitSystem,
  UserProfile,
  WeightEntry,
  WorkoutAdjustmentMode,
  WorkoutLog,
  WorkoutSessionRecord,
} from '../types/brace.ts';
import { formatWeightDisplay } from './bodyStats.ts';
import { getLocalDateKey, shiftLocalDateKey } from './xp.ts';

export const SLEEP_QUALITY_LABELS: Record<SleepQuality, string> = {
  poor: 'Poor (<5.5h)',
  fair: 'Fair (6–6.5h)',
  good: 'Good (7–8h)',
  great: 'Great (8h+)',
};

export const SORENESS_LEVEL_LABELS: Record<SorenessLevel, string> = {
  none: 'Fresh',
  mild: 'Mild',
  moderate: 'Moderate',
  high: 'Very sore',
};

export const DEFAULT_SLEEP_HOURS_BY_QUALITY: Record<SleepQuality, number> = {
  poor: 5.0,
  fair: 6.5,
  good: 7.5,
  great: 8.5,
};

export function diffDaysBetweenKeys(startKey: string, endKey: string): number {
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((endUtc - startUtc) / (24 * 60 * 60 * 1000));
}

export function getLocalWeekRangeKeys(todayKey: string = getLocalDateKey()): {
  weekStartKey: string;
  weekEndKey: string;
} {
  const [y, m, d] = todayKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const jsDay = dt.getDay();
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const weekStartKey = shiftLocalDateKey(todayKey, offsetToMonday);
  return {
    weekStartKey,
    weekEndKey: shiftLocalDateKey(weekStartKey, 6),
  };
}

export function computeDailyWorkoutAdjustment(params: {
  sleepQuality: SleepQuality;
  sleepHours?: number;
  soreness: SorenessLevel;
  personality?: AtlasPersonality;
  todaySessionName?: string;
  isRestDay?: boolean;
  overrideMode?: WorkoutAdjustmentMode;
}): DailyWorkoutAdjustment {
  const {
    sleepQuality,
    sleepHours = DEFAULT_SLEEP_HOURS_BY_QUALITY[sleepQuality],
    soreness,
    personality = 'Balanced',
    todaySessionName = "today's session",
    isRestDay = false,
    overrideMode,
  } = params;

  let mode: WorkoutAdjustmentMode = overrideMode ?? 'normal';

  if (!overrideMode) {
    const lowSleep = sleepQuality === 'poor' || sleepHours < 5.5;
    const shortSleep = sleepQuality === 'fair' || sleepHours < 6.5;

    if (lowSleep && (soreness === 'high' || soreness === 'moderate')) {
      mode = 'recovery';
    } else if (soreness === 'high' || lowSleep) {
      mode = 'lighter';
    } else if (shortSleep && soreness === 'moderate') {
      mode = 'lighter';
    } else if (
      sleepQuality === 'great' &&
      sleepHours >= 7.5 &&
      (soreness === 'none' || soreness === 'mild')
    ) {
      mode = 'push';
    } else {
      mode = 'normal';
    }
  }

  const sessionLabel =
    isRestDay || !todaySessionName || /^rest(\s+day)?$/i.test(todaySessionName.trim())
      ? "today's session"
      : todaySessionName;

  if (mode === 'recovery') {
    const atlasSummary =
      personality === 'Tough'
        ? `Sleep (${sleepHours}h) and ${soreness} soreness call for smart recovery on ${sessionLabel}—halve sets, move crisp weight, live to push later.`
        : personality === 'Gentle'
        ? `With ${sleepHours}h sleep and ${soreness} soreness, let’s turn ${sessionLabel} into an easy recovery flow with half the sets and extra rest.`
        : `Because sleep was ${sleepQuality} (${sleepHours}h) and soreness is ${soreness}, I scaled ${sessionLabel} to recovery volume with extra rest.`;

    return {
      mode: 'recovery',
      setMultiplier: 0.5,
      maxSetsPerExercise: 2,
      extraRestSeconds: 30,
      headline: 'Recovery mode · Half sets & RPE 6',
      guidance:
        'Sets capped at 2 per exercise with +30s rest. Drop working weight ~15% and stop well shy of failure.',
      atlasSummary,
    };
  }

  if (mode === 'lighter') {
    const atlasSummary =
      personality === 'Tough'
        ? `You’re carrying fatigue (${sleepHours}h sleep, ${soreness} soreness). Trimmed ${sessionLabel} by ~30%—hit clean technique and stay fresh.`
        : personality === 'Gentle'
        ? `Good catch checking in. I trimmed ~30% of sets on ${sessionLabel} so you keep your momentum without burning out.`
        : `Adjusted ${sessionLabel} to lighter volume (~70% sets, +15s rest) to match your ${sleepQuality} sleep and ${soreness} soreness.`;

    return {
      mode: 'lighter',
      setMultiplier: 0.7,
      maxSetsPerExercise: 3,
      extraRestSeconds: 15,
      headline: 'Lighter volume · ~70% sets & RPE 7',
      guidance:
        'Trimmed volume (~30% fewer sets) with +15s rest. Keep 2–3 clean reps in reserve on every set.',
      atlasSummary,
    };
  }

  if (mode === 'push') {
    const atlasSummary =
      personality === 'Tough'
        ? `Great recovery (${sleepHours}h sleep, ${soreness} soreness). Attack ${sessionLabel} and earn +1 rep or +2.5 on your lead lift.`
        : personality === 'Gentle'
        ? `You slept great (${sleepHours}h) and feel fresh. Enjoy ${sessionLabel}—if warm-ups feel crisp, chase a top-end rep today.`
        : `Great readiness (${sleepHours}h sleep, ${soreness} soreness). Full sets unlocked for ${sessionLabel}—push for progressive overload.`;

    return {
      mode: 'push',
      setMultiplier: 1.0,
      maxSetsPerExercise: null,
      extraRestSeconds: 0,
      headline: 'High readiness · Push for top reps',
      guidance:
        'Full programmed sets. Aim for the top of your rep range or a small load progression on primary lifts.',
      atlasSummary,
    };
  }

  const atlasSummary =
    personality === 'Tough'
      ? `Solid baseline (${sleepHours}h sleep, ${soreness} soreness). Run ${sessionLabel} as written and hit every rep cleanly.`
      : personality === 'Gentle'
      ? `Steady baseline (${sleepHours}h sleep, ${soreness} soreness). ${sessionLabel} stays right as planned today.`
      : `Checked in (${sleepHours}h sleep, ${soreness} soreness). Running ${sessionLabel} at full standard volume.`;

  return {
    mode: 'normal',
    setMultiplier: 1.0,
    maxSetsPerExercise: null,
    extraRestSeconds: 0,
    headline: 'Standard plan · Full sets (RPE 7–8)',
    guidance: 'Run today’s session as programmed with controlled tempo and planned rest.',
    atlasSummary,
  };
}

export function buildTwelveWeekGoalPlan(params: {
  title: string;
  category: GoalPlanCategory;
  startWeightKg?: number;
  targetWeightDeltaKg?: number;
  weeklyTargetSummary?: string;
  checkpointNotes?: string[];
  startDateKey?: string;
  units?: UnitSystem;
  nowIso?: string;
}): TwelveWeekGoalPlan {
  const {
    title,
    category,
    startWeightKg,
    targetWeightDeltaKg,
    weeklyTargetSummary,
    checkpointNotes = [],
    startDateKey = getLocalDateKey(),
    units = 'metric',
    nowIso = new Date().toISOString(),
  } = params;

  const hasWeightGoal =
    typeof startWeightKg === 'number' &&
    Number.isFinite(startWeightKg) &&
    typeof targetWeightDeltaKg === 'number' &&
    Number.isFinite(targetWeightDeltaKg) &&
    Math.abs(targetWeightDeltaKg) >= 0.2;

  const cleanDelta = hasWeightGoal ? Math.round(targetWeightDeltaKg! * 10) / 10 : undefined;
  const targetWeightKg =
    hasWeightGoal && cleanDelta !== undefined
      ? Math.round((startWeightKg! + cleanDelta) * 10) / 10
      : undefined;

  const checkpointWeeks = [3, 6, 9, 12];
  const defaultTitles = [
    'Week 3 · Base momentum',
    'Week 6 · Midpoint check',
    'Week 9 · Lock in pace',
    'Week 12 · Final milestone',
  ];

  const checkpoints: GoalCheckpoint[] = checkpointWeeks.map((weekNum, idx) => {
    const fraction = weekNum / 12;
    const targetDateKey = shiftLocalDateKey(startDateKey, weekNum * 7);
    const cpWeight =
      hasWeightGoal && cleanDelta !== undefined
        ? Math.round((startWeightKg! + cleanDelta * fraction) * 10) / 10
        : undefined;

    const customNote =
      typeof checkpointNotes[idx] === 'string' && checkpointNotes[idx].trim()
        ? checkpointNotes[idx].trim().slice(0, 90)
        : undefined;

    let targetMetricLabel = customNote ?? defaultTitles[idx];
    if (cpWeight !== undefined && cleanDelta !== undefined) {
      const stepDeltaKg = Math.round(cleanDelta * fraction * 10) / 10;
      const sign = stepDeltaKg > 0 ? '+' : '';
      const deltaDisplay =
        units === 'metric'
          ? `${sign}${stepDeltaKg} kg`
          : `${sign}${Math.round(stepDeltaKg * 2.20462)} lbs`;
      targetMetricLabel = `Target ${formatWeightDisplay(cpWeight, units)} (${deltaDisplay})`;
    }

    return {
      id: `cp_w${weekNum}_${startDateKey}`,
      weekNumber: weekNum,
      targetDateKey,
      title: customNote ?? defaultTitles[idx],
      ...(cpWeight !== undefined ? { targetWeightKg: cpWeight } : {}),
      targetMetricLabel,
      completed: false,
    };
  });

  return {
    id: `goal_plan_${Date.now()}`,
    title: title.trim().slice(0, 80),
    category,
    startDateKey,
    targetDateKey: shiftLocalDateKey(startDateKey, 84),
    ...(typeof startWeightKg === 'number' ? { startWeightKg: Math.round(startWeightKg * 10) / 10 } : {}),
    ...(cleanDelta !== undefined ? { targetWeightDeltaKg: cleanDelta } : {}),
    ...(targetWeightKg !== undefined ? { targetWeightKg } : {}),
    weeklyTargetSummary:
      weeklyTargetSummary?.trim() ||
      (cleanDelta !== undefined
        ? `Aim for ~${Math.abs(Math.round((cleanDelta / 12) * 100) / 100)} kg/week with consistent sessions and habits`
        : 'Hit your weekly split sessions and 80%+ daily habits'),
    checkpoints,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface EvaluatedCheckpoint extends GoalCheckpoint {
  status: 'completed' | 'current' | 'upcoming';
}

export interface GoalPlanEvaluation {
  currentWeek: number;
  daysElapsed: number;
  timeProgressRatio: number;
  overallProgressRatio: number;
  weightDeltaSoFarKg: number | null;
  paceStatus: 'ahead' | 'on_track' | 'behind';
  paceLabel: string;
  completedCount: number;
  totalCheckpoints: number;
  checkpoints: EvaluatedCheckpoint[];
  nextCheckpoint: EvaluatedCheckpoint | null;
}

export function evaluateGoalPlanProgress(
  plan: TwelveWeekGoalPlan,
  params: {
    currentWeightKg?: number;
    workoutSessions: WorkoutSessionRecord[];
    completions: HabitCompletionRecord[];
    habits: Habit[];
    todayKey?: string;
  }
): GoalPlanEvaluation {
  const {
    currentWeightKg,
    workoutSessions,
    completions,
    habits,
    todayKey = getLocalDateKey(),
  } = params;

  const rawElapsed = diffDaysBetweenKeys(plan.startDateKey, todayKey);
  const daysElapsed = Math.max(0, Math.min(84, rawElapsed));
  const currentWeek = Math.min(12, Math.max(1, Math.floor(daysElapsed / 7) + 1));
  const timeProgressRatio = Math.min(1, Math.max(0, daysElapsed / 84));

  const hasWeightGoal =
    typeof plan.startWeightKg === 'number' &&
    typeof plan.targetWeightDeltaKg === 'number' &&
    Math.abs(plan.targetWeightDeltaKg) >= 0.2 &&
    typeof currentWeightKg === 'number';

  let weightDeltaSoFarKg: number | null = null;
  let overallProgressRatio = timeProgressRatio;
  let paceStatus: 'ahead' | 'on_track' | 'behind' = 'on_track';
  let paceLabel = 'On track';

  if (hasWeightGoal) {
    const startW = plan.startWeightKg!;
    const targetDelta = plan.targetWeightDeltaKg!;
    weightDeltaSoFarKg = Math.round((currentWeightKg! - startW) * 10) / 10;
    const rawRatio = weightDeltaSoFarKg / targetDelta;
    overallProgressRatio = Math.min(1, Math.max(0, rawRatio));

    if (daysElapsed < 7 && overallProgressRatio <= 0.05) {
      paceStatus = 'on_track';
      paceLabel = 'Week 1 underway';
    } else if (overallProgressRatio >= timeProgressRatio + 0.08) {
      paceStatus = 'ahead';
      paceLabel = 'Ahead of pace';
    } else if (overallProgressRatio + 0.12 < timeProgressRatio) {
      paceStatus = 'behind';
      paceLabel = 'Needs adjustment';
    } else {
      paceStatus = 'on_track';
      paceLabel = 'On pace';
    }
  } else {
    const sessionsSinceStart = workoutSessions.filter((s) => s.dateKey >= plan.startDateKey).length;
    const expectedWorkouts = Math.max(1, Math.round((daysElapsed / 7) * 3));
    const activeHabitCount = Math.max(1, habits.filter((h) => h.accepted && !h.paused).length);
    const compsSinceStart = completions.filter((c) => c.dateKey >= plan.startDateKey).length;
    const expectedHabitComps = Math.max(1, activeHabitCount * Math.max(1, daysElapsed));
    const consistencyScore = Math.min(
      1,
      (Math.min(1, sessionsSinceStart / expectedWorkouts) +
        Math.min(1, compsSinceStart / expectedHabitComps)) /
        2
    );
    overallProgressRatio = Math.min(1, Math.max(timeProgressRatio * 0.65, consistencyScore * (Math.max(1, currentWeek) / 12)));
    if (consistencyScore >= 0.85) {
      paceStatus = 'ahead';
      paceLabel = 'Strong consistency';
    } else if (consistencyScore < 0.45 && daysElapsed >= 7) {
      paceStatus = 'behind';
      paceLabel = 'Rebuild rhythm';
    } else {
      paceStatus = 'on_track';
      paceLabel = 'On track';
    }
  }

  let foundFirstPending = false;
  const evaluatedCheckpoints: EvaluatedCheckpoint[] = plan.checkpoints.map((cp) => {
    let isDone = Boolean(cp.completed);
    if (!isDone && hasWeightGoal && typeof cp.targetWeightKg === 'number') {
      if (plan.targetWeightDeltaKg! < 0 && currentWeightKg! <= cp.targetWeightKg + 0.1) {
        isDone = true;
      } else if (plan.targetWeightDeltaKg! > 0 && currentWeightKg! >= cp.targetWeightKg - 0.1) {
        isDone = true;
      }
    } else if (!isDone && !hasWeightGoal && currentWeek > cp.weekNumber) {
      isDone = true;
    }

    let status: 'completed' | 'current' | 'upcoming';
    if (isDone) {
      status = 'completed';
    } else if (!foundFirstPending) {
      foundFirstPending = true;
      status = 'current';
    } else {
      status = 'upcoming';
    }

    return {
      ...cp,
      completed: isDone,
      status,
    };
  });

  const completedCount = evaluatedCheckpoints.filter((c) => c.completed).length;
  const nextCheckpoint =
    evaluatedCheckpoints.find((c) => c.status === 'current') ??
    evaluatedCheckpoints.find((c) => !c.completed) ??
    null;

  return {
    currentWeek,
    daysElapsed,
    timeProgressRatio,
    overallProgressRatio,
    weightDeltaSoFarKg,
    paceStatus,
    paceLabel,
    completedCount,
    totalCheckpoints: evaluatedCheckpoints.length,
    checkpoints: evaluatedCheckpoints,
    nextCheckpoint,
  };
}

export interface WeeklyAnalysisSnapshot {
  weekStartKey: string;
  weekEndKey: string;
  workoutsCompleted: number;
  workoutsTarget: number;
  habitCompletionPct: number;
  avgSleepHours: number | null;
  weightDeltaKg: number | null;
  plateaus: ExercisePlateauSignal[];
  wins: string[];
}

export function analyzeWeeklyTrainingAndPlateaus(params: {
  workoutLogs: WorkoutLog[];
  workoutSessions: WorkoutSessionRecord[];
  habits: Habit[];
  completions: HabitCompletionRecord[];
  checkIns: DailyCheckIn[];
  weightHistory: WeightEntry[];
  profile: UserProfile;
  todayKey?: string;
}): WeeklyAnalysisSnapshot {
  const {
    workoutLogs,
    workoutSessions,
    habits,
    completions,
    checkIns,
    weightHistory,
    profile,
    todayKey = getLocalDateKey(),
  } = params;

  const { weekStartKey, weekEndKey } = getLocalWeekRangeKeys(todayKey);
  const window7Start = shiftLocalDateKey(todayKey, -6);

  const sessionsThisWeek = workoutSessions.filter(
    (s) => s.dateKey >= weekStartKey && s.dateKey <= todayKey
  );
  const workoutsCompleted = sessionsThisWeek.length;
  const workoutsTarget = Math.max(1, profile.weeklyWorkoutTarget || profile.daysPerWeek || 3);

  const activeHabits = habits.filter((h) => h.accepted && !h.paused);
  const activeIds = new Set(activeHabits.map((h) => h.id));
  const comps7d = completions.filter(
    (c) => c.dateKey >= window7Start && c.dateKey <= todayKey && activeIds.has(c.habitId)
  ).length;
  const possible7d = Math.max(1, activeHabits.length * 7);
  const habitCompletionPct =
    activeHabits.length > 0 ? Math.min(100, Math.round((comps7d / possible7d) * 100)) : 0;

  const recentCheckIns = checkIns.filter(
    (ci) => ci.dateKey >= window7Start && ci.dateKey <= todayKey
  );
  const avgSleepHours =
    recentCheckIns.length > 0
      ? Math.round(
          (recentCheckIns.reduce((acc, c) => acc + c.sleepHours, 0) / recentCheckIns.length) * 10
        ) / 10
      : null;

  let weightDeltaKg: number | null = null;
  if (weightHistory.length >= 2) {
    const sortedWeights = [...weightHistory].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    const latest = sortedWeights[sortedWeights.length - 1];
    const baseline =
      [...sortedWeights]
        .reverse()
        .find((w) => diffDaysBetweenKeys(w.dateKey, latest.dateKey) >= 5) ?? sortedWeights[0];
    if (baseline && baseline.id !== latest.id) {
      weightDeltaKg = Math.round((latest.weightKg - baseline.weightKg) * 10) / 10;
    }
  }

  // Plateau detection across consecutive exercise logs
  const sortedLogs = [...workoutLogs].sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const historyByEx = new Map<
    string,
    Array<{ exerciseName: string; topWeight: number; bestReps: number }>
  >();

  for (const log of sortedLogs) {
    for (const ex of log.exercises) {
      const completedSets = ex.sets.filter((s) => s.completed);
      if (completedSets.length === 0) continue;
      const topWeight = Math.max(...completedSets.map((s) => s.weight));
      const setsAtTop = completedSets.filter((s) => s.weight === topWeight);
      const bestReps = Math.max(...setsAtTop.map((s) => s.reps));
      const list = historyByEx.get(ex.exerciseId) ?? [];
      list.push({ exerciseName: ex.exerciseName, topWeight, bestReps });
      historyByEx.set(ex.exerciseId, list);
    }
  }

  const plateaus: ExercisePlateauSignal[] = [];
  for (const [exerciseId, entries] of historyByEx.entries()) {
    if (entries.length < 2) continue;
    const latest = entries[entries.length - 1];
    let stalledCount = 1;
    for (let i = entries.length - 2; i >= 0; i--) {
      const prev = entries[i];
      if (prev.topWeight === latest.topWeight && prev.bestReps >= latest.bestReps) {
        stalledCount += 1;
      } else {
        break;
      }
    }

    if (stalledCount >= 2) {
      const exMeta = EXERCISE_LIBRARY.find((e) => e.id === exerciseId);
      const unitLabel = profile.units === 'imperial' ? 'lbs' : 'kg';
      const stepLabel = profile.units === 'imperial' ? '+5 lbs' : '+2.5 kg';
      const altHint = exMeta?.easierAlternative
        ? `or rotate to ${exMeta.easierAlternative} for a fresh stimulus`
        : 'or add +1 set with 2 min rest';

      plateaus.push({
        exerciseId,
        exerciseName: latest.exerciseName,
        sessionsStalled: stalledCount,
        lastTopWeightKg: latest.topWeight,
        lastReps: latest.bestReps,
        suggestion:
          latest.topWeight > 0
            ? `Stalled at ${latest.topWeight} ${unitLabel} × ${latest.bestReps} across ${stalledCount} sessions—microload ${stepLabel} on set 1 ${altHint}.`
            : `Stalled at ${latest.bestReps} reps across ${stalledCount} sessions—add 2 reps or slow the eccentric 3s.`,
      });
    }
  }

  const wins: string[] = [];
  if (workoutsCompleted >= workoutsTarget) {
    wins.push(`Hit your weekly workout target (${workoutsCompleted}/${workoutsTarget} sessions)`);
  } else if (workoutsCompleted > 0) {
    wins.push(`Logged ${workoutsCompleted} training ${workoutsCompleted === 1 ? 'session' : 'sessions'} this week`);
  }
  if (habitCompletionPct >= 75) {
    wins.push(`Strong habit follow-through (${habitCompletionPct}% over the past 7 days)`);
  } else if (comps7d > 0) {
    wins.push(`Completed ${comps7d} habit check-ins over the past 7 days`);
  }
  if (recentCheckIns.length >= 3) {
    wins.push(`Checked in ${recentCheckIns.length} mornings to regulate fatigue`);
  }

  // Consistency plateau fallback if weighted exercise logs haven't shown lift stalls
  if (plateaus.length === 0 && workoutsCompleted < Math.max(1, workoutsTarget - 1) && recentCheckIns.length === 0 && habitCompletionPct < 55) {
    plateaus.push({
      exerciseId: 'consistency_stall',
      exerciseName: 'Weekly consistency',
      sessionsStalled: 1,
      lastTopWeightKg: 0,
      lastReps: 0,
      suggestion: 'Anchor one short session and morning check-in to restart momentum next week.',
    });
  }

  return {
    weekStartKey,
    weekEndKey,
    workoutsCompleted,
    workoutsTarget,
    habitCompletionPct,
    avgSleepHours,
    weightDeltaKg,
    plateaus,
    wins,
  };
}
