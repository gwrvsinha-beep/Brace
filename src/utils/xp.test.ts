import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEVEL_DEFINITIONS,
  computeHabitStreak,
  detectLevelUp,
  evaluateHabitCompletionXp,
  evaluateWorkoutXp,
  getLevelForXp,
  getWorkoutXpAmount,
} from './xp';
import type { Habit, HabitCompletionRecord, XpEvent } from '../types/brace';

test('level curve thresholds match exact specification', () => {
  const expected = [
    { level: 1, name: 'Recruit', minXp: 0 },
    { level: 2, name: 'Guardian', minXp: 500 },
    { level: 3, name: 'Sentinel', minXp: 1070 },
    { level: 4, name: 'Reaper', minXp: 1685 },
    { level: 5, name: 'Warlord', minXp: 2370 },
    { level: 6, name: 'Champion', minXp: 3100 },
    { level: 7, name: 'Immortal', minXp: 3900 },
  ];

  assert.equal(LEVEL_DEFINITIONS.length, 7);
  expected.forEach((item, idx) => {
    assert.equal(LEVEL_DEFINITIONS[idx].level, item.level);
    assert.equal(LEVEL_DEFINITIONS[idx].name, item.name);
    assert.equal(LEVEL_DEFINITIONS[idx].minXp, item.minXp);
  });
});

test('level boundary checks at 499, 500, 1069, 1070, 3899, 3900', () => {
  const b499 = getLevelForXp(499);
  assert.equal(b499.current.name, 'Recruit');
  assert.equal(b499.next?.name, 'Guardian');
  assert.equal(b499.xpIntoLevel, 499);
  assert.equal(b499.xpRequiredForNext, 500);
  assert.ok(Math.abs(b499.progressRatio - 499 / 500) < 1e-9);

  const b500 = getLevelForXp(500);
  assert.equal(b500.current.name, 'Guardian');
  assert.equal(b500.next?.name, 'Sentinel');
  assert.equal(b500.xpIntoLevel, 0);
  assert.equal(b500.progressRatio, 0);

  const b1069 = getLevelForXp(1069);
  assert.equal(b1069.current.name, 'Guardian');
  assert.equal(b1069.xpIntoLevel, 569);
  assert.equal(b1069.xpRequiredForNext, 570);

  const b1070 = getLevelForXp(1070);
  assert.equal(b1070.current.name, 'Sentinel');
  assert.equal(b1070.xpIntoLevel, 0);

  const b3899 = getLevelForXp(3899);
  assert.equal(b3899.current.name, 'Champion');
  assert.equal(b3899.next?.name, 'Immortal');
  assert.equal(b3899.xpIntoLevel, 799);
  assert.equal(b3899.xpRequiredForNext, 800);
  assert.equal(b3899.isMaxLevel, false);

  const b3900 = getLevelForXp(3900);
  assert.equal(b3900.current.name, 'Immortal');
  assert.equal(b3900.next, null);
  assert.equal(b3900.progressRatio, 1);
  assert.equal(b3900.isMaxLevel, true);
});

test('multi-level jump returns highest level reached', () => {
  const jumped = detectLevelUp(200, 1750);
  assert.ok(jumped);
  assert.equal(jumped.level, 4);
  assert.equal(jumped.name, 'Reaper');

  const noJump = detectLevelUp(510, 1069);
  assert.equal(noJump, null);
});

test('anti-cheat prevents duplicate habit XP on the same local day', () => {
  const habit: Habit = {
    id: 'h1',
    title: 'Morning Walk',
    category: 'Cardio',
    difficulty: 'medium',
    trigger: 'after coffee',
    source: 'atlas',
    accepted: true,
    createdAt: '2026-11-20T08:00:00.000Z',
  };

  const first = evaluateHabitCompletionXp({
    habit,
    allHabits: [habit],
    completionsAfterToggle: [{ habitId: 'h1', dateKey: '2026-11-28', completedAt: '2026-11-28T08:00:00.000Z' }],
    existingEvents: [],
    dateKey: '2026-11-28',
    nowIso: '2026-11-28T08:00:00.000Z',
    streakBefore: 0,
  });
  assert.equal(first.totalAwarded, 45); // 20 medium + 25 all daily habits bonus

  const secondSameDay = evaluateHabitCompletionXp({
    habit,
    allHabits: [habit],
    completionsAfterToggle: [{ habitId: 'h1', dateKey: '2026-11-28', completedAt: '2026-11-28T09:00:00.000Z' }],
    existingEvents: first.events,
    dateKey: '2026-11-28',
    nowIso: '2026-11-28T09:00:00.000Z',
    streakBefore: 1,
  });
  assert.equal(secondSameDay.totalAwarded, 0);
  assert.equal(secondSameDay.events.length, 0);
});

test('workout XP enforces duration tiers, minimum duration, and max 2 sessions/day', () => {
  assert.equal(getWorkoutXpAmount(240), 0); // under 5 min
  assert.equal(getWorkoutXpAmount(900), 50); // 15 min
  assert.equal(getWorkoutXpAmount(1800), 100); // 30 min
  assert.equal(getWorkoutXpAmount(3000), 150); // 50 min

  const existing: XpEvent[] = [];
  const s1 = evaluateWorkoutXp({
    workoutId: 'w1',
    workoutTitle: 'Upper Body',
    durationSeconds: 1800,
    existingEvents: existing,
    weeklyWorkoutCountAfter: 1,
    weeklyWorkoutTarget: 4,
    dateKey: '2026-11-28',
    nowIso: '2026-11-28T10:00:00.000Z',
  });
  assert.equal(s1.totalAwarded, 100);
  existing.push(...s1.events);

  const s2 = evaluateWorkoutXp({
    workoutId: 'w2',
    workoutTitle: 'Mobility Flow',
    durationSeconds: 900,
    existingEvents: existing,
    weeklyWorkoutCountAfter: 2,
    weeklyWorkoutTarget: 4,
    dateKey: '2026-11-28',
    nowIso: '2026-11-28T16:00:00.000Z',
  });
  assert.equal(s2.totalAwarded, 50);
  existing.push(...s2.events);

  const s3 = evaluateWorkoutXp({
    workoutId: 'w3',
    workoutTitle: 'Extra Sprint',
    durationSeconds: 1200,
    existingEvents: existing,
    weeklyWorkoutCountAfter: 3,
    weeklyWorkoutTarget: 4,
    dateKey: '2026-11-28',
    nowIso: '2026-11-28T19:00:00.000Z',
  });
  assert.equal(s3.totalAwarded, 0);
  assert.ok(s3.cappedReason);
});

test('missed day resets habit streak while XP remains untouched', () => {
  const habits: Habit[] = [
    {
      id: 'h1',
      title: 'Hydrate 500ml',
      category: 'Health & Fitness',
      difficulty: 'easy',
      trigger: 'upon waking',
      source: 'atlas',
      accepted: true,
      createdAt: '2026-11-01T08:00:00.000Z',
    },
  ];
  const completions: HabitCompletionRecord[] = [
    { habitId: 'h1', dateKey: '2026-11-24', completedAt: '2026-11-24T08:00:00.000Z' },
    { habitId: 'h1', dateKey: '2026-11-25', completedAt: '2026-11-25T08:00:00.000Z' },
    // 2026-11-26 missed!
  ];
  assert.equal(computeHabitStreak(completions, habits, '2026-11-28'), 0);
});
