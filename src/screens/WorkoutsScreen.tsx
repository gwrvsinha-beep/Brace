import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { EmptyStateCard } from '../components/ScreenStateBanner';
import { ActiveSplitSessionView } from '../components/splits/ActiveSplitSessionView';
import { BrowseSplitsView } from '../components/splits/BrowseSplitsView';
import { CustomSplitBuilder } from '../components/splits/CustomSplitBuilder';
import { formatUnitLabel } from '../components/splits/ExerciseSwapModal';
import { MySplitView } from '../components/splits/MySplitView';
import { SplitPreviewView } from '../components/splits/SplitPreviewView';
import { findSplitById } from '../services/splitService';
import { workoutService } from '../services/workoutService';
import { useBraceStore } from '../store/useBraceStore';
import type { CustomSplit, Split, Workout, WorkoutCategory } from '../types/brace';
import { getLocalDateKey, getWorkoutXpAmount } from '../utils/xp';

type WorkoutsSegment = 'my_split' | 'browse_splits' | 'library';

const CATEGORIES: Array<WorkoutCategory | 'All'> = [
  'All',
  'Strength',
  'Cardio',
  'Mobility',
  'HIIT',
  'Home',
];

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function WorkoutsScreen() {
  const profile = useBraceStore((s) => s.profile);
  const activeWorkoutId = useBraceStore((s) => s.activeWorkoutId);
  const activeSplitSession = useBraceStore((s) => s.activeSplitSession);
  const lastCompletedSummary = useBraceStore((s) => s.lastCompletedSummary);
  const startWorkout = useBraceStore((s) => s.startWorkout);
  const startSplitSession = useBraceStore((s) => s.startSplitSession);
  const exitWorkout = useBraceStore((s) => s.exitWorkout);
  const completeWorkoutSession = useBraceStore((s) => s.completeWorkoutSession);
  const completeSplitSession = useBraceStore((s) => s.completeSplitSession);
  const clearWorkoutSummary = useBraceStore((s) => s.clearWorkoutSummary);

  // Training Splits state & actions
  const activeSplitId = useBraceStore((s) => s.activeSplitId);
  const customSplits = useBraceStore((s) => s.customSplits);
  const splitStartDateKey = useBraceStore((s) => s.splitStartDateKey);
  const weekdaySelectionBySplit = useBraceStore((s) => s.weekdaySelectionBySplit);
  const weeklyOverrides = useBraceStore((s) => s.weeklyOverrides);
  const workoutLogs = useBraceStore((s) => s.workoutLogs);
  const exerciseSwaps = useBraceStore((s) => s.exerciseSwaps);
  const activateSplit = useBraceStore((s) => s.activateSplit);
  const skipSplitDay = useBraceStore((s) => s.skipSplitDay);
  const swapSplitDay = useBraceStore((s) => s.swapSplitDay);
  const swapSessionExercise = useBraceStore((s) => s.swapSessionExercise);
  const saveCustomSplit = useBraceStore((s) => s.saveCustomSplit);
  const duplicateCustomSplit = useBraceStore((s) => s.duplicateCustomSplit);
  const deleteCustomSplit = useBraceStore((s) => s.deleteCustomSplit);
  const setActiveTab = useBraceStore((s) => s.setActiveTab);
  const setAtlasDraftPrefill = useBraceStore((s) => s.setAtlasDraftPrefill);

  const [segment, setSegment] = useState<WorkoutsSegment>('my_split');
  const [previewSplit, setPreviewSplit] = useState<Split | null>(null);
  const [builderState, setBuilderState] = useState<{
    open: boolean;
    editing: CustomSplit | null;
  }>({ open: false, editing: null });

  // Library state
  const [selectedCategory, setSelectedCategory] = useState<WorkoutCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCustomPlan, setShowCustomPlan] = useState(false);

  // Active library workout state
  const [checkedSets, setCheckedSets] = useState<Record<string, boolean>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [restRunning, setRestRunning] = useState(false);

  const activeSplit = useMemo(
    () => findSplitById(activeSplitId, customSplits),
    [activeSplitId, customSplits]
  );

  const activeWorkout: Workout | undefined = useMemo(
    () => (activeWorkoutId ? workoutService.getWorkoutById(activeWorkoutId) : undefined),
    [activeWorkoutId]
  );

  // Reset active library session state whenever a new workout opens
  useEffect(() => {
    setCheckedSets({});
    setElapsedSeconds(0);
    setRestSecondsLeft(0);
    setRestRunning(false);
  }, [activeWorkoutId]);

  // Session elapsed timer (library workout)
  useEffect(() => {
    if (!activeWorkout) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeWorkout]);

  // Rest countdown timer (library workout)
  useEffect(() => {
    if (!restRunning || restSecondsLeft <= 0) {
      if (restRunning && restSecondsLeft <= 0) setRestRunning(false);
      return;
    }
    const id = window.setInterval(() => {
      setRestSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning, restSecondsLeft]);

  const customPlan = useMemo(() => workoutService.buildCustomPlan(profile), [profile]);

  const filteredWorkouts = useMemo(() => {
    const base = workoutService.getWorkoutsByCategory(selectedCategory);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (w) =>
        w.title.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q) ||
        w.category.toLowerCase().includes(q)
    );
  }, [selectedCategory, searchQuery]);

  const handleAskAtlasForSplit = () => {
    setAtlasDraftPrefill(
      `Which training split should I run right now for my goal (${profile.goal.replace(
        /_/g,
        ' '
      )}) on ${profile.daysPerWeek} days per week with ${profile.equipment.replace(/_/g, ' ')}?`
    );
    setActiveTab('atlas');
  };

  // 1. Summary Screen after completing a workout (Library or Split)
  if (lastCompletedSummary) {
    const unitLabel = formatUnitLabel(profile.units);
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-[#1C1B1A] rounded-[24px] p-8 max-w-xl mx-auto text-center space-y-6"
      >
        <div className="w-14 h-14 rounded-2xl bg-[#3F8F77]/15 flex items-center justify-center mx-auto">
          <Check className="w-7 h-7 text-[#3F8F77]" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[#3F8F77]">Session Logged</p>
          <h1 className="text-3xl font-bold tracking-tight text-white">
            {lastCompletedSummary.workoutTitle}
          </h1>
          <p className="text-sm text-[#8A8886] tabular-nums">
            {Math.max(1, Math.round(lastCompletedSummary.durationSeconds / 60))} minutes completed
          </p>
        </div>

        <div
          className={`grid gap-3 ${
            lastCompletedSummary.totalVolume !== undefined ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          <div className="bg-[#0B0B0B] rounded-2xl p-4 sm:p-5 space-y-1">
            <p className="text-xs text-[#8A8886]">XP Earned</p>
            <p className="text-2xl sm:text-4xl font-bold text-[#3F8F77] tabular-nums whitespace-nowrap">
              +{lastCompletedSummary.xpEarned} XP
            </p>
          </div>

          {lastCompletedSummary.totalVolume !== undefined && (
            <div className="bg-[#0B0B0B] rounded-2xl p-4 sm:p-5 space-y-1">
              <p className="text-xs text-[#8A8886]">Total Volume</p>
              <p className="text-2xl sm:text-4xl font-bold text-white tabular-nums whitespace-nowrap">
                {lastCompletedSummary.totalVolume.toLocaleString()} {unitLabel}
              </p>
            </div>
          )}
        </div>

        {lastCompletedSummary.cappedReason && (
          <p className="text-xs text-[#8A8886]">{lastCompletedSummary.cappedReason}</p>
        )}
        {lastCompletedSummary.leveledUpTo && (
          <p className="text-sm font-semibold text-white">
            Promoted to Level {lastCompletedSummary.leveledUpTo.level} ·{' '}
            {lastCompletedSummary.leveledUpTo.name}
          </p>
        )}

        <button
          type="button"
          onClick={clearWorkoutSummary}
          className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
        >
          Back to Workouts
        </button>
      </motion.div>
    );
  }

  // 2A. Active Split Session Runner
  if (activeSplitSession) {
    const sessionSplit = findSplitById(activeSplitSession.splitId, customSplits);
    return (
      <ActiveSplitSessionView
        splitId={activeSplitSession.splitId}
        splitName={sessionSplit?.name ?? 'Training Split'}
        weekday={activeSplitSession.weekday}
        session={activeSplitSession.session}
        profile={profile}
        exerciseSwaps={exerciseSwaps}
        workoutLogs={workoutLogs}
        onSwapExercise={swapSessionExercise}
        onExit={exitWorkout}
        onComplete={completeSplitSession}
      />
    );
  }

  // 2B. Active Library Workout Screen (unchanged)
  if (activeWorkout) {
    const totalSets = activeWorkout.exercises.reduce((acc, ex) => acc + ex.sets, 0);
    const completedSets = Object.values(checkedSets).filter(Boolean).length;
    const predictedXp = getWorkoutXpAmount(activeWorkout.durationMinutes * 60);

    const toggleSet = (exerciseId: string, setIdx: number, restSec: number) => {
      const key = `${exerciseId}_${setIdx}`;
      const nextVal = !checkedSets[key];
      setCheckedSets((prev) => ({ ...prev, [key]: nextVal }));
      if (nextVal) {
        setRestSecondsLeft(restSec);
        setRestRunning(true);
      }
    };

    const handleFinish = () => {
      const loggedDuration =
        completedSets > 0
          ? Math.max(elapsedSeconds, activeWorkout.durationMinutes * 60)
          : elapsedSeconds;

      completeWorkoutSession({
        workout: activeWorkout,
        durationSeconds: loggedDuration,
        completedSets,
        totalSets,
      });
    };

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={exitWorkout}
              aria-label="Exit workout"
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#1C1B1A] flex items-center justify-center hover:bg-white/10 transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5 text-white" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-white truncate">
                {activeWorkout.title}
              </h1>
              <p className="text-xs text-[#8A8886] tabular-nums">
                {activeWorkout.category} · {activeWorkout.durationMinutes} min · +{predictedXp} XP
              </p>
            </div>
          </div>

          <div className="bg-[#1C1B1A] rounded-2xl px-4 py-2.5 text-right shrink-0">
            <p className="text-[11px] text-[#8A8886]">Session</p>
            <p className="text-sm font-semibold text-white tabular-nums">
              {formatSeconds(elapsedSeconds)}
            </p>
          </div>
        </div>

        {/* Rest Timer Bar */}
        <div className="bg-[#1C1B1A] rounded-[24px] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Clock className="w-5 h-5 text-[#8A8886]" aria-hidden="true" />
            <div>
              <p className="text-xs text-[#8A8886]">Rest Timer</p>
              <p className="text-2xl font-bold text-white tabular-nums">
                {formatSeconds(restSecondsLeft)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (restSecondsLeft === 0) setRestSecondsLeft(60);
                setRestRunning((r) => !r);
              }}
              className="min-h-[44px] px-4 rounded-2xl bg-[#0B0B0B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10"
            >
              {restRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Start 60s</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setRestRunning(false);
                setRestSecondsLeft(0);
              }}
              aria-label="Reset rest timer"
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#0B0B0B] text-[#8A8886] hover:text-white flex items-center justify-center"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Warm-up */}
        <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-1">
          <p className="text-xs font-medium text-[#8A8886]">Warm-Up</p>
          <p className="text-sm text-white">{activeWorkout.warmup}</p>
        </div>

        {/* Exercises & Set Tracker */}
        <div className="space-y-4">
          {activeWorkout.exercises.map((ex, idx) => (
            <div key={ex.id} className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#8A8886]">Exercise {idx + 1}</p>
                  <h2 className="text-base font-bold text-white mt-0.5">{ex.name}</h2>
                  <p className="text-xs text-[#8A8886] mt-0.5 tabular-nums">
                    {ex.sets} sets · {ex.reps} reps · {ex.restSeconds}s rest
                    {ex.notes ? ` · ${ex.notes}` : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {Array.from({ length: ex.sets }, (_, sIdx) => {
                  const key = `${ex.id}_${sIdx}`;
                  const done = !!checkedSets[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleSet(ex.id, sIdx, ex.restSeconds)}
                      aria-pressed={done}
                      className={`min-h-[44px] px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-75 tabular-nums ${
                        done
                          ? 'bg-[#3F8F77] text-white'
                          : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                      }`}
                    >
                      {done && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>Set {sIdx + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Cooldown & Complete CTA */}
        <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-4">
          <div>
            <p className="text-xs font-medium text-[#8A8886]">Cooldown</p>
            <p className="text-sm text-white mt-1">{activeWorkout.cooldown}</p>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            className="w-full min-h-[50px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 active:scale-[0.99] transition-all tabular-nums"
          >
            Complete workout ({completedSets}/{totalSets} sets)
          </button>
        </div>
      </div>
    );
  }

  // 3. Split Preview Screen
  if (previewSplit) {
    return (
      <SplitPreviewView
        split={previewSplit}
        profile={profile}
        savedWeekdays={weekdaySelectionBySplit[previewSplit.id]}
        isActiveSplit={activeSplitId === previewSplit.id}
        onBack={() => setPreviewSplit(null)}
        onActivate={(splitId, chosenWeekdays) => {
          activateSplit(splitId, chosenWeekdays);
          setPreviewSplit(null);
          setSegment('my_split');
        }}
      />
    );
  }

  // 4. Custom Split Builder Wizard
  if (builderState.open) {
    return (
      <CustomSplitBuilder
        profile={profile}
        editingSplit={builderState.editing}
        onCancel={() => setBuilderState({ open: false, editing: null })}
        onSaveAndActivate={(customSplit) => {
          saveCustomSplit(customSplit, true);
          setBuilderState({ open: false, editing: null });
          setSegment('my_split');
        }}
      />
    );
  }

  // 5. Main Workouts Page with Segmented Control
  const todayKey = getLocalDateKey();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Workouts</h1>
          <p className="text-sm text-[#8A8886] mt-1">
            Structured training splits and on-demand sessions
          </p>
        </div>

        {segment === 'library' && (
          <button
            type="button"
            onClick={() => setShowCustomPlan((v) => !v)}
            className="min-h-[44px] px-4 rounded-2xl bg-[#1C1B1A] text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-white/10 transition-colors self-start sm:self-auto shrink-0"
          >
            <Sparkles className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
            <span>{showCustomPlan ? 'Hide Atlas Plan' : 'Atlas Custom Plan'}</span>
          </button>
        )}
      </div>

      {/* Segmented Control: My Split | Browse Splits | Library */}
      <div
        className="bg-[#1C1B1A] rounded-2xl p-1.5 grid grid-cols-3 gap-1.5"
        role="tablist"
        aria-label="Workouts view"
      >
        {(
          [
            { id: 'my_split', label: 'My Split' },
            { id: 'browse_splits', label: 'Browse Splits' },
            { id: 'library', label: 'Library' },
          ] as Array<{ id: WorkoutsSegment; label: string }>
        ).map((tab) => {
          const active = segment === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSegment(tab.id)}
              className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                active
                  ? 'bg-white text-[#0B0B0B]'
                  : 'text-[#8A8886] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SEGMENT 1: MY SPLIT */}
      {segment === 'my_split' && (
        <MySplitView
          activeSplit={activeSplit}
          customSplits={customSplits}
          profile={profile}
          todayKey={todayKey}
          chosenWeekdays={activeSplit ? weekdaySelectionBySplit[activeSplit.id] : undefined}
          weeklyOverrides={weeklyOverrides}
          workoutLogs={workoutLogs}
          splitStartDateKey={splitStartDateKey}
          exerciseSwaps={exerciseSwaps}
          onStartSession={startSplitSession}
          onChangeSplit={() => setSegment('browse_splits')}
          onCreateSplit={() => setBuilderState({ open: true, editing: null })}
          onEditCustomSplit={(cs) => setBuilderState({ open: true, editing: cs })}
          onDuplicateSplit={(id) => {
            duplicateCustomSplit(id);
          }}
          onDeleteCustomSplit={deleteCustomSplit}
          onActivateSplit={(id) => activateSplit(id)}
          onSkipDay={skipSplitDay}
          onSwapDay={swapSplitDay}
          onSwapExercise={swapSessionExercise}
          onAskAtlasForSplit={handleAskAtlasForSplit}
        />
      )}

      {/* SEGMENT 2: BROWSE SPLITS */}
      {segment === 'browse_splits' && (
        <BrowseSplitsView
          profile={profile}
          activeSplitId={activeSplitId}
          onPreviewSplit={(split) => setPreviewSplit(split)}
          onCreateSplit={() => setBuilderState({ open: true, editing: null })}
          onAskAtlasForSplit={handleAskAtlasForSplit}
        />
      )}

      {/* SEGMENT 3: LIBRARY (Unchanged) */}
      {segment === 'library' && (
        <div className="space-y-6">
          {showCustomPlan && (
            <section className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
              <div>
                <p className="text-xs font-medium text-[#3F8F77]">Tailored Weekly Split</p>
                <h2 className="text-xl font-bold text-white mt-0.5">{customPlan.headline}</h2>
                <p className="text-sm text-[#8A8886] mt-1">{customPlan.rationale}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {customPlan.schedule.map((slot) => (
                  <div
                    key={slot.dayLabel}
                    className="bg-[#0B0B0B] rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#8A8886]">
                        {slot.dayLabel} · {slot.focus}
                      </p>
                      <p className="text-sm font-semibold text-white mt-1">
                        {slot.workout ? slot.workout.title : 'Active Recovery Walk & Mobility'}
                      </p>
                    </div>
                    {slot.workout && (
                      <button
                        type="button"
                        onClick={() => startWorkout(slot.workout!.id)}
                        className="min-h-[40px] w-full rounded-xl bg-[#1C1B1A] text-white text-xs font-semibold hover:bg-white hover:text-[#0B0B0B] transition-colors"
                      >
                        Start ({slot.workout.durationMinutes}m)
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Search + Category Filters */}
          <div className="space-y-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#8A8886] absolute left-4 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search workouts by movement or focus"
                aria-label="Search workouts"
                className="w-full min-h-[46px] pl-11 pr-4 rounded-2xl bg-[#1C1B1A] text-white placeholder-[#8A8886] text-sm border border-white/5 focus:outline-none focus:border-white/25"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-h-[44px] px-4 rounded-2xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-white text-[#0B0B0B]'
                        : 'bg-[#1C1B1A] text-[#8A8886] hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Workout Cards */}
          {filteredWorkouts.length === 0 ? (
            <EmptyStateCard
              title="No workouts match that filter"
              description="Clear your search query or switch back to All categories."
              actionLabel="Show All Workouts"
              onAction={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredWorkouts.map((w) => {
                const xp = getWorkoutXpAmount(w.durationMinutes * 60);
                return (
                  <article
                    key={w.id}
                    className="bg-[#1C1B1A] rounded-[24px] p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <p className="text-xs text-[#8A8886] tabular-nums">
                        {w.category} · {w.durationMinutes} min · {w.difficulty} · +{xp} XP
                      </p>
                      <h2 className="text-lg font-bold text-white">{w.title}</h2>
                      <p className="text-sm text-[#8A8886] leading-relaxed">
                        {w.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/5">
                      <span className="text-xs text-[#8A8886] tabular-nums">
                        {w.exercises.length} exercises
                      </span>
                      <button
                        type="button"
                        onClick={() => startWorkout(w.id)}
                        className="min-h-[44px] px-5 rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold hover:bg-white/90 transition-colors"
                      >
                        Start
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
