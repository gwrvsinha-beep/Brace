import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNextReminderTimestampMs, notificationService } from './notificationService';

test('computeNextReminderTimestampMs chooses today when upcoming and tomorrow when passed', () => {
  const now = new Date(2026, 10, 30, 10, 0, 0, 0).getTime();

  const laterToday = computeNextReminderTimestampMs('19:00', now);
  const laterDate = new Date(laterToday);
  assert.equal(laterDate.getDate(), 30);
  assert.equal(laterDate.getHours(), 19);

  const tomorrow = computeNextReminderTimestampMs('07:30', now);
  const tomorrowDate = new Date(tomorrow);
  assert.equal(tomorrowDate.getDate(), 1);
  assert.equal(tomorrowDate.getHours(), 7);
  assert.equal(tomorrowDate.getMinutes(), 30);
});

test('getNextReminderSummary formats enabled and paused reminder states', () => {
  assert.equal(
    notificationService.getNextReminderSummary({
      enabled: false,
      habitReminderTime: '08:00',
      streakAtRiskTime: '20:30',
      levelUpAlerts: true,
    }),
    'Reminders paused'
  );
  assert.equal(
    notificationService.getNextReminderSummary({
      enabled: true,
      habitReminderTime: '08:00',
      streakAtRiskTime: '20:30',
      levelUpAlerts: true,
    }),
    'Habits at 08:00 · Streak guard at 20:30'
  );
});
