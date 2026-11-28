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
