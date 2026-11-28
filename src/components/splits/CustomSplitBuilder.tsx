import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  Check,
  Plus,
  Trash2,
} from 'lucide-react';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { RECOVERY_TIPS, WEEKDAYS_ORDERED } from '../../data/splits';
import {
  buildSessionExercises,
  filterExercisesForUser,
  getExerciseById,
  validateCustomSplit,
} from '../../services/splitService';
import type {
  CustomSplit,
  Exercise,
  MuscleGroup,
  RepSchemeStyle,
  SessionExerciseSpec,
  SplitDay,
  UserProfile,
  WeekdayId,
} from '../../types/brace';
import {
  ExerciseSwapModal,
  formatEquipmentLabel,
  formatMuscleLabel,
} from './ExerciseSwapModal';

const ALL_MUSCLE_GROUPS: MuscleGroup[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
  'forearms',
];

const DEFAULT_TRAINING_WEEKDAYS: Record<number, WeekdayId[]> = {
  1: ['mon'],
  2: ['mon', 'thu'],
  3: ['mon', 'wed', 'fri'],
  4: ['mon', 'tue', 'thu', 'fri'],
  5: ['mon', 'tue', 'wed', 'thu', 'fri'],
  6: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
  7: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
};

interface CustomSplitBuilderProps {
  profile: UserProfile;
  editingSplit?: CustomSplit | null;
  onCancel: () => void;
  onSaveAndActivate: (customSplit: CustomSplit) => void;
}

function createInitialSchedule(daysCount: number, editingSplit?: CustomSplit | null): SplitDay[] {
  if (editingSplit) {
    return editingSplit.schedule.map((d) => ({
      ...d,
      session: d.session
        ? {
            ...d.session,
            muscleGroups: [...d.session.muscleGroups],
            customExercises: d.session.customExercises
              ? d.session.customExercises.map((e) => ({ ...e }))
              : undefined,
          }
        : null,
    }));
  }

  const chosen = new Set(DEFAULT_TRAINING_WEEKDAYS[Math.min(6, Math.max(1, daysCount))] ?? ['mon', 'wed', 'fri']);
  let trainIdx = 1;
  return WEEKDAYS_ORDERED.map((wd, idx) => {
    if (chosen.has(wd.id)) {
      const n = trainIdx;
      trainIdx += 1;
      return {
        weekday: wd.id,
        isRest: false,
        session: {
          id: `custom_sess_${wd.id}_${Date.now()}_${n}`,
          name: `Day ${n}`,
          style: 'hypertrophy' as RepSchemeStyle,
          muscleGroups: n % 2 === 1 ? ['chest', 'back', 'shoulders'] : ['quads', 'hamstrings', 'core'],
        },
      };
    }
    return {
      weekday: wd.id,
      isRest: true,
      session: null,
      recoveryTip: RECOVERY_TIPS[idx % RECOVERY_TIPS.length],
    };
  });
}

