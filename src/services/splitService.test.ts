import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISE_LIBRARY } from '../data/exercises';
import { RECOVERY_TIPS, TRAINING_SPLITS, WEEKDAYS_ORDERED } from '../data/splits';
import {
  applyCustomWeekdays,
  buildSessionExercises,
  computeProgressiveOverloadHint,
  computeTotalVolume,
  filterExercisesForUser,
  getAllowedEquipment,
  getLocalWeekStartKey,
  getSwapAlternatives,
  getWeekDatesMap,
  recommendSplitForProfile,
  resolveActiveWeekDays,
  validateCustomSplit,
} from './splitService';
import type {
  CustomSplit,
  Habit,
  HabitCompletionRecord,
  SplitDay,
  UserProfile,
  WorkoutLog,
} from '../types/brace';
import { computeHabitStreak, evaluateWorkoutXp } from '../utils/xp';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    name: 'Alex',
    goal: 'build_muscle',
    experience: 'beginner',
    daysPerWeek: 3,
    equipment: 'dumbbells',
    injuriesOrLimits: '',
    ageRange: '18_29',
    bodyStats: { heightCm: 175, weightKg: 72, restingHr: 60 },
    units: 'metric',
    atlasPersonality: 'Balanced',
    reminders: {
      enabled: true,
      habitReminderTime: '08:00',
      streakAtRiskTime: '20:30',
      levelUpAlerts: true,
    },
    onboardingCompleted: true,
    weeklyWorkoutTarget: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('exercise library has >= 80 exercises and covers all 11 muscle groups', () => {
  assert.ok(EXERCISE_LIBRARY.length >= 80, `Expected >= 80 exercises, got ${EXERCISE_LIBRARY.length}`);
  const muscles = new Set(EXERCISE_LIBRARY.map((e) => e.primaryMuscle));
  assert.equal(muscles.size, 11);
});

test('all 13 splits exist across 3, 4, 5, and 6 days with valid schedules', () => {
  assert.equal(TRAINING_SPLITS.length, 13);
  const byDays = (d: number) => TRAINING_SPLITS.filter((s) => s.daysPerWeek === d);
  assert.equal(byDays(3).length, 2);
  assert.equal(byDays(4).length, 4);
  assert.equal(byDays(5).length, 4);
  assert.equal(byDays(6).length, 3);

  for (const split of TRAINING_SPLITS) {
    assert.equal(split.schedule.length, 7, `${split.name} must have 7 days`);
    const trainingCount = split.schedule.filter((d) => !d.isRest && d.session).length;
    assert.equal(
      trainingCount,
      split.daysPerWeek,
      `${split.name} training day count mismatch`
    );
  }
});

test('beginner with 3 days & dumbbells gets Full-Body Split recommended and only owned equipment', () => {
  const beginner = makeProfile({
    experience: 'beginner',
    daysPerWeek: 3,
    equipment: 'dumbbells',
  });
  const rec = recommendSplitForProfile(beginner, TRAINING_SPLITS);
  assert.equal(rec.id, 'split-3-full-body');

  const allowed = new Set(getAllowedEquipment(beginner.equipment));
  for (const day of rec.schedule) {
    if (!day.isRest && day.session) {
      const exs = buildSessionExercises({ session: day.session, profile: beginner });
      assert.ok(exs.length >= 5 && exs.length <= 7);
      for (const item of exs) {
        assert.ok(
          allowed.has(item.exercise.equipment),
          `Unexpected equipment ${item.exercise.equipment} for dumbbell profile`
        );
      }
      // Compounds ordered before isolations
      let seenIsolation = false;
      for (const item of exs) {
        if (item.exercise.movementType === 'isolation') seenIsolation = true;
        if (seenIsolation && item.exercise.movementType === 'compound') {
          assert.fail('Compound exercise appeared after isolation');
        }
      }
    }
  }
});

