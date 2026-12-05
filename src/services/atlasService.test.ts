import test from 'node:test';
import assert from 'node:assert/strict';
import { atlasService, readAtlasSseStream } from './atlasService';
import { formatContextBlockForPrompt } from '../atlas/systemPrompt';
import type { ChatMessage, Habit, UserProfile } from '../types/brace';

const sampleProfile: UserProfile = {
  name: 'Jordan',
  goal: 'build_muscle',
  experience: 'intermediate',
  daysPerWeek: 4,
  equipment: 'dumbbells',
  injuriesOrLimits: 'mild left knee soreness',
  ageRange: '30_44',
  bodyStats: { heightCm: 178, weightKg: 76 },
  units: 'metric',
  atlasPersonality: 'Balanced',
  reminders: {
    enabled: true,
    habitReminderTime: '08:00',
    streakAtRiskTime: '20:30',
    levelUpAlerts: true,
  },
  onboardingCompleted: true,
  weeklyWorkoutTarget: 4,
  createdAt: '2026-11-01T08:00:00.000Z',
};

const sampleHabits: Habit[] = [
  {
    id: 'h1',
    title: '30g protein breakfast',
    category: 'Nutrition',
    difficulty: 'medium',
    trigger: 'after coffee',
    source: 'atlas',
    accepted: true,
    createdAt: '2026-11-01T08:00:00.000Z',
  },
];

test('context block includes user data and rolling summary for >20 messages', () => {
  const longHistory: ChatMessage[] = Array.from({ length: 24 }, (_, idx) => ({
    id: `m_${idx}`,
    role: idx % 2 === 0 ? 'user' : 'atlas',
    content: idx === 0 ? 'Help me plan my week with dumbbells' : `Follow up ${idx}`,
    timestamp: '2026-11-28T08:00:00.000Z',
    status: 'sent',
  }));

  const ctx = atlasService.buildContextBlock({
    profile: sampleProfile,
    totalXp: 340,
    currentStreak: 15,
    habits: sampleHabits,
    completions: [],
    workoutSessions: [],
    fullHistory: longHistory,
    todayKey: '2026-11-28',
  });

  assert.equal(ctx.name, 'Jordan');
  assert.equal(ctx.totalXp, 340);
  assert.equal(ctx.currentStreak, 15);
  assert.equal(ctx.last7DaysCompletions.length, 7);
  assert.ok(ctx.rollingSummary.includes('earlier messages'));

  const formatted = formatContextBlockForPrompt(ctx);
  assert.ok(formatted.includes('Jordan'));
  assert.ok(formatted.includes('4 days/week'));
  assert.ok(formatted.includes('dumbbells'));
  assert.ok(formatted.includes('178 cm'));
  assert.ok(formatted.includes('76 kg'));
  assert.ok(!formatted.includes('Do NOT give calorie or weight targets'));

  const minorCtx = atlasService.buildContextBlock({
    profile: { ...sampleProfile, ageRange: 'under_18', healthCaution: true },
    totalXp: 340,
    currentStreak: 15,
    habits: sampleHabits,
    completions: [],
    workoutSessions: [],
    fullHistory: longHistory,
    todayKey: '2026-11-28',
  });
  const minorFormatted = formatContextBlockForPrompt(minorCtx);
  assert.ok(minorFormatted.includes('Do NOT give calorie or weight targets'));
});

test('buildConversationHistory slices last 20 valid messages with correct user/model roles', () => {
  const messages: ChatMessage[] = Array.from({ length: 25 }, (_, i) => ({
    id: `m_${i}`,
    role: i % 2 === 0 ? 'user' : 'atlas',
    content: `Message ${i}`,
    timestamp: '2026-11-28T08:00:00.000Z',
    status: 'sent',
  }));
  messages.push({
    id: 'failed_1',
    role: 'atlas',
    content: '',
    timestamp: '2026-11-28T09:00:00.000Z',
    status: 'failed',
    errorMessage: 'Network error',
  });

  const turns = atlasService.buildConversationHistory(messages);
  assert.equal(turns.length, 20);
  assert.equal(turns[0].text, 'Message 5');
  assert.equal(turns[0].role, 'model');
  assert.equal(turns[19].text, 'Message 24');
  assert.equal(turns[19].role, 'user');
});

test('readAtlasSseStream accumulates deltas and throws on upstream error without canned fallback', async () => {
  const encoder = new TextEncoder();
  const okStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"delta":"Hey Jordan, "}\n\n'));
      controller.enqueue(encoder.encode('data: {"delta":"how are you feeling today?"}\n\n'));
      controller.enqueue(encoder.encode('data: {"done":true}\n\n'));
      controller.close();
    },
  });

  const chunks: string[] = [];
  const reply = await readAtlasSseStream(okStream, (acc) => chunks.push(acc));
  assert.equal(reply, 'Hey Jordan, how are you feeling today?');
  assert.deepEqual(chunks, ['Hey Jordan, ', 'Hey Jordan, how are you feeling today?']);

  const errStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"error":"API error"}\n\n'));
      controller.close();
    },
  });

  await assert.rejects(() => readAtlasSseStream(errStream), /API error/);
});

