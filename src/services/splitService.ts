import {
  PROGRESSIVE_OVERLOAD_CONFIG,
  resolveRepScheme,
} from '../config/repSchemes.config';
import { EXERCISE_LIBRARY } from '../data/exercises';
import { RECOVERY_TIPS, TRAINING_SPLITS, WEEKDAYS_ORDERED } from '../data/splits';
import type {
  CustomSplit,
  DailyWorkoutAdjustment,
  EquipmentAccess,
  Exercise,
  ExerciseEquipment,
  ExerciseWorkoutLog,
  MuscleGroup,
  Session,
  Split,
  SplitDay,
  UnitSystem,
  UserProfile,
  WeekdayId,
  WorkoutLog,
} from '../types/brace';
import { getLocalDateKey, shiftLocalDateKey } from '../utils/xp';

export interface ResolvedSessionExercise {
  exercise: Exercise;
  sets: number;
  reps: string;
  restSeconds: number;
  editedByAtlas?: boolean;
}

export interface WeeklyOverrideEntry {
  action: 'skipped' | 'swapped_from' | 'swapped_to';
  targetSession?: Session | null;
  targetWeekday?: WeekdayId;
}

export type WeeklyOverridesMap = Record<string, Partial<Record<WeekdayId, WeeklyOverrideEntry>>>;

export interface ResolvedWeekDay extends SplitDay {
  dateKey: string;
  isToday: boolean;
  isPast: boolean;
  isCompleted: boolean;
  isSkipped: boolean;
  isSwappedIn: boolean;
  canStart: boolean;
}

export interface CustomSplitValidationResult {
  errors: string[];
  warnings: string[];
  isValid: boolean;
}

export interface OverloadHintResult {
  lastSessionSummary: string | null;
  hint: string | null;
  readyToProgress: boolean;
}

const MAJOR_MUSCLE_GROUPS: MuscleGroup[] = [
  'chest',
  'back',
  'shoulders',
  'quads',
  'hamstrings',
];

