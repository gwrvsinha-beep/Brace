import type { XpEvent, XpEventType } from '../types/brace';
import { getLocalDateKey, shiftLocalDateKey } from './xp';

export type XpHistoryFilter = 'all' | 'habits' | 'workouts' | 'bonuses';

export interface XpHistoryDayGroup {
  dateKey: string;
  heading: string;
  events: XpEvent[];
}

export const XP_HISTORY_PAGE_SIZE = 50;

export function getXpCategoryForType(type: XpEventType): Exclude<XpHistoryFilter, 'all'> {
  if (type === 'habit') return 'habits';
  if (type === 'workout') return 'workouts';
  return 'bonuses';
}

export function formatXpEventTypeLabel(type: XpEventType): string {
  switch (type) {
    case 'habit':
      return 'Habit';
    case 'all_habits_bonus':
      return 'All-Habits Bonus';
    case 'workout':
      return 'Workout';
    case 'streak_bonus':
      return 'Streak Bonus';
    case 'weekly_goal_bonus':
      return 'Weekly Goal Bonus';
    default:
      return String(type).replace(/_/g, ' ');
  }
}

export function getAvailableXpFilters(events: XpEvent[]): Array<{
  id: XpHistoryFilter;
  label: string;
}> {
  if (events.length === 0) return [];
  const present = new Set(events.map((e) => getXpCategoryForType(e.type)));
  const filters: Array<{ id: XpHistoryFilter; label: string }> = [
    { id: 'all', label: 'All' },
  ];
  if (present.has('habits')) filters.push({ id: 'habits', label: 'Habits' });
  if (present.has('workouts')) filters.push({ id: 'workouts', label: 'Workouts' });
  if (present.has('bonuses')) filters.push({ id: 'bonuses', label: 'Bonuses' });
  return filters;
}

export function sortXpEventsNewestFirst(events: XpEvent[]): XpEvent[] {
  return [...events].sort((a, b) => {
    if (a.dateKey !== b.dateKey) {
      return a.dateKey > b.dateKey ? -1 : 1;
    }
    const ta = Date.parse(a.timestamp);
    const tb = Date.parse(b.timestamp);
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) {
      return tb - ta;
    }
    if (a.timestamp !== b.timestamp) {
      return a.timestamp > b.timestamp ? -1 : 1;
    }
    return a.id > b.id ? -1 : a.id < b.id ? 1 : 0;
  });
}

export function filterXpEvents(events: XpEvent[], filter: XpHistoryFilter): XpEvent[] {
  const sorted = sortXpEventsNewestFirst(events);
  if (filter === 'all') return sorted;
  return sorted.filter((evt) => getXpCategoryForType(evt.type) === filter);
}

export function computeThisWeekXp(
  events: XpEvent[],
  todayKey: string = getLocalDateKey()
): number {
  const startKey = shiftLocalDateKey(todayKey, -6);
  return events.reduce((sum, evt) => {
    if (evt.dateKey >= startKey && evt.dateKey <= todayKey) {
      return sum + evt.amount;
    }
    return sum;
  }, 0);
}

export function formatDayHeading(dateKey: string, todayKey: string = getLocalDateKey()): string {
  if (dateKey === todayKey) return 'Today';
  if (dateKey === shiftLocalDateKey(todayKey, -1)) return 'Yesterday';
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return dateKey;
  }
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function groupXpEventsByDay(
  events: XpEvent[],
  todayKey: string = getLocalDateKey()
): XpHistoryDayGroup[] {
  const groups: XpHistoryDayGroup[] = [];
  const byDate = new Map<string, XpHistoryDayGroup>();

  for (const evt of events) {
    let grp = byDate.get(evt.dateKey);
    if (!grp) {
      grp = {
        dateKey: evt.dateKey,
        heading: formatDayHeading(evt.dateKey, todayKey),
        events: [],
      };
      byDate.set(evt.dateKey, grp);
      groups.push(grp);
    }
    grp.events.push(evt);
  }

  return groups;
}

export function paginateXpEvents(
  events: XpEvent[],
  visibleCount: number,
  pageSize: number = XP_HISTORY_PAGE_SIZE
): {
  items: XpEvent[];
  hasMore: boolean;
  remaining: number;
  nextCount: number;
} {
  const safeVisible = Math.max(pageSize, visibleCount);
  const items = events.slice(0, safeVisible);
  const remaining = Math.max(0, events.length - items.length);
  return {
    items,
    hasMore: remaining > 0,
    remaining,
    nextCount: safeVisible + pageSize,
  };
}