export function CustomSplitBuilder({
  profile,
  editingSplit,
  onCancel,
  onSaveAndActivate,
}: CustomSplitBuilderProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [name, setName] = useState(editingSplit?.name ?? 'My Custom Split');
  const [targetDaysCount, setTargetDaysCount] = useState<number>(
    editingSplit?.daysPerWeek ?? Math.min(6, Math.max(1, profile.daysPerWeek || 4))
  );
  const [schedule, setSchedule] = useState<SplitDay[]>(() =>
    createInitialSchedule(editingSplit?.daysPerWeek ?? (profile.daysPerWeek || 4), editingSplit)
  );
  const [activeDayStep4, setActiveDayStep4] = useState<WeekdayId>(() => {
    const firstTrain = schedule.find((d) => !d.isRest && d.session);
    return firstTrain?.weekday ?? 'mon';
  });
  const [swapTarget, setSwapTarget] = useState<{
    weekday: WeekdayId;
    exIdx: number;
    exercise: Exercise;
  } | null>(null);
  const [showAddPickerFor, setShowAddPickerFor] = useState<WeekdayId | null>(null);

  const safeExercisesPool = useMemo(
    () => filterExercisesForUser(EXERCISE_LIBRARY, profile.equipment, profile.injuriesOrLimits),
    [profile.equipment, profile.injuriesOrLimits]
  );

  const trainingDays = useMemo(
    () => schedule.filter((d) => !d.isRest && d.session),
    [schedule]
  );

  const handleDaysCountChange = (days: number) => {
    setTargetDaysCount(days);
    if (days >= 7) return;
    // Automatically align default weekdays when creating fresh
    if (!editingSplit && step === 1) {
      setSchedule(createInitialSchedule(days, null));
    }
  };

  const toggleWeekdayTraining = (weekday: WeekdayId) => {
    setSchedule((prev) =>
      prev.map((day, idx) => {
        if (day.weekday !== weekday) return day;
        if (day.isRest) {
          const nextNum = prev.filter((d) => !d.isRest).length + 1;
          return {
            weekday,
            isRest: false,
            session: day.session ?? {
              id: `custom_sess_${weekday}_${Date.now()}`,
              name: `Day ${nextNum}`,
              style: 'hypertrophy',
              muscleGroups: ['chest', 'back'],
            },
          };
        }
        return {
          weekday,
          isRest: true,
          session: null,
          recoveryTip: RECOVERY_TIPS[idx % RECOVERY_TIPS.length],
        };
      })
    );
  };

  const updateSessionName = (weekday: WeekdayId, newName: string) => {
    setSchedule((prev) =>
      prev.map((day) =>
        day.weekday === weekday && day.session
          ? { ...day, session: { ...day.session, name: newName } }
          : day
      )
    );
  };

  const updateSessionStyle = (weekday: WeekdayId, style: RepSchemeStyle) => {
    setSchedule((prev) =>
      prev.map((day) =>
        day.weekday === weekday && day.session
          ? { ...day, session: { ...day.session, style, customExercises: undefined } }
          : day
      )
    );
  };

  const toggleMuscleForDay = (weekday: WeekdayId, muscle: MuscleGroup) => {
    setSchedule((prev) =>
      prev.map((day) => {
        if (day.weekday !== weekday || !day.session) return day;
        const exists = day.session.muscleGroups.includes(muscle);
        const nextMuscles = exists
          ? day.session.muscleGroups.filter((m) => m !== muscle)
          : [...day.session.muscleGroups, muscle];
        return {
          ...day,
          session: {
            ...day.session,
            muscleGroups: nextMuscles,
            // Reset suggested customExercises so Step 4 refreshes recommendations cleanly
            customExercises: undefined,
          },
        };
      })
    );
  };

  // Ensure Step 4 has concrete SessionExerciseSpec[] populated for every training day
  const populateSuggestedExercisesIfNeeded = () => {
    setSchedule((prev) =>
      prev.map((day) => {
        if (day.isRest || !day.session) return day;
        if (day.session.customExercises && day.session.customExercises.length > 0) return day;
        const suggested = buildSessionExercises({ session: day.session, profile });
        return {
          ...day,
          session: {
            ...day.session,
            customExercises: suggested.map((s) => ({
              exerciseId: s.exercise.id,
              sets: s.sets,
              reps: s.reps,
              restSeconds: s.restSeconds,
            })),
          },
        };
      })
    );
  };

  const updateDayExerciseList = (
    weekday: WeekdayId,
    updater: (specs: SessionExerciseSpec[]) => SessionExerciseSpec[]
  ) => {
    setSchedule((prev) =>
      prev.map((day) => {
        if (day.weekday !== weekday || !day.session) return day;
        const current = day.session.customExercises ?? [];
        return {
          ...day,
          session: {
            ...day.session,
            customExercises: updater(current),
          },
        };
      })
    );
  };

  const validation = useMemo(
    () =>
      validateCustomSplit({
        name,
        targetDaysCount,
        schedule,
      }),
    [name, targetDaysCount, schedule]
  );

  const handleGoNext = () => {
    if (step === 3) {
      populateSuggestedExercisesIfNeeded();
      const firstTrain = schedule.find((d) => !d.isRest && d.session);
      if (firstTrain) setActiveDayStep4(firstTrain.weekday);
    }
    setStep((s) => Math.min(5, s + 1) as 1 | 2 | 3 | 4 | 5);
  };

  const handleSave = () => {
    if (!validation.isValid) return;
    const nowIso = new Date().toISOString();
    const actualTrainCount = schedule.filter((d) => !d.isRest && d.session).length;
    const customSplit: CustomSplit = {
      id: editingSplit?.id ?? `custom_split_${Date.now()}`,
      name: name.trim(),
      daysPerWeek: actualTrainCount,
      description: `Custom ${actualTrainCount}-day split tailored to your schedule and equipment.`,
      tag: 'Hypertrophy',
      suits: 'Built specifically for your weekly availability and target muscles.',
      schedule,
      isCustom: true,
      createdAt: editingSplit?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    onSaveAndActivate(customSplit);
  };

  const currentStep4Day =
    schedule.find((d) => d.weekday === activeDayStep4 && !d.isRest && d.session) ??
    trainingDays[0];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel custom split builder"
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#1C1B1A] flex items-center justify-center hover:bg-white/10 transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5 text-white" aria-hidden="true" />
          </button>
          <div>
            <p className="text-xs font-medium text-[#8A8886]">
              Step {step} of 5 · {editingSplit ? 'Edit Custom Split' : 'Create Your Own Split'}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {step === 1 && 'Name & Training Frequency'}
              {step === 2 && 'Training vs Rest Weekdays'}
              {step === 3 && 'Session Names & Muscle Groups'}
              {step === 4 && 'Customize Exercises'}
              {step === 5 && 'Review & Activate'}
            </h1>
          </div>
        </div>
      </div>

      {/* Step progress bar (green) */}
      <div className="w-full h-1.5 bg-[#1C1B1A] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#3F8F77] rounded-full transition-all duration-300"
          style={{ width: `${(step / 5) * 100}%` }}
        />
      </div>

      {/* STEP 1: Name + Days per week */}
      {step === 1 && (
        <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-6">
          <div className="space-y-2">
            <label htmlFor="custom-split-name" className="text-sm font-medium text-white block">
              Split Name
            </label>
            <input
              id="custom-split-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., 4-Day Power Upper Lower"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#0B0B0B] text-white placeholder-[#8A8886] text-sm border border-white/10 focus:outline-none focus:border-white/30"
            />
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium text-white">How many training days per week?</p>
            <div className="grid grid-cols-7 gap-2">
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => handleDaysCountChange(n)}
                  aria-pressed={targetDaysCount === n}
                  className={`min-h-[46px] rounded-2xl text-sm font-semibold transition-colors tabular-nums ${
                    targetDaysCount === n
                      ? 'bg-white text-[#0B0B0B]'
                      : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            {targetDaysCount === 7 && (
              <p className="text-xs text-red-400">
                Include at least 1 rest day per week for recovery (max 6 training days).
              </p>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: Weekday training vs rest selector */}
      {step === 2 && (
        <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#8A8886]">
              Tap each weekday to mark it as Training or Rest.
            </p>
            <span className="text-xs font-medium text-white tabular-nums">
              {trainingDays.length} training · {7 - trainingDays.length} rest
            </span>
          </div>

          <div className="space-y-2.5">
            {schedule.map((day) => {
              const meta = WEEKDAYS_ORDERED.find((w) => w.id === day.weekday);
              const isTraining = !day.isRest;
              return (
                <button
                  key={day.weekday}
                  type="button"
                  onClick={() => toggleWeekdayTraining(day.weekday)}
                  aria-pressed={isTraining}
                  className={`w-full min-h-[54px] px-4 rounded-2xl flex items-center justify-between transition-colors ${
                    isTraining
                      ? 'bg-white text-[#0B0B0B]'
                      : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                  }`}
                >
                  <span className="text-sm font-semibold">{meta?.label}</span>
                  <span className="text-xs font-semibold">
                    {isTraining ? 'Training day' : 'Rest day'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 3: Session names & muscle groups */}
      {step === 3 && (
        <div className="space-y-4">
          {trainingDays.length === 0 ? (
            <div className="bg-[#1C1B1A] rounded-[24px] p-6 text-center space-y-2">
              <p className="text-sm font-medium text-white">No training days selected</p>
              <p className="text-xs text-[#8A8886]">Go back to Step 2 and mark at least 1 training day.</p>
            </div>
          ) : (
            trainingDays.map((day) => {
              const meta = WEEKDAYS_ORDERED.find((w) => w.id === day.weekday);
              const sess = day.session!;
              return (
                <div key={day.weekday} className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1 space-y-1.5">
                      <label
                        htmlFor={`sess-name-${day.weekday}`}
                        className="text-xs font-medium text-[#8A8886] block"
                      >
                        {meta?.label} Session Name
                      </label>
                      <input
                        id={`sess-name-${day.weekday}`}
                        type="text"
                        value={sess.name}
                        onChange={(e) => updateSessionName(day.weekday, e.target.value)}
                        placeholder="e.g., Upper Strength"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0B0B] text-white text-sm border border-white/10 focus:outline-none focus:border-white/30"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-[#8A8886] block">Rep Style</span>
                      <div className="flex gap-1.5">
                        {(['hypertrophy', 'power', 'full_body'] as RepSchemeStyle[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => updateSessionStyle(day.weekday, st)}
                            className={`min-h-[40px] px-3 rounded-xl text-xs font-medium capitalize transition-colors ${
                              sess.style === st
                                ? 'bg-white text-[#0B0B0B]'
                                : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                            }`}
                          >
                            {st.replace('_', ' ')}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#8A8886]">Target Muscle Groups</p>
                    <div className="flex flex-wrap gap-2">
                      {ALL_MUSCLE_GROUPS.map((m) => {
                        const selected = sess.muscleGroups.includes(m);
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => toggleMuscleForDay(day.weekday, m)}
                            aria-pressed={selected}
                            className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors ${
                              selected
                                ? 'bg-white text-[#0B0B0B]'
                                : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                            }`}
                          >
                            {formatMuscleLabel(m)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* STEP 4: Exercises add/remove/reorder/swap & custom sets/reps/rest */}
      {step === 4 && currentStep4Day?.session && (
        <div className="space-y-4">
          {/* Day switcher */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {trainingDays.map((td) => {
              const meta = WEEKDAYS_ORDERED.find((w) => w.id === td.weekday);
              const active = td.weekday === currentStep4Day.weekday;
              return (
                <button
                  key={td.weekday}
                  type="button"
                  onClick={() => setActiveDayStep4(td.weekday)}
                  className={`min-h-[42px] px-4 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'bg-white text-[#0B0B0B]' : 'bg-[#1C1B1A] text-[#8A8886] hover:text-white'
                  }`}
                >
                  {meta?.short} · {td.session?.name}
                </button>
              );
            })}
          </div>

          <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  {currentStep4Day.session.name} Exercises
                </h2>
                <p className="text-xs text-[#8A8886] mt-0.5">
                  Auto-suggested for your muscles &amp; equipment. Customize sets, reps, rest, or order.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setShowAddPickerFor((cur) =>
                    cur === currentStep4Day.weekday ? null : currentStep4Day.weekday
                  )
                }
                className="min-h-[40px] px-3.5 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/90 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Exercise</span>
              </button>
            </div>

            {showAddPickerFor === currentStep4Day.weekday && (
              <div className="bg-[#0B0B0B] rounded-2xl p-4 space-y-2 border border-white/10 max-h-56 overflow-y-auto">
                <p className="text-xs font-medium text-[#8A8886]">
                  Tap an exercise to add ({safeExercisesPool.length} available)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {safeExercisesPool
                    .filter(
                      (ex) =>
                        !currentStep4Day.session!.customExercises?.some(
                          (ce) => ce.exerciseId === ex.id
                        )
                    )
                    .slice(0, 24)
                    .map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => {
                          updateDayExerciseList(currentStep4Day.weekday, (list) => [
                            ...list,
                            { exerciseId: ex.id, sets: 3, reps: '8–12', restSeconds: 75 },
                          ]);
                          setShowAddPickerFor(null);
                        }}
                        className="p-2.5 rounded-xl bg-[#1C1B1A] text-left hover:bg-white/10 transition-colors"
                      >
                        <p className="text-xs font-semibold text-white truncate">{ex.name}</p>
                        <p className="text-[11px] text-[#8A8886]">
                          {formatMuscleLabel(ex.primaryMuscle)} · {formatEquipmentLabel(ex.equipment)}
                        </p>
                      </button>
                    ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {(currentStep4Day.session.customExercises ?? []).map((spec, idx, arr) => {
                const ex = getExerciseById(spec.exerciseId);
                if (!ex) return null;
                return (
                  <div
                    key={`${spec.exerciseId}_${idx}`}
                    className="bg-[#0B0B0B] rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">
                          {idx + 1}. {ex.name}
                        </p>
                        <p className="text-xs text-[#8A8886]">
                          {formatMuscleLabel(ex.primaryMuscle)} ·{' '}
                          {formatEquipmentLabel(ex.equipment)} · {ex.movementType}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setSwapTarget({
                              weekday: currentStep4Day.weekday,
                              exIdx: idx,
                              exercise: ex,
                            })
                          }
                          aria-label={`Swap ${ex.name}`}
                          className="min-h-[36px] px-2.5 rounded-xl bg-[#1C1B1A] text-white text-xs inline-flex items-center gap-1 hover:bg-white/10"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Swap</span>
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            updateDayExerciseList(currentStep4Day.weekday, (list) => {
                              const next = [...list];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return next;
                            })
                          }
                          aria-label={`Move ${ex.name} up`}
                          className="min-h-[36px] min-w-[36px] rounded-xl bg-[#1C1B1A] text-[#8A8886] hover:text-white disabled:opacity-30 flex items-center justify-center"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === arr.length - 1}
                          onClick={() =>
                            updateDayExerciseList(currentStep4Day.weekday, (list) => {
                              const next = [...list];
                              [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                              return next;
                            })
                          }
                          aria-label={`Move ${ex.name} down`}
                          className="min-h-[36px] min-w-[36px] rounded-xl bg-[#1C1B1A] text-[#8A8886] hover:text-white disabled:opacity-30 flex items-center justify-center"
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDayExerciseList(currentStep4Day.weekday, (list) =>
                              list.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label={`Remove ${ex.name}`}
                          className="min-h-[36px] min-w-[36px] rounded-xl bg-[#1C1B1A] text-[#8A8886] hover:text-red-400 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[11px] text-[#8A8886] space-y-1">
                        <span>Sets</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={spec.sets}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(10, Number(e.target.value) || 1));
                            updateDayExerciseList(currentStep4Day.weekday, (list) =>
                              list.map((item, i) => (i === idx ? { ...item, sets: val } : item))
                            );
                          }}
                          className="w-full min-h-[38px] px-2.5 rounded-xl bg-[#1C1B1A] text-white text-xs tabular-nums"
                        />
                      </label>
                      <label className="text-[11px] text-[#8A8886] space-y-1">
                        <span>Reps</span>
                        <input
                          type="text"
                          value={spec.reps}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDayExerciseList(currentStep4Day.weekday, (list) =>
                              list.map((item, i) => (i === idx ? { ...item, reps: val } : item))
                            );
                          }}
                          className="w-full min-h-[38px] px-2.5 rounded-xl bg-[#1C1B1A] text-white text-xs tabular-nums"
                        />
                      </label>
                      <label className="text-[11px] text-[#8A8886] space-y-1">
                        <span>Rest (sec)</span>
                        <input
                          type="number"
                          min={15}
                          max={300}
                          step={15}
                          value={spec.restSeconds}
                          onChange={(e) => {
                            const val = Math.max(15, Math.min(300, Number(e.target.value) || 60));
                            updateDayExerciseList(currentStep4Day.weekday, (list) =>
                              list.map((item, i) =>
                                i === idx ? { ...item, restSeconds: val } : item
                              )
                            );
                          }}
                          className="w-full min-h-[38px] px-2.5 rounded-xl bg-[#1C1B1A] text-white text-xs tabular-nums"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 5: Review + Warnings + Errors + Save & Activate */}
      {step === 5 && (
        <div className="space-y-4">
          <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <div>
              <p className="text-xs font-medium text-[#8A8886]">
                {trainingDays.length} training days · {7 - trainingDays.length} rest days
              </p>
              <h2 className="text-xl font-bold text-white mt-0.5">{name || 'Untitled Split'}</h2>
            </div>

            <div className="space-y-2">
              {schedule.map((day) => {
                const meta = WEEKDAYS_ORDERED.find((w) => w.id === day.weekday);
                return (
                  <div
                    key={day.weekday}
                    className="bg-[#0B0B0B] rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-semibold text-[#8A8886] w-9">
                        {meta?.short}
                      </span>
                      <span className="text-sm font-medium text-white truncate">
                        {day.isRest ? 'Rest day' : day.session?.name}
                      </span>
                    </div>
                    <span className="text-xs text-[#8A8886] shrink-0">
                      {day.isRest
                        ? 'Recovery'
                        : `${day.session?.customExercises?.length ?? 0} exercises`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {validation.errors.length > 0 && (
            <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-2 border border-red-400/30">
              <p className="text-xs font-semibold text-red-400">Fix before saving</p>
              <ul className="space-y-1 text-xs text-red-300">
                {validation.errors.map((err) => (
                  <li key={err}>• {err}</li>
                ))}
              </ul>
            </div>
          )}

          {validation.warnings.length > 0 && (
            <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-2 border border-white/10">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <AlertTriangle className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
                <span>Recovery Notes (Optional)</span>
              </div>
              <ul className="space-y-1 text-xs text-[#8A8886]">
                {validation.warnings.map((w) => (
                  <li key={w}>• {w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Wizard Footer Controls */}
      <div className="flex items-center gap-3">
        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4 | 5)}
            className="min-h-[48px] px-6 rounded-2xl bg-[#1C1B1A] text-white text-sm font-semibold hover:bg-white/10 transition-colors"
          >
            Back
          </button>
        )}

        {step < 5 ? (
          <button
            type="button"
            disabled={step === 1 && targetDaysCount >= 7}
            onClick={handleGoNext}
            className="flex-1 min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold hover:bg-white/90 disabled:opacity-40 transition-colors"
          >
            Continue
          </button>
        ) : (
          <button
            type="button"
            disabled={!validation.isValid}
            onClick={handleSave}
            className="flex-1 min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/90 disabled:opacity-40 transition-colors"
          >
            <Check className="w-4 h-4 text-[#3F8F77]" aria-hidden="true" />
            <span>Save and activate</span>
          </button>
        )}
      </div>

      {swapTarget && (
        <ExerciseSwapModal
          currentExercise={swapTarget.exercise}
          excludeIds={(
            schedule.find((d) => d.weekday === swapTarget.weekday)?.session?.customExercises ?? []
          ).map((c) => c.exerciseId)}
          profile={profile}
          onSelect={(newEx) => {
            updateDayExerciseList(swapTarget.weekday, (list) =>
              list.map((item, i) =>
                i === swapTarget.exIdx ? { ...item, exerciseId: newEx.id } : item
              )
            );
            setSwapTarget(null);
          }}
          onClose={() => setSwapTarget(null)}
        />
      )}
    </div>
  );
}
