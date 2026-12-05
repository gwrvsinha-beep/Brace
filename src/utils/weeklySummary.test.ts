import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleDataset } from '../data/seedData';
import { buildWeeklySummaryData } from './weeklySummary';

test('buildWeeklySummaryData produces an exact 7-day rolling window ending on todayKey', () => {
  const todayKey = '2026-11-29';
  const summary = buildWeeklySummaryData({
    xpEvents: [],
    workoutSessions: [],
    todayKey,
    weeklyWorkoutTarget: 4,
  });

  assert.equal(summary.days.length, 7);
  assert.equal(summary.days[0].dateKey, '2026-11-23');
  assert.equal(summary.days[6].dateKey, '2026-11-29');
  assert.equal(summary.days[6].isToday, true);
  assert.equal(summary.days[0].isToday, false);
  assert.equal(summary.hasAnyActivity, false);
  assert.equal(summary.totalXp, 0);
  assert.equal(summary.totalWorkouts, 0);
});

test('buildWeeklySummaryData aggregates sample dataset XP and workout sessions accurately', () => {
  const todayKey = '2026-11-29';
  const sample = createSampleDataset(todayKey);

  const summary = buildWeeklySummaryData({
    xpEvents: sample.xpEvents,
    workoutSessions: sample.workoutSessions,
    todayKey,
    weeklyWorkoutTarget: sample.profile.weeklyWorkoutTarget,
  });

  assert.equal(summary.totalXp, 340);
  assert.equal(summary.totalWorkouts, 3);
  assert.equal(summary.activeWorkoutDays, 3);
  assert.equal(summary.weeklyGoalPct, 75);
  assert.equal(summary.hasAnyActivity, true);

  // Verify specific seeded days: -5 (Nov 24), -3 (Nov 26), -1 (Nov 28) had workouts
  assert.equal(summary.days[1].dateKey, '2026-11-24');
  assert.equal(summary.days[1].workoutCount, 1);
  assert.equal(summary.days[1].workoutDurationMinutes, 35);
  assert.equal(summary.days[1].xp, 100);

  assert.equal(summary.days[3].dateKey, '2026-11-26');
  assert.equal(summary.days[3].workoutCount, 1);
  assert.equal(summary.days[3].xp, 50);

  assert.equal(summary.days[5].dateKey, '2026-11-28');
  assert.equal(summary.days[5].workoutCount, 1);
  assert.equal(summary.days[5].xp, 100);

  assert.equal(summary.days[6].dateKey, '2026-11-29');
  assert.equal(summary.days[6].xp, 10);
  assert.equal(summary.days[6].workoutCount, 0);
});

test('buildWeeklySummaryData excludes events outside the 7-day window and handles multi-workout days', () => {
  const todayKey = '2026-11-29';
  const summary = buildWeeklySummaryData({
    todayKey,
    weeklyWorkoutTarget: 3,
    xpEvents: [
      {
        id: 'old',
        type: 'workout',
        label: 'Old session',
        amount: 100,
        timestamp: '2026-11-20T10:00:00.000Z',
        dateKey: '2026-11-20',
      },
      {
        id: 'today_1',
        type: 'habit',
        label: 'Water',
        amount: 10,
        timestamp: '2026-11-29T08:00:00.000Z',
        dateKey: '2026-11-29',
      },
      {
        id: 'today_2',
        type: 'workout',
        label: 'Push',
        amount: 100,
        timestamp: '2026-11-29T18:00:00.000Z',
        dateKey: '2026-11-29',
      },
    ],
    workoutSessions: [
      {
        id: 'ws_old',
        workoutId: 'w0',
        workoutTitle: 'Old',
        category: 'Strength',
        durationSeconds: 1800,
        completedSets: 10,
        totalSets: 10,
        xpEarned: 100,
        dateKey: '2026-11-21',
        completedAt: '2026-11-21T10:00:00.000Z',
      },
      {
        id: 'ws_a',
        workoutId: 'w1',
        workoutTitle: 'Morning Lift',
        category: 'Strength',
        durationSeconds: 1800,
        completedSets: 12,
        totalSets: 12,
        xpEarned: 100,
        dateKey: '2026-11-29',
        completedAt: '2026-11-29T09:00:00.000Z',
      },
      {
        id: 'ws_b',
        workoutId: 'w2',
        workoutTitle: 'Evening Mobility',
        category: 'Mobility',
        durationSeconds: 900,
        completedSets: 6,
        totalSets: 6,
        xpEarned: 50,
        dateKey: '2026-11-29',
        completedAt: '2026-11-29T19:00:00.000Z',
      },
    ],
  });

  assert.equal(summary.totalXp, 110);
  assert.equal(summary.totalWorkouts, 2);
  assert.equal(summary.activeWorkoutDays, 1);
  assert.equal(summary.weeklyGoalPct, 67);
  assert.equal(summary.days[6].workoutCount, 2);
  assert.equal(summary.days[6].workoutDurationMinutes, 45);
});
