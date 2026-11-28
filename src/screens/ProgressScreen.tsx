import { useMemo, useState } from 'react';
import { EmptyStateCard } from '../components/ScreenStateBanner';
import { useBraceStore } from '../store/useBraceStore';
import {
  computeHabitStreak,
  getLocalDateKey,
  shiftLocalDateKey,
} from '../utils/xp';

type TimeRange = '1W' | '2W' | '3W' | '4W';

const RANGES: TimeRange[] = ['1W', '2W', '3W', '4W'];

export function ProgressScreen() {
  const habits = useBraceStore((s) => s.habits);
  const completions = useBraceStore((s) => s.completions);
  const workoutSessions = useBraceStore((s) => s.workoutSessions);
  const xpEvents = useBraceStore((s) => s.xpEvents);
  const profile = useBraceStore((s) => s.profile);

  const [range, setRange] = useState<TimeRange>('4W');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);

  const todayKey = getLocalDateKey();
  const acceptedHabits = habits.filter((h) => h.accepted);
  const currentStreak = computeHabitStreak(completions, habits, todayKey);

  // Success rate over last 15 days (or active history)
  const { goalsCompleted, goalsTotal, successRatePct, topCategory } = useMemo(() => {
    const windowDays = 14;
    const possible = Math.max(1, acceptedHabits.length * windowDays);
    const minKey = shiftLocalDateKey(todayKey, -(windowDays - 1));
    const actualCompletions = completions.filter(
      (c) => c.dateKey >= minKey && c.dateKey <= todayKey && acceptedHabits.some((h) => h.id === c.habitId)
    ).length;

    const rate = acceptedHabits.length > 0 ? Math.min(100, Math.round((actualCompletions / possible) * 100)) : 0;

    // Weekly + habit goals metric (e.g. 18/20 style)
    const totalTarget = Math.max(1, acceptedHabits.length * 4 + profile.weeklyWorkoutTarget);
    const recentWorkouts = workoutSessions.filter((w) => w.dateKey >= shiftLocalDateKey(todayKey, -6)).length;
    const completedUnits = Math.min(
      totalTarget,
      completions.filter((c) => c.dateKey >= shiftLocalDateKey(todayKey, -4)).length + recentWorkouts
    );

    const counts: Record<string, number> = {};
    acceptedHabits.forEach((h) => {
      counts[h.category] = (counts[h.category] || 0) + completions.filter((c) => c.habitId === h.id).length;
    });
    const bestCat =
      Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Health & Fitness';

    return {
      goalsCompleted: completedUnits,
      goalsTotal: totalTarget,
      successRatePct: rate,
      topCategory: bestCat,
    };
  }, [acceptedHabits, completions, workoutSessions, profile.weeklyWorkoutTarget, todayKey]);

  // Line graph series for 1W, 2W, 3W, 4W
  const linePoints = useMemo(() => {
    const daysCount = range === '1W' ? 7 : range === '2W' ? 14 : range === '3W' ? 21 : 28;
    const step = range === '1W' ? 1 : range === '2W' ? 2 : range === '3W' ? 3 : 4;
    const points: Array<{ label: string; value: number }> = [];

    for (let offset = daysCount - 1; offset >= 0; offset -= step) {
      const dk = shiftLocalDateKey(todayKey, -offset);
      const dayCompletions = completions.filter((c) => c.dateKey === dk).length;
      const pct =
        acceptedHabits.length > 0
          ? Math.min(100, Math.round((dayCompletions / acceptedHabits.length) * 100))
          : 0;
      points.push({
        label: dk.slice(5), // MM-DD
        value: pct,
      });
    }
    return points;
  }, [range, todayKey, completions, acceptedHabits.length]);

  // Weekly XP bar chart (last 7 days)
  const weeklyXpBars = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dk = shiftLocalDateKey(todayKey, -(6 - i));
      const [y, m, d] = dk.split('-').map(Number);
      const dayName = new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 1);
      const total = xpEvents
        .filter((e) => e.dateKey === dk)
        .reduce((acc, e) => acc + e.amount, 0);
      return { dateKey: dk, dayLabel: dayName, xp: total };
    });
  }, [xpEvents, todayKey]);

  const maxWeeklyXp = Math.max(50, ...weeklyXpBars.map((b) => b.xp));

  // SVG Geometry for line chart
  const svgW = 340;
  const svgH = 140;
  const padX = 16;
  const padY = 18;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padY * 2;

  const coords = linePoints.map((pt, idx) => {
    const x =
      linePoints.length > 1
        ? padX + (idx / (linePoints.length - 1)) * plotW
        : padX + plotW / 2;
    const y = padY + plotH - (pt.value / 100) * plotH;
    return { ...pt, x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const activeIdx = selectedPointIdx !== null && coords[selectedPointIdx] ? selectedPointIdx : coords.length - 1;
  const activePoint = coords[activeIdx];
  const lastPoint = coords[coords.length - 1];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-white">Progress</h1>
        <p className="text-sm text-[#8A8886] mt-1">
          Consistency metrics and weekly XP volume
        </p>
      </div>

      {acceptedHabits.length === 0 && xpEvents.length === 0 ? (
        <EmptyStateCard
          title="No activity logged yet"
          description="Check off your daily habits or finish a workout to populate your streaks and charts."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Goals Completed Card */}
          <section className="lg:col-span-6 bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-bold text-white">Goals completed</h2>
              <span className="text-2xl font-bold text-white tabular-nums">
                {goalsCompleted}/{goalsTotal}
              </span>
            </div>
            <div className="w-full h-2.5 bg-[#0B0B0B] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#3F8F77] rounded-full transition-all duration-500"
                style={{ width: `${Math.round((goalsCompleted / goalsTotal) * 100)}%` }}
              />
            </div>
            <p className="text-xs text-[#8A8886]">
              Combined habit check-ins and weekly workout targets
            </p>
          </section>

          {/* Habits Streak Card */}
          <section className="lg:col-span-6 bg-[#1C1B1A] rounded-[24px] p-6 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-white">Habits Streak</h2>
              <div className="mt-3 flex items-baseline gap-6">
                <div>
                  <p className="text-xs text-[#8A8886]">Current Streak</p>
                  <p className="text-2xl font-bold text-white tabular-nums mt-0.5">
                    {currentStreak} {currentStreak === 1 ? 'Day' : 'Days'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#8A8886]">Success Rate</p>
                  <p className="text-2xl font-bold text-[#3F8F77] tabular-nums mt-0.5">
                    {successRatePct}%
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Top Category Line Graph */}
          <section className="lg:col-span-7 bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#8A8886]">Top Category</p>
                <h2 className="text-lg font-bold text-white mt-0.5">{topCategory}</h2>
              </div>

              <div className="flex items-center gap-1 bg-[#0B0B0B] p-1 rounded-2xl">
                {RANGES.map((r) => {
                  const active = range === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRange(r);
                        setSelectedPointIdx(null);
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                        active ? 'bg-white text-[#0B0B0B]' : 'text-[#8A8886] hover:text-white'
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>

            {activePoint && (
              <p className="text-xs text-[#8A8886] tabular-nums">
                {activePoint.label}:{' '}
                <span className="text-[#3F8F77] font-semibold">{activePoint.value}%</span>{' '}
                habit completion
              </p>
            )}

            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-40 overflow-visible"
                role="img"
                aria-label={`${topCategory} completion graph over ${range}`}
              >
                <defs>
                  <filter id="dotGlow" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="3.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Dotted vertical week guides */}
                {[0.25, 0.5, 0.75, 1].map((frac, idx) => {
                  const gx = padX + frac * plotW;
                  return (
                    <line
                      key={idx}
                      x1={gx}
                      y1={padY}
                      x2={gx}
                      y2={svgH - padY}
                      stroke="rgba(255,255,255,0.08)"
                      strokeDasharray="3 4"
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Line path in #3F8F77 */}
                {coords.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#3F8F77"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                  />
                )}

                {/* Interactive data points */}
                {coords.map((pt, idx) => {
                  const isEnd = idx === coords.length - 1;
                  const isSelected = idx === activeIdx;
                  return (
                    <g key={`${pt.label}_${idx}`}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isEnd ? 5 : isSelected ? 4.5 : 3}
                        fill="#3F8F77"
                        filter={isEnd ? 'url(#dotGlow)' : undefined}
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={14}
                        fill="transparent"
                        className="cursor-pointer"
                        onClick={() => setSelectedPointIdx(idx)}
                      />
                    </g>
                  );
                })}

                {lastPoint && (
                  <circle
                    cx={lastPoint.x}
                    cy={lastPoint.y}
                    r={8}
                    fill="#3F8F77"
                    opacity={0.22}
                    pointerEvents="none"
                  />
                )}
              </svg>
            </div>
          </section>

          {/* XP Earned This Week Mini Bar Chart */}
          <section className="lg:col-span-5 bg-[#1C1B1A] rounded-[24px] p-6 flex flex-col justify-between space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-bold text-white">XP earned this week</h2>
              <span className="text-sm font-semibold text-[#3F8F77] tabular-nums">
                {weeklyXpBars.reduce((acc, b) => acc + b.xp, 0)} XP
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
              {weeklyXpBars.map((bar) => {
                const heightPct = Math.max(8, Math.round((bar.xp / maxWeeklyXp) * 100));
                return (
                  <div
                    key={bar.dateKey}
                    className="flex flex-col items-center justify-end h-full gap-2"
                  >
                    <span className="text-[10px] text-[#8A8886] tabular-nums">
                      {bar.xp > 0 ? bar.xp : ''}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-xl transition-all duration-300 ${
                          bar.xp > 0 ? 'bg-[#3F8F77]' : 'bg-[#0B0B0B]'
                        }`}
                        style={{ height: `${bar.xp > 0 ? heightPct : 10}%` }}
                        title={`${bar.dateKey}: ${bar.xp} XP`}
                      />
                    </div>
                    <span className="text-xs text-[#8A8886]">{bar.dayLabel}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
