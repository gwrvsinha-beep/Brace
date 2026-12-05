import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeWeeklyTrainingAndPlateaus,
  buildTwelveWeekGoalPlan,
  computeDailyWorkoutAdjustment,
  evaluateGoalPlanProgress,
} from './atlasCoaching';
import { applyDailyAdjustmentToSession } from '../services/splitService';
import type { Session, UserProfile, WorkoutLog } from '../types/brace';

const baseProfile: UserProfile = {
  name: 'Alex',
  goal: 'build_muscle',
  experience: 'intermediate',
  daysPerWeek: 4,
  equipment: 'full_gym',
  injuriesOrLimits: '',
  ageRange: '30_44',
  bodyStats: { heightCm: 178, weightKg: 82, restingHr: 58 },
  units: 'metric',
  atlasPersonality: 'Balanced',
  reminders: {
    enabled: false,
    habitReminderTime: '08:00',
    streakAtRiskTime: '20:30',
    levelUpAlerts: true,
  },
  onboardingCompleted: true,
  weeklyWorkoutTarget: 4,
  createdAt: '2026-11-01T08:00:00.000Z',
  healthCaution: false,
};

test('computeDailyWorkoutAdjustment scales sets and rest cleanly for poor sleep & high soreness', () => {
  const rec = computeDailyWorkoutAdjustment({
    sleepQuality: 'poor',
    sleepHours: 4.5,
    soreness: 'high',
    personality: 'Balanced',
    todaySessionName: 'Upper A',
  });
  assert.equal(rec.mode, 'recovery');
  assert.equal(rec.setMultiplier, 0.5);
  assert.equal(rec.maxSetsPerExercise, 2);
  assert.equal(rec.extraRestSeconds, 30);

  const push = computeDailyWorkoutAdjustment({
    sleepQuality: 'great',
    sleepHours: 8.5,
    soreness: 'none',
    personality: 'Tough',
    todaySessionName: 'Upper A',
  });
  assert.equal(push.mode, 'push');
  assert.equal(push.setMultiplier, 1.0);
});

test('applyDailyAdjustmentToSession reduces sets for today without mutating source session', () => {
  const sourceSession: Session = {
    id: 'ul-upper-1',
    name: 'Upper A',
    style: 'hypertrophy',
    muscleGroups: ['chest', 'back'],
    customExercises: [
      { exerciseId: 'ex-barbell-bench-press', sets: 4, reps: '8-10', restSeconds: 90 },
      { exerciseId: 'ex-barbell-row', sets: 4, reps: '8-10', restSeconds: 90 },
    ],
  };

  const lighter = computeDailyWorkoutAdjustment({
    sleepQuality: 'fair',
    sleepHours: 6,
    soreness: 'moderate',
    todaySessionName: 'Upper A',
  });
  assert.equal(lighter.mode, 'lighter');

  const adjusted = applyDailyAdjustmentToSession(sourceSession, lighter, baseProfile);
  assert.equal(adjusted.customExercises?.[0].sets, 3);
  assert.equal(adjusted.customExercises?.[0].restSeconds, 105);
  // Original session remains untouched
  assert.equal(sourceSession.customExercises?.[0].sets, 4);
  assert.equal(sourceSession.customExercises?.[0].restSeconds, 90);
});

test('buildTwelveWeekGoalPlan creates 4 checkpoints and evaluateGoalPlanProgress tracks weight loss pace', () => {
  const plan = buildTwelveWeekGoalPlan({
    title: 'Lose 6 kg in 12 weeks',
    category: 'weight_loss',
    startWeightKg: 82,
    targetWeightDeltaKg: -6,
    startDateKey: '2026-10-01',
    units: 'metric',
  });

  assert.equal(plan.targetWeightKg, 76);
  assert.equal(plan.targetDateKey, '2026-12-24');
  assert.equal(plan.checkpoints.length, 4);
  assert.deepEqual(
    plan.checkpoints.map((c) => c.weekNumber),
    [3, 6, 9, 12]
  );
  assert.equal(plan.checkpoints[0].targetWeightKg, 80.5); // -1.5 kg
  assert.equal(plan.checkpoints[1].targetWeightKg, 79);   // -3.0 kg
  assert.equal(plan.checkpoints[3].targetWeightKg, 76);   // -6.0 kg

  const evalMid = evaluateGoalPlanProgress(plan, {
    currentWeightKg: 78.8,
    workoutSessions: [],
    completions: [],
    habits: [],
    todayKey: '2026-11-12', // day 42 = week 7, 50% time elapsed
  });
  assert.equal(evalMid.weightDeltaSoFarKg, -3.2);
  assert.equal(evalMid.completedCount, 2); // Week 3 & Week 6 checkpoints passed!
  assert.equal(evalMid.nextCheckpoint?.weekNumber, 9);
});

test('analyzeWeeklyTrainingAndPlateaus spots repeated top weight & reps stalls across consecutive logs', () => {
  const logs: WorkoutLog[] = [
    {
      id: 'wl1',
      dateKey: '2026-11-24',
      completedAt: '2026-11-24T10:00:00.000Z',
      workoutId: 's1',
      workoutTitle: 'Upper A',
      durationSeconds: 2400,
      totalVolume: 2400,
      xpEarned: 60,
      exercises: [
        {
          exerciseId: 'ex-barbell-bench-press',
          exerciseName: 'Barbell Bench Press',
          sets: [
            { setIndex: 0, weight: 80, reps: 8, completed: true },
            { setIndex: 1, weight: 80, reps: 8, completed: true },
          ],
        },
      ],
    },
    {
      id: 'wl2',
      dateKey: '2026-12-01',
      completedAt: '2026-12-01T10:00:00.000Z',
      workoutId: 's1',
      workoutTitle: 'Upper A',
      durationSeconds: 2400,
      totalVolume: 2400,
      xpEarned: 60,
      exercises: [
        {
          exerciseId: 'ex-barbell-bench-press',
          exerciseName: 'Barbell Bench Press',
          sets: [
            { setIndex: 0, weight: 80, reps: 8, completed: true },
            { setIndex: 1, weight: 80, reps: 7, completed: true },
          ],
        },
      ],
    },
  ];

  const analysis = analyzeWeeklyTrainingAndPlateaus({
    workoutLogs: logs,
    workoutSessions: [
      {
        id: 'ws1',
        workoutId: 's1',
        workoutTitle: 'Upper A',
        category: 'Strength',
        durationSeconds: 2400,
        completedSets: 2,
        totalSets: 2,
        xpEarned: 60,
        dateKey: '2026-12-01',
        completedAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    habits: [],
    completions: [],
    checkIns: [],
    weightHistory: [
      { id: 'w1', dateKey: '2026-11-20', weightKg: 82, recordedAt: '2026-11-20T08:00:00.000Z' },
      { id: 'w2', dateKey: '2026-12-01', weightKg: 81.2, recordedAt: '2026-12-01T08:00:00.000Z' },
    ],
    profile: baseProfile,
    todayKey: '2026-12-02',
  });

  assert.equal(analysis.workoutsCompleted, 1);
  assert.equal(analysis.weightDeltaKg, -0.8);
  assert.equal(analysis.plateaus.length, 1);
  assert.equal(analysis.plateaus[0].exerciseId, 'ex-barbell-bench-press');
  assert.equal(analysis.plateaus[0].sessionsStalled, 2);
});
