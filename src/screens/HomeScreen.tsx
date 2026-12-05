import { useEffect, useState } from 'react';
import { Check, ChevronRight, Moon, Play, SlidersHorizontal } from 'lucide-react';
import { motion } from 'motion/react';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { EmptyStateCard } from '../components/ScreenStateBanner';
import { HABIT_XP } from '../config/xp.config';
import { atlasService } from '../services/atlasService';
import { workoutService } from '../services/workoutService';
import {
  applyDailyAdjustmentToSession,
  findSplitById,
  resolveActiveWeekDays,
} from '../services/splitService';
import { useBraceStore } from '../store/useBraceStore';
import type { SleepQuality, SorenessLevel } from '../types/brace';
import {
  SLEEP_QUALITY_LABELS,
  SORENESS_LEVEL_LABELS,
} from '../utils/atlasCoaching';
import {
  computeHabitStreak,
  getLevelForXp,
  getLocalDateKey,
  sumXpEvents,
} from '../utils/xp';

const SLEEP_OPTIONS: SleepQuality[] = ['poor', 'fair', 'good', 'great'];
const SORENESS_OPTIONS: SorenessLevel[] = ['none', 'mild', 'moderate', 'high'];

export function HomeScreen() {
  const profile = useBraceStore((s) => s.profile);
  const habits = useBraceStore((s) => s.habits);
  const completions = useBraceStore((s) => s.completions);
  const xpEvents = useBraceStore((s) => s.xpEvents);
  const toggleHabitToday = useBraceStore((s) => s.toggleHabitToday);
  const setActiveTab = useBraceStore((s) => s.setActiveTab);
  const setActiveSubView = useBraceStore((s) => s.setActiveSubView);
  const startWorkout = useBraceStore((s) => s.startWorkout);
  const startSplitSession = useBraceStore((s) => s.startSplitSession);
  const activeSplitId = useBraceStore((s) => s.activeSplitId);
  const customSplits = useBraceStore((s) => s.customSplits);
  const weekdaySelectionBySplit = useBraceStore((s) => s.weekdaySelectionBySplit);
  const weeklyOverrides = useBraceStore((s) => s.weeklyOverrides);
  const workoutLogs = useBraceStore((s) => s.workoutLogs);
  const splitStartDateKey = useBraceStore((s) => s.splitStartDateKey);
  const exerciseSwaps = useBraceStore((s) => s.exerciseSwaps);
  const dailyCheckIns = useBraceStore((s) => s.dailyCheckIns);
  const submitDailyCheckIn = useBraceStore((s) => s.submitDailyCheckIn);
  const setAtlasDraftPrefill = useBraceStore((s) => s.setAtlasDraftPrefill);

  const [nowTick, setNowTick] = useState(() => Date.now());
  const [editingCheckIn, setEditingCheckIn] = useState(false);

  const todayKey = getLocalDateKey();
  const todayCheckIn = dailyCheckIns.find((c) => c.dateKey === todayKey) ?? null;

  const [checkInSleep, setCheckInSleep] = useState<SleepQuality>(
    () => todayCheckIn?.sleepQuality ?? 'good'
  );
  const [checkInSoreness, setCheckInSoreness] = useState<SorenessLevel>(
    () => todayCheckIn?.soreness ?? 'none'
  );

  useEffect(() => {
    const refresh = () => setNowTick(Date.now());
    const onVis = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    const id = window.setInterval(refresh, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(id);
    };
  }, []);

  const totalXp = sumXpEvents(xpEvents);
  const levelInfo = getLevelForXp(totalXp);
  const acceptedHabits = habits.filter((h) => h.accepted && !h.paused);
  const completedTodaySet = new Set(
    completions.filter((c) => c.dateKey === todayKey).map((c) => c.habitId)
  );
  const completedTodayCount = acceptedHabits.filter((h) => completedTodaySet.has(h.id)).length;
  const streak = computeHabitStreak(completions, habits, todayKey);

  const activeSplit = findSplitById(activeSplitId, customSplits);
  const todaySplitDay = activeSplit
    ? resolveActiveWeekDays({
        split: activeSplit,
        todayKey,
        chosenWeekdays: weekdaySelectionBySplit[activeSplit.id],
        weeklyOverrides,
        workoutLogs,
        splitStartDateKey,
      }).find((d) => d.isToday) ?? null
    : null;

  const customPlan = workoutService.buildCustomPlan(profile);
  const nextWorkoutItem =
    customPlan.schedule.find((d) => d.workout !== null)?.workout ??
    workoutService.getAllWorkouts()[0];

  const atlasTip = atlasService.getDailyTip(
    profile,
    streak,
    completedTodayCount,
    acceptedHabits.length
  );

  const hour = new Date(nowTick).getHours();
  const greetingPrefix =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const handleSaveCheckIn = () => {
    submitDailyCheckIn({
      sleepQuality: checkInSleep,
      soreness: checkInSoreness,
    });
    setEditingCheckIn(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Greeting + Level Badge + Green XP Bar */}
      <div className="bg-[#1C1B1A] rounded-[24px] p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-[#8A8886]">{greetingPrefix}</p>
            <h1 className="text-3xl font-bold tracking-tight text-white truncate">
              {profile.name || 'Athlete'}
            </h1>
            <p className="text-sm text-[#8A8886] mt-1">
              Level {levelInfo.current.level} · {levelInfo.current.name}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveSubView('levels')}
            aria-label={`View levels. Current level: ${levelInfo.current.name}`}
            className="min-h-[44px] min-w-[44px] rounded-2xl p-1 hover:bg-white/5 transition-colors shrink-0"
          >
            <BadgeArtwork level={levelInfo.current} size="md" smokeIntensity="light" />
          </button>
        </div>

        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-[#8A8886]">
              {levelInfo.isMaxLevel
                ? 'MAX LEVEL'
                : `${levelInfo.xpIntoLevel} / ${levelInfo.xpRequiredForNext} XP to ${levelInfo.next?.name}`}
            </span>
            <span className="text-white font-medium">{totalXp.toLocaleString()} XP total</span>
          </div>
          <div className="w-full h-2 bg-[#0B0B0B] rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-[#3F8F77] rounded-full"
              initial={false}
              animate={{ width: `${Math.round(levelInfo.progressRatio * 100)}%` }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
        </div>
      </div>

      {/* Main 2-column responsive layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Today's Habits */}
        <div className="lg:col-span-7">
          <section className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">Today&apos;s Habits</h2>
                <p className="text-xs text-[#8A8886] tabular-nums mt-0.5">
                  {completedTodayCount} of {acceptedHabits.length} completed · +25 XP all-clear bonus
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubView('habits')}
                className="min-h-[44px] px-3.5 rounded-2xl bg-[#0B0B0B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10 transition-colors shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manage</span>
              </button>
            </div>

            {acceptedHabits.length === 0 ? (
              <EmptyStateCard
                title="No active habits yet"
                description="Add a small trigger-based habit or accept Atlas suggestions to start building your streak."
                actionLabel="Open Habit Studio"
                onAction={() => setActiveSubView('habits')}
              />
            ) : (
              <div className="space-y-2.5">
                {acceptedHabits.map((habit) => {
                  const done = completedTodaySet.has(habit.id);
                  const xpVal = HABIT_XP[habit.difficulty];
                  return (
                    <motion.button
                      key={habit.id}
                      type="button"
                      onClick={() => toggleHabitToday(habit.id)}
                      whileTap={{ scale: 0.985 }}
                      aria-pressed={done}
                      aria-label={`${habit.title}, ${done ? 'completed' : 'not completed'}, worth ${xpVal} XP`}
                      className="w-full min-h-[60px] px-4 py-3.5 rounded-2xl bg-[#0B0B0B] hover:bg-[#141312] text-left flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            done
                              ? 'bg-[#3F8F77] text-white'
                              : 'border border-white/25 bg-transparent'
                          }`}
                        >
                          {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium leading-snug ${
                              done ? 'line-through text-[#8A8886]' : 'text-white'
                            }`}
                          >
                            {habit.title}
                          </p>
                          <p className="text-xs text-[#8A8886] mt-0.5 leading-snug">
                            {habit.trigger} · {habit.difficulty}
                            {habit.editedByAtlas ? ' · Atlas' : ''}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-semibold tabular-nums shrink-0 ${
                          done ? 'text-[#3F8F77]' : 'text-[#8A8886]'
                        }`}
                      >
                        +{xpVal} XP
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Morning Check-in (when pending/editing), Next Workout, Atlas Tip */}
        <div className="lg:col-span-5 space-y-6">
          {(!todayCheckIn || editingCheckIn) && (
            <section
              className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4"
              data-testid="home-morning-checkin"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Moon className="w-4 h-4 text-[#3F8F77]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-white">Morning Check-in</h2>
                </div>
                {editingCheckIn ? (
                  <button
                    type="button"
                    onClick={() => setEditingCheckIn(false)}
                    className="text-xs font-medium text-[#8A8886] hover:text-white"
                  >
                    Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAtlasDraftPrefill('Morning check-in');
                      setActiveTab('atlas');
                    }}
                    className="text-xs font-medium text-white hover:underline"
                  >
                    Ask Atlas
                  </button>
                )}
              </div>

              <p className="text-xs text-[#8A8886] leading-relaxed">
                How did you sleep and how sore are you? Atlas adjusts today&apos;s session.
              </p>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#8A8886]">Sleep</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SLEEP_OPTIONS.map((q) => {
                      const active = checkInSleep === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          data-testid={`checkin-sleep-${q}`}
                          aria-pressed={active}
                          onClick={() => setCheckInSleep(q)}
                          className={`min-h-[38px] px-2.5 rounded-xl text-xs font-medium transition-colors ${
                            active
                              ? 'bg-white text-[#0B0B0B]'
                              : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                          }`}
                        >
                          {SLEEP_QUALITY_LABELS[q]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#8A8886]">Soreness</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SORENESS_OPTIONS.map((s) => {
                      const active = checkInSoreness === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          data-testid={`checkin-soreness-${s}`}
                          aria-pressed={active}
                          onClick={() => setCheckInSoreness(s)}
                          className={`min-h-[38px] px-2 rounded-xl text-xs font-medium transition-colors ${
                            active
                              ? 'bg-white text-[#0B0B0B]'
                              : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                          }`}
                        >
                          {SORENESS_LEVEL_LABELS[s]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="submit-morning-checkin"
                onClick={handleSaveCheckIn}
                className="w-full min-h-[44px] rounded-2xl bg-[#3F8F77] text-white text-sm font-semibold hover:bg-[#357a65] transition-colors"
              >
                Check in &amp; adjust today
              </button>
            </section>
          )}

          {/* Next Workout Card */}
          {activeSplit && todaySplitDay ? (
            <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4" data-testid="home-next-workout">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#8A8886]">
                  Next Workout · {activeSplit.name}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('workouts')}
                  className="text-xs font-medium text-white/80 hover:text-white inline-flex items-center gap-1 min-h-[36px]"
                >
                  <span>My Split</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              {!todaySplitDay.isRest && todaySplitDay.session ? (
                <>
                  <div>
                    <h3 className="text-lg font-bold text-white">{todaySplitDay.session.name}</h3>
                    <p className="text-xs text-[#8A8886] mt-1">
                      {todaySplitDay.session.muscleGroups
                        .map((m) => m.charAt(0).toUpperCase() + m.slice(1))
                        .join(' · ')}
                    </p>
                  </div>

                  {todayCheckIn && (
                    <div
                      className="bg-[#0B0B0B] rounded-2xl p-3.5 space-y-1"
                      data-testid="home-readiness-summary"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            todayCheckIn.adjustment.mode === 'recovery' ||
                            todayCheckIn.adjustment.mode === 'lighter'
                              ? 'text-[#E5A93C]'
                              : 'text-[#3F8F77]'
                          }`}
                        >
                          {todayCheckIn.adjustment.headline}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCheckInSleep(todayCheckIn.sleepQuality);
                            setCheckInSoreness(todayCheckIn.soreness);
                            setEditingCheckIn(true);
                          }}
                          className="text-[11px] font-medium text-[#8A8886] hover:text-white shrink-0"
                        >
                          Edit check-in
                        </button>
                      </div>
                      <p className="text-xs text-[#8A8886] leading-relaxed">
                        {todayCheckIn.adjustment.atlasSummary}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="home-start-workout"
                    onClick={() => {
                      const targetSession = todayCheckIn
                        ? applyDailyAdjustmentToSession(
                            todaySplitDay.session!,
                            todayCheckIn.adjustment,
                            profile,
                            exerciseSwaps
                          )
                        : todaySplitDay.session!;
                      setActiveTab('workouts');
                      startSplitSession(activeSplit.id, todaySplitDay.weekday, targetSession);
                    }}
                    className="w-full min-h-[46px] rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/90 transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>
                      {todaySplitDay.isCompleted ? 'Run Session Again' : 'Start Workout'}
                    </span>
                  </button>
                </>
              ) : (
                <>
                  <div>
                    <h3 className="text-lg font-bold text-white">Rest day</h3>
                    <p className="text-xs text-[#8A8886] mt-1 leading-relaxed">
                      {todaySplitDay.recoveryTip ||
                        'Light walking, hydration, and 7.5+ hours of sleep.'}
                    </p>
                  </div>
                  {todayCheckIn && (
                    <div
                      className="bg-[#0B0B0B] rounded-2xl p-3.5 space-y-1"
                      data-testid="home-readiness-summary"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            todayCheckIn.adjustment.mode === 'recovery' ||
                            todayCheckIn.adjustment.mode === 'lighter'
                              ? 'text-[#E5A93C]'
                              : 'text-[#3F8F77]'
                          }`}
                        >
                          {todayCheckIn.adjustment.headline}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCheckInSleep(todayCheckIn.sleepQuality);
                            setCheckInSoreness(todayCheckIn.soreness);
                            setEditingCheckIn(true);
                          }}
                          className="text-[11px] font-medium text-[#8A8886] hover:text-white shrink-0"
                        >
                          Edit check-in
                        </button>
                      </div>
                      <p className="text-xs text-[#8A8886] leading-relaxed">
                        {todayCheckIn.adjustment.atlasSummary}
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('workouts')}
                    className="w-full min-h-[46px] rounded-2xl bg-[#0B0B0B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/10 transition-colors"
                  >
                    <span>View Weekly Schedule</span>
                  </button>
                </>
              )}
            </div>
          ) : (
            nextWorkoutItem && (
              <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4" data-testid="home-next-workout">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[#8A8886]">Next Workout</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('workouts')}
                    className="text-xs font-medium text-white/80 hover:text-white inline-flex items-center gap-1 min-h-[36px]"
                  >
                    <span>Library</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">{nextWorkoutItem.title}</h3>
                  <p className="text-xs text-[#8A8886] mt-1">
                    {nextWorkoutItem.category} · {nextWorkoutItem.durationMinutes} min ·{' '}
                    {nextWorkoutItem.exercises.length} exercises
                  </p>
                </div>
                {todayCheckIn && (
                  <div className="bg-[#0B0B0B] rounded-2xl p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#3F8F77]">
                        {todayCheckIn.adjustment.headline}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCheckInSleep(todayCheckIn.sleepQuality);
                          setCheckInSoreness(todayCheckIn.soreness);
                          setEditingCheckIn(true);
                        }}
                        className="text-[11px] font-medium text-[#8A8886] hover:text-white shrink-0"
                      >
                        Edit check-in
                      </button>
                    </div>
                    <p className="text-xs text-[#8A8886]">{todayCheckIn.adjustment.guidance}</p>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('workouts');
                    startWorkout(nextWorkoutItem.id);
                  }}
                  className="w-full min-h-[46px] rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/90 transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Start Workout</span>
                </button>
              </div>
            )
          )}

          {/* Quick Atlas Tip */}
          <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#8A8886]">Atlas Tip</p>
              <button
                type="button"
                onClick={() => setActiveTab('atlas')}
                className="text-xs font-medium text-white hover:underline min-h-[32px]"
              >
                Ask Atlas
              </button>
            </div>
            <p className="text-sm text-white leading-relaxed">{atlasTip}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