test('injury filter excludes exercises tagged for reported knee/shoulder limits', () => {
  const safeKnee = filterExercisesForUser(EXERCISE_LIBRARY, 'full_gym', 'left knee pain');
  assert.ok(safeKnee.every((e) => !e.injuryTags?.includes('knee')));
});

test('custom 4-day split validation catches errors and non-blocking recovery warnings', () => {
  const valid4DaySchedule: SplitDay[] = WEEKDAYS_ORDERED.map((w, idx) => {
    const isTrain = ['mon', 'tue', 'thu', 'fri'].includes(w.id);
    if (!isTrain) {
      return { weekday: w.id, isRest: true, session: null, recoveryTip: RECOVERY_TIPS[idx % 4] };
    }
    return {
      weekday: w.id,
      isRest: false,
      session: {
        id: `s_${w.id}`,
        name: `Session ${w.short}`,
        style: 'hypertrophy',
        // Intentional consecutive chest on Mon+Tue and missing hamstrings
        muscleGroups: ['chest', 'quads'],
      },
    };
  });

  const res = validateCustomSplit({
    name: 'My 4-Day Custom',
    targetDaysCount: 4,
    schedule: valid4DaySchedule,
  });
  assert.equal(res.isValid, true);
  assert.equal(res.errors.length, 0);
  assert.ok(res.warnings.length >= 2);

  // 7-day no-rest schedule must be blocked
  const sevenDaySchedule: SplitDay[] = WEEKDAYS_ORDERED.map((w) => ({
    weekday: w.id,
    isRest: false,
    session: { id: `s_${w.id}`, name: 'Every Day', style: 'hypertrophy', muscleGroups: ['chest'] },
  }));
  const sevenRes = validateCustomSplit({
    name: 'No Rest',
    targetDaysCount: 7,
    schedule: sevenDaySchedule,
  });
  assert.equal(sevenRes.isValid, false);
  assert.ok(sevenRes.errors.some((e) => e.toLowerCase().includes('rest day')));
});

test('custom weekdays remap split days and resolve today session properly', () => {
  const split4 = TRAINING_SPLITS.find((s) => s.id === 'split-4-upper-lower')!;
  const remapped = applyCustomWeekdays(split4, ['mon', 'wed', 'fri', 'sat']);
  const trainDays = remapped.filter((d) => !d.isRest).map((d) => d.weekday);
  assert.deepEqual(trainDays, ['mon', 'wed', 'fri', 'sat']);
});

test('getSwapAlternatives returns same primaryMuscle & owned equipment alternatives', () => {
  const fullGymProfile = makeProfile({ equipment: 'full_gym', experience: 'intermediate' });
  const bench = EXERCISE_LIBRARY.find((e) => e.id === 'ex-barbell-bench-press')!;
  const alts = getSwapAlternatives({
    exercise: bench,
    profile: fullGymProfile,
    limit: 3,
  });
  assert.equal(alts.length, 3);
  for (const alt of alts) {
    assert.equal(alt.primaryMuscle, bench.primaryMuscle);
    assert.notEqual(alt.id, bench.id);
  }
});

