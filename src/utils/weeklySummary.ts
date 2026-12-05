import type { WorkoutSessionRecord, XpEvent } from '../types/brace';
import { getLocalDateKey, shiftLocalDateKey } from './xp';

export interface WeeklySummaryDay {
  dateKey: string;
  dayLabel: string;
  fullDateLabel: string;
  xp: number;
  workoutCount: number;
  workoutDurationMinutes: number;
  hasWorkout: boolean;
  isToday: boolean;
}

export interface WeeklySummaryData {
  days: WeeklySummaryDay[];
  totalXp: number;
  totalWorkouts: number;
  activeWorkoutDays: number;
  weeklyTarget: number;
  weeklyGoalPct: number;
  consistencyPct: number;
  hasAnyActivity: boolean;
}

export function buildWeeklySummaryData(params: {
  xpEvents: XpEvent[];
  workoutSessions: WorkoutSessionRecord[];
  todayKey?: string;
  weeklyWorkoutTarget?: number;
}): WeeklySummaryData {
  const {
    xpEvents,
    workoutSessions,
    todayKey = getLocalDateKey(),
    weeklyWorkoutTarget = 4,
  } = params;

  const safeTarget = Math.max(1, Math.round(weeklyWorkoutTarget || 4));
  const xpByDay = new Map<string, number>();
  const workoutsByDay = new Map<string, { count: number; minutes: number }>();

  const startKey = shiftLocalDateKey(todayKey, -6);

  for (const evt of xpEvents) {
    if (evt.dateKey >= startKey && evt.dateKey <= todayKey) {
      xpByDay.set(evt.dateKey, (xpByDay.get(evt.dateKey) ?? 0) + evt.amount);
    }
  }

  for (const session of workoutSessions) {
    if (session.dateKey >= startKey && session.dateKey <= todayKey) {
      const prev = workoutsByDay.get(session.dateKey) ?? { count: 0, minutes: 0 };
      workoutsByDay.set(session.dateKey, {
        count: prev.count + 1,
        minutes: prev.minutes + Math.max(0, Math.round(session.durationSeconds / 60)),
      });
    }
  }

  const days: WeeklySummaryDay[] = Array.from({ length: 7 }, (_, idx) => {
    const dateKey = shiftLocalDateKey(todayKey, -(6 - idx));
    const [y, m, d] = dateKey.split('-').map(Number);
    const localDate = new Date(y, m - 1, d);
    const dayLabel = localDate.toLocaleDateString('en-US', { weekday: 'short' });
    const fullDateLabel = localDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    const xp = xpByDay.get(dateKey) ?? 0;
    const workoutInfo = workoutsByDay.get(dateKey) ?? { count: 0, minutes: 0 };

    return {
      dateKey,
      dayLabel,
      fullDateLabel,
      xp,
      workoutCount: workoutInfo.count,
      workoutDurationMinutes: workoutInfo.minutes,
      hasWorkout: workoutInfo.count > 0,
      isToday: dateKey === todayKey,
    };
  });

  const totalXp = days.reduce((sum, day) => sum + day.xp, 0);
  const totalWorkouts = days.reduce((sum, day) => sum + day.workoutCount, 0);
  const activeWorkoutDays = days.filter((day) => day.hasWorkout).length;
  const weeklyGoalPct = Math.min(100, Math.round((totalWorkouts / safeTarget) * 100));
  const consistencyPct = Math.round((activeWorkoutDays / 7) * 100);

  return {
    days,
    totalXp,
    totalWorkouts,
    activeWorkoutDays,
    weeklyTarget: safeTarget,
    weeklyGoalPct,
    consistencyPct,
    hasAnyActivity: totalXp > 0 || totalWorkouts > 0,
  };
}