const JS_DAY_TO_WEEKDAY: WeekdayId[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function getWeekdayForDateKey(dateKey: string): WeekdayId {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return JS_DAY_TO_WEEKDAY[dt.getDay()];
}

export function getLocalWeekStartKey(todayKey: string = getLocalDateKey()): string {
  const [y, m, d] = todayKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  return shiftLocalDateKey(todayKey, offsetToMonday);
}

export function getWeekDatesMap(weekStartKey: string): Record<WeekdayId, string> {
  return {
    mon: weekStartKey,
    tue: shiftLocalDateKey(weekStartKey, 1),
    wed: shiftLocalDateKey(weekStartKey, 2),
    thu: shiftLocalDateKey(weekStartKey, 3),
    fri: shiftLocalDateKey(weekStartKey, 4),
    sat: shiftLocalDateKey(weekStartKey, 5),
    sun: shiftLocalDateKey(weekStartKey, 6),
  };
}

export function getAllowedEquipment(access: EquipmentAccess): ExerciseEquipment[] {
  switch (access) {
    case 'bodyweight':
      return ['bodyweight'];
    case 'dumbbells':
      return ['dumbbell', 'bodyweight'];
    case 'home_gym':
      return ['barbell', 'dumbbell', 'bands', 'bodyweight'];
    case 'full_gym':
    default:
      return ['barbell', 'dumbbell', 'machine', 'cable', 'bands', 'bodyweight'];
  }
}

export function parseInjuryTags(injuriesOrLimits: string): Set<string> {
  const text = injuriesOrLimits.toLowerCase();
  const tags = new Set<string>();
  if (/knee|patella|acl|meniscus/.test(text)) tags.add('knee');
  if (/back|lumbar|spine|disc|sciatica/.test(text)) tags.add('lower_back');
  if (/shoulder|rotator|impingement/.test(text)) tags.add('shoulder');
  if (/wrist|carpal/.test(text)) tags.add('wrist');
  if (/elbow|tendonitis/.test(text)) tags.add('elbow');
  if (/ankle|achilles/.test(text)) tags.add('ankle');
  return tags;
}

export function filterExercisesForUser(
  exercises: Exercise[],
  equipmentAccess: EquipmentAccess,
  injuriesOrLimits: string
): Exercise[] {
  const allowedEq = new Set(getAllowedEquipment(equipmentAccess));
  const blockedInjuries = parseInjuryTags(injuriesOrLimits);

  return exercises.filter((ex) => {
    if (!allowedEq.has(ex.equipment)) return false;
    if (ex.injuryTags && ex.injuryTags.some((tag) => blockedInjuries.has(tag))) {
      return false;
    }
    return true;
  });
}

export function getExerciseById(id: string): Exercise | undefined {
  return EXERCISE_LIBRARY.find((ex) => ex.id === id);
}

export function buildSessionExercises(params: {
  session: Session;
  profile: UserProfile;
  exerciseSwaps?: Record<string, string>;
}): ResolvedSessionExercise[] {
  const { session, profile, exerciseSwaps = {} } = params;
  const safePool = filterExercisesForUser(
    EXERCISE_LIBRARY,
    profile.equipment,
    profile.injuriesOrLimits
  );

  // If custom split defined explicit exercises, honor them while applying swaps/equipment safety
  if (session.customExercises && session.customExercises.length > 0) {
    return session.customExercises
      .map((spec, idx) => {
        const swapKey = `${session.id}::${idx}`;
        const chosenId = exerciseSwaps[swapKey] ?? exerciseSwaps[spec.exerciseId] ?? spec.exerciseId;
        const found = getExerciseById(chosenId) ?? getExerciseById(spec.exerciseId);
        if (!found) return null;
        return {
          exercise: found,
          sets: spec.sets,
          reps: spec.reps,
          restSeconds: spec.restSeconds,
          ...(spec.editedByAtlas ? { editedByAtlas: true } : {}),
        };
      })
      .filter((x): x is ResolvedSessionExercise => x !== null);
  }

  const chosen: Exercise[] = [];
  const usedIds = new Set<string>();
  const targetMin = 5;
  const targetMax = 7;

  const pickBestForMuscle = (
    muscle: MuscleGroup,
    preferMovement: 'compound' | 'isolation' | 'any'
  ): Exercise | undefined => {
    const candidates = safePool.filter(
      (ex) =>
        ex.primaryMuscle === muscle &&
        !usedIds.has(ex.id) &&
        (preferMovement === 'any' || ex.movementType === preferMovement)
    );
    if (candidates.length === 0) return undefined;

    // Beginners avoid advanced exercises when simpler ones exist
    const nonAdv =
      profile.experience === 'beginner'
        ? candidates.filter((c) => c.difficulty !== 'advanced')
        : candidates;
    const pool = nonAdv.length > 0 ? nonAdv : candidates;

    // Prefer user's primary equipment tier first (e.g. dumbbell before bodyweight if dumbbells owned)
    const preferredOrder: Record<EquipmentAccess, ExerciseEquipment[]> = {
      bodyweight: ['bodyweight'],
      dumbbells: ['dumbbell', 'bodyweight'],
      home_gym: ['barbell', 'dumbbell', 'bands', 'bodyweight'],
      full_gym: ['barbell', 'cable', 'machine', 'dumbbell', 'bands', 'bodyweight'],
    };
    const eqOrder = preferredOrder[profile.equipment];
    pool.sort((a, b) => eqOrder.indexOf(a.equipment) - eqOrder.indexOf(b.equipment));
    return pool[0];
  };

  // Pass 1: Compounds for each target muscle group first
  for (const muscle of session.muscleGroups) {
    if (chosen.length >= targetMax) break;
    const match = pickBestForMuscle(muscle, 'compound') ?? pickBestForMuscle(muscle, 'any');
    if (match) {
      chosen.push(match);
      usedIds.add(match.id);
    }
  }

  // Pass 2: Isolations / accessories to reach 5 to 7 exercises
  for (const muscle of session.muscleGroups) {
    if (chosen.length >= targetMax) break;
    const match = pickBestForMuscle(muscle, 'isolation') ?? pickBestForMuscle(muscle, 'any');
    if (match) {
      chosen.push(match);
      usedIds.add(match.id);
    }
  }

  // Pass 3: If fewer than 5 exercises (e.g., single-muscle Bro Split day), add another safe isolation/compound
  let guard = 0;
  while (chosen.length < targetMin && guard < 12) {
    const muscle = session.muscleGroups[guard % Math.max(1, session.muscleGroups.length)];
    const match = pickBestForMuscle(muscle, 'any');
    if (match) {
      chosen.push(match);
      usedIds.add(match.id);
    } else {
      // Fallback to bodyweight if user equipment pool was exhausted for that narrow muscle
      const bwFallback = EXERCISE_LIBRARY.find(
        (ex) => ex.primaryMuscle === muscle && !usedIds.has(ex.id)
      );
      if (bwFallback) {
        chosen.push(bwFallback);
        usedIds.add(bwFallback.id);
      }
    }
    guard += 1;
  }

  // Ensure strict ordering: compounds first, then isolations
  chosen.sort((a, b) => {
    if (a.movementType === b.movementType) return 0;
    return a.movementType === 'compound' ? -1 : 1;
  });

  const finalList = chosen.slice(0, targetMax);

  return finalList.map((ex, idx) => {
    const swapKey = `${session.id}::${idx}`;
    const swappedId = exerciseSwaps[swapKey];
    const effectiveEx =
      swappedId && getExerciseById(swappedId) ? getExerciseById(swappedId)! : ex;

    const scheme = resolveRepScheme(
      session.style,
      effectiveEx.movementType,
      profile.experience
    );

    return {
      exercise: effectiveEx,
      sets: scheme.sets,
      reps: scheme.reps,
      restSeconds: scheme.restSeconds,
    };
  });
}

export function applyDailyAdjustmentToSession(
  session: Session,
  adjustment: DailyWorkoutAdjustment | null | undefined,
  profile: UserProfile,
  exerciseSwaps: Record<string, string> = {}
): Session {
  if (!adjustment || (adjustment.mode !== 'lighter' && adjustment.mode !== 'recovery')) {
    return session;
  }

  const resolved = buildSessionExercises({
    session,
    profile,
    exerciseSwaps,
  });

  const adjustedExercises = resolved.map((item) => {
    const scaled = Math.round(item.sets * adjustment.setMultiplier);
    const minFloor = adjustment.mode === 'recovery' ? 1 : item.sets >= 2 ? 2 : 1;
    const cap = adjustment.maxSetsPerExercise ?? 8;
    const nextSets = Math.min(cap, Math.max(minFloor, scaled));
    return {
      exerciseId: item.exercise.id,
      sets: nextSets,
      reps: item.reps,
      restSeconds: Math.min(300, item.restSeconds + adjustment.extraRestSeconds),
      editedByAtlas: true,
    };
  });

  return {
    ...session,
    customExercises: adjustedExercises,
    editedByAtlas: true,
  };
}

export function getSwapAlternatives(params: {
  exercise: Exercise;
  profile: UserProfile;
  excludeIds?: string[];
  limit?: number;
}): Exercise[] {
  const { exercise, profile, excludeIds = [], limit = 3 } = params;
  const safePool = filterExercisesForUser(
    EXERCISE_LIBRARY,
    profile.equipment,
    profile.injuriesOrLimits
  );

  const excludeSet = new Set([exercise.id, ...excludeIds]);

  // Same primary muscle & owned equipment first
  const primaryMatches = safePool.filter(
    (ex) => ex.primaryMuscle === exercise.primaryMuscle && !excludeSet.has(ex.id)
  );

  if (primaryMatches.length >= limit) {
    return primaryMatches.slice(0, limit);
  }

  // If fewer than 3 alternatives exist in strict equipment pool (e.g. bodyweight-only forearms),
  // add secondary muscle matches from owned equipment
  const secondaryMatches = safePool.filter(
    (ex) =>
      !excludeSet.has(ex.id) &&
      !primaryMatches.some((p) => p.id === ex.id) &&
      (ex.secondaryMuscles.includes(exercise.primaryMuscle) ||
        exercise.secondaryMuscles.includes(ex.primaryMuscle))
  );

  return [...primaryMatches, ...secondaryMatches].slice(0, limit);
}

export function recommendSplitForProfile(
  profile: UserProfile,
  splits: Split[] = TRAINING_SPLITS
): Split {
  const targetDays = Math.max(3, Math.min(6, profile.daysPerWeek || 4));
  const sameDaySplits = splits.filter((s) => s.daysPerWeek === targetDays);
  const pool = sameDaySplits.length > 0 ? sameDaySplits : splits;

  let best = pool[0];
  let bestScore = -Infinity;

  for (const split of pool) {
    let score = 0;

    if (split.daysPerWeek === targetDays) score += 20;

    if (profile.experience === 'beginner') {
      if (split.tag === 'Beginner-friendly') score += 15;
      if (split.tag === 'Advanced') score -= 20;
      if (split.id === 'split-4-upper-lower') score += 8;
    } else if (profile.experience === 'intermediate') {
      if (split.tag === 'Hypertrophy' || split.tag === 'Strength') score += 10;
      if (split.tag === 'Advanced') score -= 4;
    } else {
      // advanced
      if (split.tag === 'Advanced' || split.tag === 'Hypertrophy') score += 10;
    }

    if (profile.goal === 'build_muscle') {
      if (split.tag === 'Hypertrophy') score += 8;
      if (split.id === 'split-4-upper-lower' || split.id === 'split-6-ppl-2x') score += 4;
    } else if (profile.goal === 'lose_fat' || profile.goal === 'general_consistency') {
      if (split.id === 'split-3-full-body' || split.id === 'split-4-upper-lower') score += 7;
    } else if (profile.goal === 'improve_endurance') {
      if (split.tag === 'Strength' || split.id === 'split-3-full-body') score += 5;
    }

    if (score > bestScore) {
      bestScore = score;
      best = split;
    }
  }

  return best;
}

export function applyCustomWeekdays(split: Split, chosenWeekdays: WeekdayId[]): SplitDay[] {
  const chosenSet = new Set(chosenWeekdays);
  const sessions = split.schedule.filter((d) => !d.isRest && d.session).map((d) => d.session!);

  if (chosenSet.size !== sessions.length) {
    return split.schedule;
  }

  let cursor = 0;
  return WEEKDAYS_ORDERED.map((wd, idx) => {
    if (chosenSet.has(wd.id)) {
      const session = sessions[cursor] ?? null;
      cursor += 1;
      return {
        weekday: wd.id,
        isRest: !session,
        session,
      };
    }
    return {
      weekday: wd.id,
      isRest: true,
      session: null,
      recoveryTip: RECOVERY_TIPS[idx % RECOVERY_TIPS.length],
    };
  });
}

export function resolveActiveWeekDays(params: {
  split: Split;
  todayKey: string;
  chosenWeekdays?: WeekdayId[];
  weeklyOverrides?: WeeklyOverridesMap;
  workoutLogs: WorkoutLog[];
  splitStartDateKey?: string | null;
}): ResolvedWeekDay[] {
  const {
    split,
    todayKey,
    chosenWeekdays,
    weeklyOverrides = {},
    workoutLogs,
    splitStartDateKey,
  } = params;

  const weekStartKey = getLocalWeekStartKey(todayKey);
  const weekDates = getWeekDatesMap(weekStartKey);
  const overridesForWeek = weeklyOverrides[weekStartKey] ?? {};

  const baseSchedule =
    chosenWeekdays && chosenWeekdays.length > 0
      ? applyCustomWeekdays(split, chosenWeekdays)
      : split.schedule;

  return baseSchedule.map((day, idx) => {
    const dateKey = weekDates[day.weekday];
    const override = overridesForWeek[day.weekday];

    let effectiveIsRest = day.isRest;
    let effectiveSession = day.session;
    let isSkipped = false;
    let isSwappedIn = false;

    if (override?.action === 'skipped' || override?.action === 'swapped_from') {
      effectiveIsRest = true;
      effectiveSession = null;
      isSkipped = override.action === 'skipped';
    } else if (override?.action === 'swapped_to' && override.targetSession) {
      effectiveIsRest = false;
      effectiveSession = override.targetSession;
      isSwappedIn = true;
    }

    const isToday = dateKey === todayKey;
    const isPast = dateKey < todayKey;
    const beforeSplitStart = Boolean(splitStartDateKey && dateKey < splitStartDateKey);

    const isCompleted = workoutLogs.some(
      (log) =>
        log.dateKey === dateKey &&
        (log.splitId === split.id ||
          (effectiveSession && log.workoutTitle === effectiveSession.name))
    );

    const canStart = !effectiveIsRest && effectiveSession !== null && !beforeSplitStart;

    return {
      weekday: day.weekday,
      isRest: effectiveIsRest,
      session: effectiveSession,
      recoveryTip:
        day.recoveryTip ??
        (effectiveIsRest ? RECOVERY_TIPS[idx % RECOVERY_TIPS.length] : undefined),
      dateKey,
      isToday,
      isPast,
      isCompleted,
      isSkipped,
      isSwappedIn,
      canStart,
    };
  });
}

export function getCompletedSessionsThisWeek(
  workoutLogs: WorkoutLog[],
  todayKey: string = getLocalDateKey()
): number {
  const weekStartKey = getLocalWeekStartKey(todayKey);
  const weekEndKey = shiftLocalDateKey(weekStartKey, 6);
  return workoutLogs.filter((l) => l.dateKey >= weekStartKey && l.dateKey <= weekEndKey).length;
}

export function getNextTrainingWeekday(
  resolvedDays: ResolvedWeekDay[],
  todayKey: string
): ResolvedWeekDay | null {
  return (
    resolvedDays.find((d) => !d.isRest && d.session && d.dateKey >= todayKey && !d.isCompleted) ??
    null
  );
}

export function computeTotalVolume(exercisesLog: ExerciseWorkoutLog[]): number {
  let total = 0;
  for (const ex of exercisesLog) {
    for (const s of ex.sets) {
      if (s.completed && s.weight > 0 && s.reps > 0) {
        total += s.weight * s.reps;
      }
    }
  }
  return Math.round(total);
}

export function parseTopRepTarget(repsStr: string): number {
  const matches = repsStr.match(/\d+/g);
  if (!matches || matches.length === 0) return 10;
  return Math.max(...matches.map(Number));
}

export function computeProgressiveOverloadHint(params: {
  exerciseId: string;
  repsRangeStr: string;
  workoutLogs: WorkoutLog[];
  units: UnitSystem;
}): OverloadHintResult {
  const { exerciseId, repsRangeStr, workoutLogs, units } = params;
  const topRep = parseTopRepTarget(repsRangeStr);

  // Find most recent log containing this exercise
  const matchingLogs = [...workoutLogs]
    .reverse()
    .map((log) => log.exercises.find((e) => e.exerciseId === exerciseId))
    .filter((e): e is ExerciseWorkoutLog => Boolean(e && e.sets.some((s) => s.completed)));

  if (matchingLogs.length === 0) {
    return { lastSessionSummary: null, hint: null, readyToProgress: false };
  }

  const lastEx = matchingLogs[0];
  const completedSets = lastEx.sets.filter((s) => s.completed);
  if (completedSets.length === 0) {
    return { lastSessionSummary: null, hint: null, readyToProgress: false };
  }

  const unitLabel = units === 'metric' ? 'kg' : 'lbs';
  const lastSummary = completedSets
    .map((s) => (s.weight > 0 ? `${s.weight}${unitLabel}×${s.reps}` : `${s.reps} reps`))
    .join(', ');

  const allReachedTop = completedSets.every((s) => s.reps >= topRep);
  if (!allReachedTop) {
    return {
      lastSessionSummary: lastSummary,
      hint: null,
      readyToProgress: false,
    };
  }

  const avgWeight =
    completedSets.reduce((acc, s) => acc + s.weight, 0) / completedSets.length;

  if (avgWeight > 0) {
    const rawDelta = avgWeight * PROGRESSIVE_OVERLOAD_CONFIG.increaseFactor;
    const minStep =
      units === 'metric'
        ? PROGRESSIVE_OVERLOAD_CONFIG.minWeightStepKg
        : PROGRESSIVE_OVERLOAD_CONFIG.minWeightStepLbs;
    const suggestedAdd = Math.max(minStep, Math.round(rawDelta * 2) / 2);
    return {
      lastSessionSummary: lastSummary,
      hint: `Hit ${topRep} reps on all sets last time—try adding +${suggestedAdd} ${unitLabel} (${PROGRESSIVE_OVERLOAD_CONFIG.weightIncreaseRangeLabel}) or +1 rep.`,
      readyToProgress: true,
    };
  }

  return {
    lastSessionSummary: lastSummary,
    hint: `Hit ${topRep} reps on all sets last time—add 1–2 reps or slow the eccentric.`,
    readyToProgress: true,
  };
}

export function validateCustomSplit(draft: {
  name: string;
  targetDaysCount: number;
  schedule: SplitDay[];
}): CustomSplitValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!draft.name.trim()) {
    errors.push('Name your custom split.');
  }

  const trainingDays = draft.schedule.filter((d) => !d.isRest && d.session);
  const restDays = draft.schedule.filter((d) => d.isRest);

  if (trainingDays.length < 1) {
    errors.push('Select at least 1 training day.');
  }

  if (draft.targetDaysCount >= 7 || restDays.length === 0) {
    errors.push('Include at least 1 rest day per week for recovery.');
  }

  for (const td of trainingDays) {
    if (!td.session?.name.trim()) {
      errors.push(`Give ${td.weekday.toUpperCase()} a session name.`);
    }
    if (!td.session?.muscleGroups || td.session.muscleGroups.length === 0) {
      errors.push(`Pick at least 1 muscle group for ${td.session?.name || td.weekday.toUpperCase()}.`);
    }
  }

  // Non-blocking warning: same muscle group trained on consecutive days
  const consecutiveRepeats = new Set<MuscleGroup>();
  for (let i = 0; i < draft.schedule.length; i += 1) {
    const curr = draft.schedule[i];
    const next = draft.schedule[(i + 1) % draft.schedule.length];
    if (!curr.isRest && !next.isRest && curr.session && next.session) {
      for (const m of curr.session.muscleGroups) {
        if (next.session.muscleGroups.includes(m)) {
          consecutiveRepeats.add(m);
        }
      }
    }
  }
  if (consecutiveRepeats.size > 0) {
    warnings.push(
      `Consecutive-day overlap on: ${Array.from(consecutiveRepeats).join(', ')}. Consider spacing recovery.`
    );
  }

  // Non-blocking warning: major muscle group never trained
  const trainedMuscles = new Set<MuscleGroup>();
  for (const td of trainingDays) {
    td.session?.muscleGroups.forEach((m) => trainedMuscles.add(m));
  }
  const missingMajors = MAJOR_MUSCLE_GROUPS.filter((m) => !trainedMuscles.has(m));
  if (missingMajors.length > 0 && trainingDays.length > 0) {
    warnings.push(`Major group(s) not covered this week: ${missingMajors.join(', ')}.`);
  }

  return {
    errors,
    warnings,
    isValid: errors.length === 0,
  };
}

export function findSplitById(
  splitId: string | null | undefined,
  customSplits: CustomSplit[]
): Split | undefined {
  if (!splitId) return undefined;
  return (
    customSplits.find((s) => s.id === splitId) ??
    customSplits.find((s) => s.baseSplitId === splitId) ??
    TRAINING_SPLITS.find((s) => s.id === splitId)
  );
}
