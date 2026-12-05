import { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBraceStore } from '../store/useBraceStore';
import { buildWeeklySummaryData, type WeeklySummaryDay } from '../utils/weeklySummary';
import { getLocalDateKey } from '../utils/xp';

interface WeeklyTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: WeeklySummaryDay }>;
}

function WeeklySummaryTooltip({ active, payload }: WeeklyTooltipProps) {
  const datum = payload?.[0]?.payload;
  if (!active || !datum) return null;

  return (
    <div className="bg-[#0B0B0B] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs shadow-lg space-y-1">
      <p className="font-semibold text-white">
        {datum.dayLabel}, {datum.fullDateLabel}
        {datum.isToday ? ' · Today' : ''}
      </p>
      <p className="text-[#3F8F77] font-medium tabular-nums">
        XP earned: {datum.xp} XP
      </p>
      <p className="text-[#8A8886] tabular-nums">
        Workouts:{' '}
        <span className="text-white font-medium">
          {datum.workoutCount}
          {datum.workoutDurationMinutes > 0 ? ` (${datum.workoutDurationMinutes} min)` : ''}
        </span>
      </p>
    </div>
  );
}

export function WeeklySummaryWidget() {
  const xpEvents = useBraceStore((s) => s.xpEvents);
  const workoutSessions = useBraceStore((s) => s.workoutSessions);
  const profile = useBraceStore((s) => s.profile);
  const reduceMotion = useBraceStore((s) => s.reduceMotion);
  const setActiveTab = useBraceStore((s) => s.setActiveTab);

  const todayKey = getLocalDateKey();

  const summary = useMemo(
    () =>
      buildWeeklySummaryData({
        xpEvents,
        workoutSessions,
        todayKey,
        weeklyWorkoutTarget: profile.weeklyWorkoutTarget,
      }),
    [xpEvents, workoutSessions, todayKey, profile.weeklyWorkoutTarget]
  );

  const maxWorkoutY = Math.max(2, ...summary.days.map((d) => d.workoutCount + 1));

  return (
    <section
      data-testid="weekly-summary-widget"
      aria-labelledby="weekly-summary-heading"
      className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-5"
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="weekly-summary-heading" className="text-lg font-bold text-white">
            Weekly Summary
          </h2>
          <p className="text-xs text-[#8A8886] mt-0.5 tabular-nums">
            Last 7 days · {summary.totalWorkouts}/{summary.weeklyTarget} weekly goal
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('progress')}
          className="min-h-[40px] px-3.5 rounded-2xl bg-[#0B0B0B] text-white text-xs font-medium inline-flex items-center gap-1 hover:bg-white/10 transition-colors shrink-0 whitespace-nowrap"
        >
          <span>Progress</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-4 pt-1 border-t border-white/5">
        <div className="pt-3">
          <p className="text-xs text-[#8A8886]">Total XP (7d)</p>
          <p
            data-testid="weekly-summary-total-xp"
            className="text-2xl font-bold text-white tabular-nums mt-0.5"
          >
            {summary.totalXp.toLocaleString()} XP
          </p>
        </div>

        <div className="pt-3">
          <p className="text-xs text-[#8A8886]">Workout Consistency</p>
          <p
            data-testid="weekly-summary-workouts"
            className="text-2xl font-bold text-[#3F8F77] tabular-nums mt-0.5"
          >
            {summary.activeWorkoutDays}/7 days
          </p>
          <p className="text-xs text-[#8A8886] tabular-nums mt-0.5">
            {summary.weeklyGoalPct}% of {summary.weeklyTarget}-day goal
          </p>
        </div>
      </div>

      {/* Recharts Visualization */}
      {!summary.hasAnyActivity ? (
        <div className="bg-[#0B0B0B] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-white">No weekly activity logged yet</p>
            <p className="text-xs text-[#8A8886] mt-0.5">
              Complete a habit or finish a workout to chart your 7-day XP and consistency.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('workouts')}
            className="min-h-[40px] px-4 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold hover:bg-white/90 transition-colors shrink-0 whitespace-nowrap"
          >
            Browse Workouts
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[11px] text-[#8A8886]">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#3F8F77] inline-block" aria-hidden="true" />
                <span>XP earned</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-white inline-block" aria-hidden="true" />
                <span>Workouts</span>
              </span>
            </div>
            <span className="tabular-nums">
              {summary.totalWorkouts} {summary.totalWorkouts === 1 ? 'session' : 'sessions'}
            </span>
          </div>

          <div
            data-testid="weekly-summary-chart"
            className="w-full h-[196px]"
            role="img"
            aria-label={`Weekly summary chart showing ${summary.totalXp} total XP and ${summary.totalWorkouts} workouts across the last 7 days`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={summary.days}
                margin={{ top: 10, right: 8, left: -16, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="dayLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#8A8886', fontSize: 11 }}
                  dy={6}
                />
                <YAxis
                  yAxisId="xp"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#8A8886', fontSize: 11 }}
                  width={44}
                  allowDecimals={false}
                  domain={[0, (dataMax: number) => Math.max(50, Math.ceil((dataMax * 1.15) / 25) * 25)]}
                />
                <YAxis
                  yAxisId="workouts"
                  orientation="right"
                  domain={[0, maxWorkoutY]}
                  padding={{ bottom: 4 }}
                  hide
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  content={<WeeklySummaryTooltip />}
                />
                <Bar
                  yAxisId="xp"
                  dataKey="xp"
                  name="XP Earned"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                  isAnimationActive={!reduceMotion}
                >
                  {summary.days.map((entry) => (
                    <Cell
                      key={entry.dateKey}
                      fill={
                        entry.xp > 0
                          ? entry.isToday
                            ? '#4FB093'
                            : '#3F8F77'
                          : '#262524'
                      }
                    />
                  ))}
                </Bar>
                <Line
                  yAxisId="workouts"
                  type="linear"
                  dataKey="workoutCount"
                  name="Workouts"
                  stroke="#FFFFFF"
                  strokeOpacity={0.9}
                  strokeWidth={2}
                  isAnimationActive={!reduceMotion}
                  dot={(dotProps: {
                    cx?: number;
                    cy?: number;
                    index?: number;
                    payload?: WeeklySummaryDay;
                  }) => {
                    const { cx, cy, index, payload } = dotProps;
                    if (typeof cx !== 'number' || typeof cy !== 'number') {
                      return <g key={`empty-${index ?? 0}`} />;
                    }
                    const activeDay = (payload?.workoutCount ?? 0) > 0;
                    return (
                      <circle
                        key={payload?.dateKey ?? `dot-${index ?? 0}`}
                        cx={cx}
                        cy={cy}
                        r={activeDay ? 4.5 : 2.5}
                        fill={activeDay ? '#FFFFFF' : '#8A8886'}
                        stroke="#1C1B1A"
                        strokeWidth={1.5}
                      />
                    );
                  }}
                  activeDot={{
                    r: 5.5,
                    fill: '#FFFFFF',
                    stroke: '#3F8F77',
                    strokeWidth: 2,
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
}

export const WeeklySummaryCard = WeeklySummaryWidget;

