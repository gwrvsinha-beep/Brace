import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Clock,
  Pause,
  Play,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import {
  buildSessionExercises,
  computeProgressiveOverloadHint,
  computeTotalVolume,
  parseTopRepTarget,
} from '../../services/splitService';
import type {
  DailyWorkoutAdjustment,
  Exercise,
  ExerciseWorkoutLog,
  Session,
  SetLogEntry,
  UserProfile,
  WeekdayId,
  WorkoutLog,
} from '../../types/brace';
import { getWorkoutXpAmount } from '../../utils/xp';
import {
  ExerciseSwapModal,
  formatEquipmentLabel,
  formatMuscleLabel,
  formatUnitLabel,
} from './ExerciseSwapModal';

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getDefaultRepsNumber(repsStr: string): number {
  const match = repsStr.match(/\d+/);
  return match ? Number(match[0]) : 10;
}

interface ActiveSplitSessionViewProps {
  splitId: string;
  splitName: string;
  weekday: WeekdayId;
  session: Session;
  profile: UserProfile;
  exerciseSwaps: Record<string, string>;
  workoutLogs: WorkoutLog[];
  dailyAdjustment?: DailyWorkoutAdjustment | null;
  onSwapExercise: (sessionId: string, exerciseIndex: number, newExerciseId: string) => void;
  onExit: () => void;
  onComplete: (params: {
    splitId: string;
    weekday: WeekdayId;
    session: Session;
    durationSeconds: number;
    exercisesLog: ExerciseWorkoutLog[];
  }) => void;
}