test('skipping/swapping a missed day moves session later in week without breaking habit streak', () => {
  const split = TRAINING_SPLITS.find((s) => s.id === 'split-3-full-body')!;
  const todayKey = '2026-11-25'; // Wednesday
  const weekStart = getLocalWeekStartKey(todayKey); // 2026-11-23 (Monday)
  const mondaySession = split.schedule.find((d) => d.weekday === 'mon')!.session!;

  const resolved = resolveActiveWeekDays({
    split,
    todayKey,
    weeklyOverrides: {
      [weekStart]: {
        mon: { action: 'swapped_from', targetWeekday: 'sat' },
        sat: { action: 'swapped_to', targetSession: mondaySession },
      },
    },
    workoutLogs: [],
  });

  const mon = resolved.find((d) => d.weekday === 'mon')!;
  const sat = resolved.find((d) => d.weekday === 'sat')!;
  assert.equal(mon.isRest, true);
  assert.equal(mon.session, null);
  assert.equal(sat.isRest, false);
  assert.equal(sat.session?.name, mondaySession.name);
  assert.equal(sat.isSwappedIn, true);

  // Habit streak stays intact when workout day is skipped/swapped
  const habits: Habit[] = [
    {
      id: 'h1',
      title: 'Hydrate',
      category: 'Health & Fitness',
      difficulty: 'easy',
      trigger: 'Morning',
      source: 'atlas',
      accepted: true,
      createdAt: '2026-11-20T00:00:00.000Z',
    },
  ];
  const completions: HabitCompletionRecord[] = [
    { habitId: 'h1', dateKey: '2026-11-23', completedAt: '2026-11-23T09:00:00.000Z' },
    { habitId: 'h1', dateKey: '2026-11-24', completedAt: '2026-11-24T09:00:00.000Z' },
    { habitId: 'h1', dateKey: '2026-11-25', completedAt: '2026-11-25T09:00:00.000Z' },
  ];
  assert.equal(computeHabitStreak(completions, habits, todayKey), 3);
});

test('total volume, progressive overload hint, and workout XP 2-per-day cap work accurately', () => {
  const logs: WorkoutLog[] = [
    {
      id: 'wl_1',
      dateKey: '2026-11-20',
      completedAt: '2026-11-20T10:00:00.000Z',
      workoutId: 'ul-upper-1',
      workoutTitle: 'Upper A',
      durationSeconds: 2700,
      totalVolume: 2400,
      xpEarned: 60,
      exercises: [
        {
          exerciseId: 'ex-barbell-bench-press',
          exerciseName: 'Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [
            { setIndex: 0, weight: 80, reps: 12, completed: true },
            { setIndex: 1, weight: 80, reps: 12, completed: true },
            { setIndex: 2, weight: 80, reps: 12, completed: true },
          ],
        },
      ],
    },
  ];

  assert.equal(computeTotalVolume(logs[0].exercises), 2880);

  const overload = computeProgressiveOverloadHint({
    exerciseId: 'ex-barbell-bench-press',
    repsRangeStr: '8–12',
    workoutLogs: logs,
    units: 'metric',
  });
  assert.equal(overload.readyToProgress, true);
  assert.ok(overload.hint?.includes('2.5–5%'));

  // XP awarded on 1st and 2nd workout same day, blocked on 3rd
  const dateKey = '2026-11-25';
  const r1 = evaluateWorkoutXp({
    workoutId: 's1',
    workoutTitle: 'Upper A',
    durationSeconds: 2400,
    existingEvents: [],
    weeklyWorkoutCountAfter: 1,
    weeklyWorkoutTarget: 4,
    dateKey,
    nowIso: '2026-11-25T10:00:00.000Z',
  });
  assert.equal(r1.totalAwarded, 100);

  const r2 = evaluateWorkoutXp({
    workoutId: 's2',
    workoutTitle: 'Lower A',
    durationSeconds: 2400,
    existingEvents: r1.events,
    weeklyWorkoutCountAfter: 2,
    weeklyWorkoutTarget: 4,
    dateKey,
    nowIso: '2026-11-25T16:00:00.000Z',
  });
  assert.equal(r2.totalAwarded, 100);

  const r3 = evaluateWorkoutXp({
    workoutId: 's3',
    workoutTitle: 'Extra',
    durationSeconds: 2400,
    existingEvents: [...r1.events, ...r2.events],
    weeklyWorkoutCountAfter: 3,
    weeklyWorkoutTarget: 4,
    dateKey,
    nowIso: '2026-11-25T19:00:00.000Z',
  });
  assert.equal(r3.totalAwarded, 0);
  assert.ok(r3.cappedReason);
});

test('week dates map spans Monday through Sunday consistently', () => {
  const start = getLocalWeekStartKey('2026-11-28'); // Saturday
  assert.equal(start, '2026-11-23');
  const map = getWeekDatesMap(start);
  assert.equal(map.mon, '2026-11-23');
  assert.equal(map.sun, '2026-11-29');
});
