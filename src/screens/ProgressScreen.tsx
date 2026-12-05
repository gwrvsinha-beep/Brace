import { useMemo, useState } from 'react';
import { Check, Flag, Sparkles, Target, TrendingUp } from 'lucide-react';
import { EmptyStateCard } from '../components/ScreenStateBanner';
import { useBraceStore } from '../store/useBraceStore';
import {
  analyzeWeeklyTrainingAndPlateaus,
  evaluateGoalPlanProgress,
} from '../utils/atlasCoaching';
import { formatWeightDisplay } from '../utils/bodyStats';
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
  const workoutLogs = useBraceStore((s) => s.workoutLogs);
  const xpEvents = useBraceStore((s) => s.xpEvents);
  const profile = useBraceStore((s) => s.profile);
  const dailyCheckIns = useBraceStore((s) => s.dailyCheckIns);
  const weightHistory = useBraceStore((s) => s.weightHistory);
  const goalPlan = useBraceStore((s) => s.goalPlan);
  const weeklyReports = useBraceStore((s) => s.weeklyReports);
  const setActiveTab = useBraceStore((s) => s.setActiveTab);
  const setAtlasDraftPrefill = useBraceStore((s) => s.setAtlasDraftPrefill);
  const sendAtlasMessage = useBraceStore((s) => s.sendAtlasMessage);
  const clearGoalPlan = useBraceStore((s) => s.clearGoalPlan);

  const [range, setRange] = useState<TimeRange>('4W');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);

  const todayKey = getLocalDateKey();
  const acceptedHabits = habits.filter((h) => h.accepted);
  const currentStreak = computeHabitStreak(completions, habits, todayKey);
  const isRestrictedHealth = profile.ageRange === 'under_18' || Boolean(profile.healthCaution);

  const goalEvaluation = useMemo(
    () =>
      goalPlan
        ? evaluateGoalPlanProgress(goalPlan, {
            currentWeightKg: profile.bodyStats?.weightKg,
            workoutSessions,
            completions,
            habits,
            todayKey,
          })
        : null,
    [goalPlan, profile.bodyStats?.weightKg, workoutSessions, completions, habits, todayKey]
  );

  const weeklyAnalysis = useMemo(
    () =>
      analyzeWeeklyTrainingAndPlateaus({
        workoutLogs,
        workoutSessions,
        habits,
        completions,
        checkIns: dailyCheckIns,
        weightHistory,
        profile,
        todayKey,
      }),
    [workoutLogs, workoutSessions, habits, completions, dailyCheckIns, weightHistory, profile, todayKey]
  );

  const latestReport = weeklyReports[0] ?? null;

  // Success rate over last 14 days (or active history)
  const { goalsCompleted, goalsTotal, successRatePct, topCategory } = useMemo(() => {
    const windowDays = 14;
    const possible = Math.max(1, acceptedHabits.length * windowDays);
    const minKey = shiftLocalDateKey(todayKey, -(windowDays - 1));
    const actualCompletions = completions.filter(
      (c) => c.dateKey >= minKey && c.dateKey <= todayKey && acceptedHabits.some((h) => h.id === c.habitId)
    ).length;

    const rate = acceptedHabits.length > 0 ? Math.min(100, Math.round((actualCompletions / possible) * 100)) : 0;

    // Weekly + habit goals metric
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

  const handleRunWeeklyReport = () => {
    setActiveTab('atlas');
    void sendAtlasMessage("Give me my weekly report, spot plateaus, and set next week's focus");
  };

  const handleOpenGoalInAtlas = () => {
    setAtlasDraftPrefill(
      isRestrictedHealth ? 'Help me build a 12-week strength goal plan' : 'I want to lose 6 kg'
    );
    setActiveTab('atlas');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-white">Progress</h1>
        <p className="text-sm text-[#8A8886] mt-1">
          Consistency metrics, 12-week checkpoints, and weekly Atlas reports
        </p>
      </div>

      {/* 12-Week Goal Plan & Weekly Report Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 12-Week Goal Plan Card */}
        <section
          data-testid="progress-goal-plan-card"
          className="lg:col-span-6 bg-[#1C1B1A] rounded-[24px] p-6 space-y-4 flex flex-col justify-between"
        >
          {goalPlan && goalEvaluation ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#8A8886]">
                    <Target className="w-3.5 h-3.5 text-[#3F8F77]" aria-hidden="true" />
                    <span>12-Week Goal Plan · Week {goalEvaluation.currentWeek}/12</span>
                  </div>
                  <h2 className="text-lg font-bold text-white mt-1 truncate">{goalPlan.title}</h2>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-[#0B0B0B] text-xs font-semibold text-[#3F8F77] shrink-0">
                  {goalEvaluation.paceLabel}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="w-full h-2.5 bg-[#0B0B0B] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#3F8F77] rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(4, Math.round(goalEvaluation.overallProgressRatio * 100))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-[#8A8886] tabular-nums">
                  <span>
                    {goalEvaluation.completedCount}/{goalEvaluation.totalCheckpoints} checkpoints
                  </span>
                  {goalPlan.startWeightKg !== undefined && goalPlan.targetWeightKg !== undefined && (
                    <span className="text-white font-medium">
                      {formatWeightDisplay(profile.bodyStats.weightKg, profile.units)} /{' '}
                      {formatWeightDisplay(goalPlan.targetWeightKg, profile.units)}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-xs text-[#8A8886] leading-relaxed">
                {goalPlan.weeklyTargetSummary}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {goalEvaluation.checkpoints.map((cp) => (
                  <div
                    key={cp.id}
                    className={`rounded-2xl p-3 space-y-1 border ${
                      cp.status === 'completed'
                        ? 'bg-[#3F8F77]/15 border-[#3F8F77]/40'
                        : cp.status === 'current'
                        ? 'bg-[#0B0B0B] border-white/25'
                        : 'bg-[#0B0B0B] border-white/5 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-white">
                        Week {cp.weekNumber}
                      </span>
                      {cp.completed && <Check className="w-3.5 h-3.5 text-[#3F8F77]" aria-hidden="true" />}
                    </div>
                    <p className="text-[11px] text-[#8A8886] leading-snug">{cp.targetMetricLabel}</p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={handleOpenGoalInAtlas}
                  className="text-xs font-medium text-white hover:underline"
                >
                  Adjust plan with Atlas
                </button>
                <button
                  type="button"
                  onClick={clearGoalPlan}
                  className="text-xs font-medium text-[#8A8886] hover:text-white"
                >
                  Clear goal
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#8A8886]">
                <Target className="w-4 h-4 text-[#3F8F77]" aria-hidden="true" />
                <span>12-Week Goal Plan</span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Build checkpoints with Atlas</h2>
                <p className="text-xs text-[#8A8886] mt-1 leading-relaxed">
                  {isRestrictedHealth
                    ? 'Set a 12-week strength or consistency goal and Atlas will build Week 3, 6, 9, and 12 checkpoints.'
                    : 'Tell Atlas a goal like "I want to lose 6 kg" and it will map Week 3, 6, 9, and 12 checkpoints and track your pace.'}
                </p>
              </div>
              <button
                type="button"
                data-testid="set-goal-plan-cta"
                onClick={handleOpenGoalInAtlas}
                className="w-full min-h-[44px] rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold hover:bg-white/90 transition-colors"
              >
                Set 12-week goal with Atlas
              </button>
            </div>
          )}
        </section>

        {/* Weekly Report & Next Week Focus Card */}
        <section
          data-testid="progress-weekly-report-card"
          className="lg:col-span-6 bg-[#1C1B1A] rounded-[24px] p-6 space-y-4 flex flex-col justify-between"
        >
          {latestReport ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#8A8886]">
                    <TrendingUp className="w-3.5 h-3.5 text-[#3F8F77]" aria-hidden="true" />
                    <span>
                      Weekly Report · {latestReport.weekStartKey} to {latestReport.weekEndKey}
                    </span>
                  </div>
                  <p className="text-sm text-white mt-2 leading-relaxed">{latestReport.summary}</p>
                </div>
              </div>

              <div className="bg-[#0B0B0B] border border-[#3F8F77]/35 rounded-2xl p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#3F8F77]">
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Next week&apos;s focus</span>
                </div>
                <p className="text-sm font-medium text-white leading-snug">
                  {latestReport.nextWeekFocus}
                </p>
                {latestReport.suggestedAdjustment && (
                  <p className="text-xs text-[#8A8886] mt-1">{latestReport.suggestedAdjustment}</p>
                )}
              </div>

              {latestReport.plateaus.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#8A8886]">Plateaus spotted</p>
                  <ul className="space-y-1 text-xs text-white/90 list-disc pl-4">
                    {latestReport.plateaus.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                data-testid="run-weekly-report-btn"
                onClick={handleRunWeeklyReport}
                className="w-full min-h-[42px] rounded-2xl bg-[#0B0B0B] text-white text-xs font-semibold hover:bg-white/10 transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#3F8F77]" aria-hidden="true" />
                <span>Refresh weekly report</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#8A8886]">
                <TrendingUp className="w-4 h-4 text-[#3F8F77]" aria-hidden="true" />
                <span>Weekly Report</span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Spot plateaus &amp; set focus</h2>
                <p className="text-xs text-[#8A8886] mt-1 leading-relaxed">
                  This week: {weeklyAnalysis.workoutsCompleted}/{weeklyAnalysis.workoutsTarget}{' '}
                  workouts · {weeklyAnalysis.habitCompletionPct}% habits
                  {weeklyAnalysis.plateaus.length > 0
                    ? ` · ${weeklyAnalysis.plateaus.length} potential plateau flagged`
                    : ''}
                  .
                </p>
              </div>
              {weeklyAnalysis.plateaus.length > 0 && (
                <div className="bg-[#0B0B0B] rounded-2xl p-3.5 space-y-1">
                  <p className="text-[11px] font-semibold text-[#E5A93C]">Detected signal</p>
                  <p className="text-xs text-white/90">
                    {weeklyAnalysis.plateaus[0].exerciseName}:{' '}
                    {weeklyAnalysis.plateaus[0].suggestion}
                  </p>
                </div>
              )}
              <button
                type="button"
                data-testid="run-weekly-report-btn"
                onClick={handleRunWeeklyReport}
                className="w-full min-h-[44px] rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold hover:bg-white/90 transition-colors"
              >
                Run weekly report
              </button>
            </div>
          )}
        </section>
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