export function ActiveSplitSessionView({
  splitId,
  splitName,
  weekday,
  session,
  profile,
  exerciseSwaps,
  workoutLogs,
  dailyAdjustment,
  onSwapExercise,
  onExit,
  onComplete,
}: ActiveSplitSessionViewProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [restRunning, setRestRunning] = useState(false);
  const [swapTarget, setSwapTarget] = useState<{ idx: number; exercise: Exercise } | null>(null);

  const resolvedExercises = useMemo(
    () =>
      buildSessionExercises({
        session,
        profile,
        exerciseSwaps,
      }),
    [session, profile, exerciseSwaps]
  );

  // Per-exercise set logs keyed by `${idx}_${exercise.id}`
  const [setLogsByKey, setSetLogsByKey] = useState<Record<string, SetLogEntry[]>>({});

  // Initialize missing exercise set entries (preserving user edits on untouched items, seeding last logged weights if present)
  useEffect(() => {
    setSetLogsByKey((prev) => {
      const next = { ...prev };
      let changed = false;

      resolvedExercises.forEach((item, idx) => {
        const key = `${idx}_${item.exercise.id}`;
        if (!next[key]) {
          const prevLog = [...workoutLogs]
            .reverse()
            .map((wl) => wl.exercises.find((e) => e.exerciseId === item.exercise.id))
            .find(Boolean);

          const defaultReps = getDefaultRepsNumber(item.reps);
          next[key] = Array.from({ length: item.sets }, (_, sIdx) => {
            const lastSet = prevLog?.sets[sIdx] ?? prevLog?.sets[0];
            return {
              setIndex: sIdx,
              weight: lastSet?.weight ?? 0,
              reps: lastSet?.reps ?? defaultReps,
              completed: false,
            };
          });
          changed = true;
        }
      });

      return changed ? next : prev;
    });
  }, [resolvedExercises, workoutLogs]);

  // Elapsed timer
  useEffect(() => {
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Rest countdown timer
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

  const unitLabel = formatUnitLabel(profile.units);
  const estimatedMinutes = Math.max(30, resolvedExercises.length * 7);
  const predictedXp = getWorkoutXpAmount(estimatedMinutes * 60);

  const exercisesLogPreview: ExerciseWorkoutLog[] = useMemo(
    () =>
      resolvedExercises.map((item, idx) => {
        const key = `${idx}_${item.exercise.id}`;
        const defaultReps = getDefaultRepsNumber(item.reps);
        const sets =
          setLogsByKey[key] ??
          Array.from({ length: item.sets }, (_, sIdx) => ({
            setIndex: sIdx,
            weight: 0,
            reps: defaultReps,
            completed: false,
          }));
        return {
          exerciseId: item.exercise.id,
          exerciseName: item.exercise.name,
          primaryMuscle: item.exercise.primaryMuscle,
          sets,
        };
      }),
    [resolvedExercises, setLogsByKey]
  );

  const totalSets = exercisesLogPreview.reduce((acc, ex) => acc + ex.sets.length, 0);
  const completedSets = exercisesLogPreview.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0
  );
  const liveVolume = computeTotalVolume(exercisesLogPreview);

  const updateSetEntry = (
    exKey: string,
    setIdx: number,
    patch: Partial<SetLogEntry>,
    triggerRestSec?: number
  ) => {
    setSetLogsByKey((prev) => {
      const current = prev[exKey] ?? [];
      const next = current.map((s) => (s.setIndex === setIdx ? { ...s, ...patch } : s));
      return { ...prev, [exKey]: next };
    });

    if (patch.completed && triggerRestSec) {
      setRestSecondsLeft(triggerRestSec);
      setRestRunning(true);
    }
  };

  const handleFinish = () => {
    const loggedDuration =
      completedSets > 0
        ? Math.max(elapsedSeconds, estimatedMinutes * 60)
        : elapsedSeconds;

    onComplete({
      splitId,
      weekday,
      session,
      durationSeconds: loggedDuration,
      exercisesLog: exercisesLogPreview,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            aria-label="Exit workout"
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#1C1B1A] flex items-center justify-center hover:bg-white/10 transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5 text-white" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-white truncate">
              {session.name}
            </h1>
            <p className="text-xs text-[#8A8886] tabular-nums leading-snug">
              {splitName} · ~{estimatedMinutes} min · +{predictedXp} XP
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

      {/* Daily Readiness Adjustment Banner */}
      {dailyAdjustment && dailyAdjustment.mode !== 'normal' && (
        <div
          className="bg-[#1C1B1A] rounded-[24px] p-5 border border-white/10 space-y-1.5"
          data-testid="session-adjustment-banner"
        >
          <p
            className={`text-xs font-semibold ${
              dailyAdjustment.mode === 'recovery' || dailyAdjustment.mode === 'lighter'
                ? 'text-[#E5A93C]'
                : 'text-[#3F8F77]'
            }`}
          >
            Atlas Readiness · {dailyAdjustment.headline}
          </p>
          <p className="text-sm text-white leading-relaxed">{dailyAdjustment.atlasSummary}</p>
          <p className="text-xs text-[#8A8886] leading-relaxed">{dailyAdjustment.guidance}</p>
        </div>
      )}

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
              if (restSecondsLeft === 0) setRestSecondsLeft(90);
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
                <span>Start 90s</span>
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

      {/* Warm-Up */}
      <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-1">
        <p className="text-xs font-medium text-[#8A8886]">Warm-Up</p>
        <p className="text-sm text-white">
          5 min brisk movement + 2 light ramp-up sets on your first compound lift (
          {session.muscleGroups.slice(0, 3).map(formatMuscleLabel).join(', ')}).
        </p>
      </div>

      {/* Exercise Cards */}
      <div className="space-y-4">
        {resolvedExercises.map((item, idx) => {
          const exKey = `${idx}_${item.exercise.id}`;
          const sets = exercisesLogPreview[idx]?.sets ?? [];
          const overload = computeProgressiveOverloadHint({
            exerciseId: item.exercise.id,
            repsRangeStr: item.reps,
            workoutLogs,
            units: profile.units,
          });
          const topRep = parseTopRepTarget(item.reps);

          return (
            <div key={exKey} className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-[#8A8886]">
                    Exercise {idx + 1} · {formatMuscleLabel(item.exercise.primaryMuscle)} ·{' '}
                    {formatEquipmentLabel(item.exercise.equipment)}
                  </p>
                  <h2 className="text-base font-bold text-white mt-0.5">{item.exercise.name}</h2>
                  <p className="text-xs text-[#8A8886] mt-0.5 tabular-nums">
                    {item.sets} sets · {item.reps} reps (target top {topRep}) · {item.restSeconds}s
                    rest
                  </p>
                  <p className="text-xs text-[#8A8886] mt-1">{item.exercise.formCue}</p>
                </div>

                <button
                  type="button"
                  onClick={() => setSwapTarget({ idx, exercise: item.exercise })}
                  className="min-h-[38px] px-3 rounded-xl bg-[#0B0B0B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10 shrink-0"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Swap exercise</span>
                </button>
              </div>

              {(overload.lastSessionSummary || overload.hint) && (
                <div className="bg-[#0B0B0B] rounded-2xl p-3.5 space-y-1">
                  {overload.lastSessionSummary && (
                    <p className="text-xs text-[#8A8886] tabular-nums">
                      Last session: <span className="text-white">{overload.lastSessionSummary}</span>
                    </p>
                  )}
                  {overload.hint && (
                    <p className="text-xs text-[#3F8F77] inline-flex items-start gap-1.5 font-medium">
                      <TrendingUp className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                      <span>{overload.hint}</span>
                    </p>
                  )}
                </div>
              )}

              {/* Per-set Weight & Reps + Toggle */}
              <div className="space-y-2">
                {sets.map((setRow) => (
                  <div
                    key={setRow.setIndex}
                    className="bg-[#0B0B0B] rounded-2xl p-2.5 sm:p-3 grid grid-cols-[44px_1fr_1fr_70px] sm:grid-cols-[64px_1fr_1fr_96px] items-center gap-1.5 sm:gap-2"
                  >
                    <span className="text-xs font-semibold text-[#8A8886] tabular-nums pl-1">
                      Set {setRow.setIndex + 1}
                    </span>

                    <label className="flex items-center gap-1 min-w-0">
                      <span className="sr-only">
                        Set {setRow.setIndex + 1} weight ({unitLabel})
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={2.5}
                        aria-label={`${item.exercise.name} set ${setRow.setIndex + 1} weight`}
                        value={setRow.weight === 0 ? '' : setRow.weight}
                        placeholder="0"
                        onChange={(e) =>
                          updateSetEntry(exKey, setRow.setIndex, {
                            weight: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full min-w-0 min-h-[38px] px-2 rounded-xl bg-[#1C1B1A] text-white text-xs text-center tabular-nums focus:outline-none focus:ring-1 focus:ring-white/30"
                      />
                      <span className="text-[11px] text-[#8A8886] shrink-0">{unitLabel}</span>
                    </label>

                    <label className="flex items-center gap-1 min-w-0">
                      <span className="sr-only">
                        Set {setRow.setIndex + 1} reps
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={`${item.exercise.name} set ${setRow.setIndex + 1} reps`}
                        value={setRow.reps}
                        onChange={(e) =>
                          updateSetEntry(exKey, setRow.setIndex, {
                            reps: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full min-w-0 min-h-[38px] px-2 rounded-xl bg-[#1C1B1A] text-white text-xs text-center tabular-nums focus:outline-none focus:ring-1 focus:ring-white/30"
                      />
                      <span className="text-[11px] text-[#8A8886] shrink-0">reps</span>
                    </label>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          updateSetEntry(
                            exKey,
                            setRow.setIndex,
                            { completed: !setRow.completed },
                            !setRow.completed ? item.restSeconds : undefined
                          )
                        }
                        aria-pressed={setRow.completed}
                        aria-label={`Mark ${item.exercise.name} set ${setRow.setIndex + 1} ${
                          setRow.completed ? 'incomplete' : 'complete'
                        }`}
                        className={`w-full min-h-[38px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                          setRow.completed
                            ? 'bg-[#3F8F77] text-white'
                            : 'bg-[#1C1B1A] text-[#8A8886] hover:text-white'
                        }`}
                      >
                        {setRow.completed && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{setRow.completed ? 'Done' : 'Log'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Cooldown & Complete CTA */}
      <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-4">
        <div className="flex items-center justify-between text-xs text-[#8A8886] tabular-nums">
          <span>Logged volume so far</span>
          <span className="text-white font-semibold">
            {liveVolume.toLocaleString()} {unitLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={handleFinish}
          className="w-full min-h-[50px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 active:scale-[0.99] transition-all tabular-nums"
        >
          Complete workout ({completedSets}/{totalSets} sets)
        </button>
      </div>

      {swapTarget && (
        <ExerciseSwapModal
          currentExercise={swapTarget.exercise}
          excludeIds={resolvedExercises.map((r) => r.exercise.id)}
          profile={profile}
          onSelect={(newEx) => {
            onSwapExercise(session.id, swapTarget.idx, newEx.id);
            setSwapTarget(null);
          }}
          onClose={() => setSwapTarget(null)}
        />
      )}
    </div>
  );
}
