import assert from 'node:assert/strict';
import test from 'node:test';
import type { XpEvent } from '../types/brace';
import {
  computeThisWeekXp,
  filterXpEvents,
  formatDayHeading,
  formatXpEventTypeLabel,
  getAvailableXpFilters,
  groupXpEventsByDay,
  paginateXpEvents,
} from './xpHistory.ts';

function makeEvent(
  id: string,
  dateKey: string,
  type: XpEvent['type'],
  amount: number,
  time = '12:00:00.000Z'
): XpEvent {
  return {
    id,
    type,
    label: `Event ${id}`,
    amount,
    dateKey,
    timestamp: `${dateKey}T${time}`,
  };
}

test('computeThisWeekXp sums events in the 7-day rolling window ending todayKey', () => {
  const todayKey = '2026-12-04';
  const events: XpEvent[] = [
    makeEvent('1', '2026-12-04', 'habit', 10),
    makeEvent('2', '2026-11-28', 'workout', 100), // 6 days ago -> included
    makeEvent('3', '2026-11-27', 'streak_bonus', 50), // 7 days ago -> excluded
  ];
  assert.equal(computeThisWeekXp(events, todayKey), 110);
});

test('getAvailableXpFilters only includes categories that actually exist', () => {
  assert.deepEqual(getAvailableXpFilters([]), []);

  const onlyHabits = [makeEvent('1', '2026-12-04', 'habit', 10)];
  assert.deepEqual(
    getAvailableXpFilters(onlyHabits).map((f) => f.id),
    ['all', 'habits']
  );

  const mixed = [
    makeEvent('1', '2026-12-04', 'habit', 10),
    makeEvent('2', '2026-12-03', 'streak_bonus', 50),
    makeEvent('3', '2026-12-02', 'weekly_goal_bonus', 50),
  ];
  assert.deepEqual(
    getAvailableXpFilters(mixed).map((f) => f.id),
    ['all', 'habits', 'bonuses']
  );
});

test('filterXpEvents orders newest first and filters bonuses including all bonus types', () => {
  const events = [
    makeEvent('a', '2026-12-01', 'all_habits_bonus', 25, '09:00:00.000Z'),
    makeEvent('b', '2026-12-04', 'habit', 10, '08:00:00.000Z'),
    makeEvent('c', '2026-12-04', 'streak_bonus', 50, '20:00:00.000Z'),
    makeEvent('d', '2026-12-02', 'weekly_goal_bonus', 50, '18:00:00.000Z'),
  ];

  const all = filterXpEvents(events, 'all');
  assert.deepEqual(
    all.map((e) => e.id),
    ['c', 'b', 'd', 'a']
  );

  const bonuses = filterXpEvents(events, 'bonuses');
  assert.deepEqual(
    bonuses.map((e) => e.id),
    ['c', 'd', 'a']
  );
});

test('groupXpEventsByDay formats Today, Yesterday, and older dates accurately', () => {
  const todayKey = '2026-12-04';
  const sorted = filterXpEvents(
    [
      makeEvent('1', '2026-12-04', 'habit', 10),
      makeEvent('2', '2026-12-03', 'workout', 100),
      makeEvent('3', '2026-11-30', 'habit', 20),
    ],
    'all'
  );
  const groups = groupXpEventsByDay(sorted, todayKey);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].heading, 'Today');
  assert.equal(groups[1].heading, 'Yesterday');
  assert.equal(groups[2].heading, formatDayHeading('2026-11-30', todayKey));
  assert.equal(formatXpEventTypeLabel('all_habits_bonus'), 'All-Habits Bonus');
});

test('paginateXpEvents slices in batches of 50 with accurate remaining count', () => {
  const many = Array.from({ length: 125 }, (_, i) =>
    makeEvent(`e_${i}`, '2026-12-04', 'habit', 10)
  );
  const p1 = paginateXpEvents(many, 50);
  assert.equal(p1.items.length, 50);
  assert.equal(p1.hasMore, true);
  assert.equal(p1.remaining, 75);

  const p2 = paginateXpEvents(many, p1.nextCount);
  assert.equal(p2.items.length, 100);
  assert.equal(p2.hasMore, true);
  assert.equal(p2.remaining, 25);

  const p3 = paginateXpEvents(many, p2.nextCount);
  assert.equal(p3.items.length, 125);
  assert.equal(p3.hasMore, false);
  assert.equal(p3.remaining, 0);
});