test('getDailyTip adapts wording to Tough, Gentle, and Balanced coaching tones', () => {
  const toughTip = atlasService.getDailyTip({ ...sampleProfile, atlasPersonality: 'Tough' }, 15, 1, 3);
  const gentleTip = atlasService.getDailyTip({ ...sampleProfile, atlasPersonality: 'Gentle' }, 15, 1, 3);
  const balancedTip = atlasService.getDailyTip({ ...sampleProfile, atlasPersonality: 'Balanced' }, 15, 1, 3);

  assert.notEqual(toughTip, gentleTip);
  assert.notEqual(toughTip, balancedTip);
  assert.ok(toughTip.toLowerCase().includes('do not coast'));
  assert.ok(gentleTip.toLowerCase().includes('approachable'));
});

test('readAtlasSseStream flushes trailing partial line without trailing newline', async () => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"delta":"Ready for today"}'));
      controller.close();
    },
  });

  const reply = await readAtlasSseStream(stream);
  assert.equal(reply, 'Ready for today');
});

test('buildContextBlock includes todayCheckIn, goalPlan, and weekly plateau analysis', () => {
  const ctx = atlasService.buildContextBlock({
    profile: sampleProfile,
    totalXp: 340,
    currentStreak: 5,
    habits: sampleHabits,
    completions: [],
    workoutSessions: [],
    workoutLogs: [
      {
        id: 'wl_1',
        dateKey: '2026-11-24',
        completedAt: '2026-11-24T10:00:00.000Z',
        workoutId: 's1',
        workoutTitle: 'Upper A',
        durationSeconds: 2400,
        totalVolume: 3000,
        xpEarned: 60,
        exercises: [
          {
            exerciseId: 'bench_press',
            exerciseName: 'Barbell Bench Press',
            sets: [{ setIndex: 0, weight: 80, reps: 8, completed: true }],
          },
        ],
      },
      {
        id: 'wl_2',
        dateKey: '2026-11-28',
        completedAt: '2026-11-28T10:00:00.000Z',
        workoutId: 's1',
        workoutTitle: 'Upper A',
        durationSeconds: 2400,
        totalVolume: 3000,
        xpEarned: 60,
        exercises: [
          {
            exerciseId: 'bench_press',
            exerciseName: 'Barbell Bench Press',
            sets: [{ setIndex: 0, weight: 80, reps: 8, completed: true }],
          },
        ],
      },
    ],
    dailyCheckIns: [
      {
        id: 'ci_1',
        dateKey: '2026-11-28',
        sleepQuality: 'poor',
        sleepHours: 5,
        soreness: 'high',
        adjustment: {
          mode: 'recovery',
          setMultiplier: 0.5,
          maxSetsPerExercise: 2,
          extraRestSeconds: 30,
          headline: 'Recovery mode · Half sets & RPE 6',
          guidance: 'Cap sets.',
          atlasSummary: 'Scaled down.',
        },
        recordedAt: '2026-11-28T07:00:00.000Z',
      },
    ],
    goalPlan: {
      id: 'gp_1',
      title: 'Lose 6 kg in 12 weeks',
      category: 'weight_loss',
      startDateKey: '2026-11-21',
      targetDateKey: '2027-02-13',
      startWeightKg: 82,
      targetWeightDeltaKg: -6,
      targetWeightKg: 76,
      weeklyTargetSummary: '0.5 kg/week',
      checkpoints: [
        {
          id: 'cp_3',
          weekNumber: 3,
          targetDateKey: '2026-12-12',
          title: 'Week 3',
          targetWeightKg: 80.5,
          targetMetricLabel: 'Target 80.5 kg',
          completed: false,
        },
      ],
      createdAt: '2026-11-21T08:00:00.000Z',
      updatedAt: '2026-11-21T08:00:00.000Z',
    },
    fullHistory: [],
    todayKey: '2026-11-28',
  });

  assert.equal(ctx.todayCheckIn?.adjustmentMode, 'recovery');
  assert.equal(ctx.goalPlan?.title, 'Lose 6 kg in 12 weeks');
  assert.equal(ctx.weeklyAnalysis?.plateaus.length, 1);
  assert.equal(ctx.weeklyAnalysis?.plateaus[0]?.exerciseName, 'Barbell Bench Press');

  const formatted = formatContextBlockForPrompt(ctx);
  assert.ok(formatted.includes("Today's Morning Check-in"));
  assert.ok(formatted.includes('Active 12-Week Goal Plan'));
  assert.ok(formatted.includes('Barbell Bench Press'));
});

test('readAtlasSseStream ignores SSE comment heartbeats and buildConversationHistory skips malformed items', async () => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(': connected\n\n'));
      controller.enqueue(encoder.encode(': ping\n\n'));
      controller.enqueue(encoder.encode('data: {"delta":"All good"}\n\n'));
      controller.enqueue(encoder.encode('data: {"done":true}\n\n'));
      controller.close();
    },
  });

  const reply = await readAtlasSseStream(stream);
  assert.equal(reply, 'All good');

  const mixed = [
    { id: '1', role: 'user', content: undefined as unknown as string, timestamp: '2026-12-01', status: 'sent' },
    { id: '2', role: 'atlas', content: 'Ready', timestamp: '2026-12-01', status: 'sent' },
  ] as ChatMessage[];
  const turns = atlasService.buildConversationHistory(mixed);
  assert.deepEqual(turns, [{ role: 'model', text: 'Ready' }]);
});
