import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  Copy,
  GripVertical,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { RECOVERY_TIPS, WEEKDAYS_ORDERED } from '../../data/splits';
import { getAllowedEquipment, getExerciseById } from '../../services/splitService';
import type {
  CustomSplit,
  Exercise,
  ExerciseEquipment,
  MuscleGroup,
  SessionExerciseSpec,
  UserProfile,
  WeekdayId,
} from '../../types/brace';
import {
  clearSplitEditorDraft,
  loadSplitEditorDraft,
  saveSplitEditorDraft,
  validateEditableSplit,
} from '../../utils/splitMetadata';
import {
  ExerciseSwapModal,
  formatEquipmentLabel,
  formatMuscleLabel,
} from './ExerciseSwapModal';

interface SplitEditorScreenProps {
  initialSplit: CustomSplit;
  profile: UserProfile;
  isBuiltinOriginalAvailable: boolean;
  isFromAtlasDraft?: boolean;
  onSave: (split: CustomSplit, asNewCopy?: boolean) => void;
  onResetToOriginal: (splitId: string) => void;
  onClose: () => void;
}

const MUSCLE_FILTERS: Array<MuscleGroup | 'all'> = [
  'all',
  'chest',
  'back',
  'shoulders',
  'quads',
  'hamstrings',
  'glutes',
  'biceps',
  'triceps',
  'calves',
  'core',
];

const EQUIPMENT_FILTERS: Array<'my_equipment' | 'all' | ExerciseEquipment> = [
  'my_equipment',
  'all',
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'bands',
];

function stepRepString(reps: string, delta: number): string {
  const numMatch = reps.match(/\d+/g);
  if (!numMatch || numMatch.length === 0) return delta > 0 ? '10' : '8';
  if (numMatch.length === 1) {
    const val = Math.max(1, Math.min(50, Number(numMatch[0]) + delta));
    return String(val);
  }
  const low = Math.max(1, Math.min(48, Number(numMatch[0]) + delta));
  const high = Math.max(low, Math.min(50, Number(numMatch[1]) + delta));
  return `${low}–${high}`;
}

export function SplitEditorScreen({
  initialSplit,
  profile,
  isBuiltinOriginalAvailable,
  isFromAtlasDraft = false,
  onSave,
  onResetToOriginal,
  onClose,
}: SplitEditorScreenProps) {
  const draftStorageKey = initialSplit.baseSplitId || initialSplit.id;
  const savedDraftOnLoad = useMemo(
    () => (isFromAtlasDraft ? null : loadSplitEditorDraft(draftStorageKey)),
    [draftStorageKey, isFromAtlasDraft]
  );

  const [draft, setDraft] = useState<CustomSplit>(() => savedDraftOnLoad ?? initialSplit);
  const [draftRestoredBanner, setDraftRestoredBanner] = useState<boolean>(
    Boolean(savedDraftOnLoad)
  );
  const [selectedWeekday, setSelectedWeekday] = useState<WeekdayId>(() => {
    const firstTrain = (savedDraftOnLoad ?? initialSplit).schedule.find(
      (d) => !d.isRest && d.session
    );
    return firstTrain?.weekday ?? 'mon';
  });

  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [swapTarget, setSwapTarget] = useState<{
    exIdx: number;
    exercise: Exercise;
  } | null>(null);
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerMuscle, setPickerMuscle] = useState<MuscleGroup | 'all'>('all');
  const [pickerEquipment, setPickerEquipment] = useState<
    'my_equipment' | 'all' | ExerciseEquipment
  >('my_equipment');

  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteSession, setConfirmDeleteSession] = useState<WeekdayId | null>(null);

  const isDirty = useMemo(() => {
    return (
      isFromAtlasDraft ||
      JSON.stringify(draft.schedule) !== JSON.stringify(initialSplit.schedule) ||
      draft.name !== initialSplit.name
    );
  }, [draft, initialSplit, isFromAtlasDraft]);

  // Auto-save draft to localStorage whenever edited
  useEffect(() => {
    if (isDirty) {
      saveSplitEditorDraft(draftStorageKey, draft);
    }
  }, [draft, draftStorageKey, isDirty]);

  const trainingDays = useMemo(
    () => draft.schedule.filter((d) => !d.isRest && d.session),
    [draft.schedule]
  );

  const activeDay = useMemo(
    () =>
      draft.schedule.find((d) => d.weekday === selectedWeekday && !d.isRest && d.session) ??
      trainingDays[0] ??
      null,
    [draft.schedule, selectedWeekday, trainingDays]
  );

  const validation = useMemo(() => validateEditableSplit(draft), [draft]);

  const allowedUserEq = useMemo(
    () => new Set(getAllowedEquipment(profile.equipment)),
    [profile.equipment]
  );

  const pickerResults = useMemo(() => {
    const existingIds = new Set(
      (activeDay?.session?.customExercises ?? []).map((ce) => ce.exerciseId)
    );
    const q = pickerSearch.trim().toLowerCase();
    return EXERCISE_LIBRARY.filter((ex) => {
      if (existingIds.has(ex.id)) return false;
      if (pickerMuscle !== 'all' && ex.primaryMuscle !== pickerMuscle) return false;
      if (pickerEquipment === 'my_equipment') {
        if (!allowedUserEq.has(ex.equipment)) return false;
      } else if (pickerEquipment !== 'all') {
        if (ex.equipment !== pickerEquipment) return false;
      }
      if (q) {
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.primaryMuscle.toLowerCase().includes(q) ||
          ex.equipment.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeDay, pickerSearch, pickerMuscle, pickerEquipment, allowedUserEq]);

  const updateActiveSession = (
    updater: (sess: NonNullable<(typeof draft.schedule)[number]['session']>) => NonNullable<(typeof draft.schedule)[number]['session']>
  ) => {
    if (!activeDay?.session) return;
    setDraft((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      schedule: prev.schedule.map((d) =>
        d.weekday === activeDay.weekday && d.session
          ? { ...d, session: updater(d.session) }
          : d
      ),
    }));
  };

  const updateExercises = (
    updater: (specs: SessionExerciseSpec[]) => SessionExerciseSpec[]
  ) => {
    updateActiveSession((sess) => ({
      ...sess,
      customExercises: updater(sess.customExercises ?? []),
    }));
  };

  const handleAddSession = () => {
    const firstRest = draft.schedule.find((d) => d.isRest);
    if (!firstRest || trainingDays.length >= 6) return;
    const nextNum = trainingDays.length + 1;
    const defaultExId =
      EXERCISE_LIBRARY.find((e) => allowedUserEq.has(e.equipment))?.id ?? EXERCISE_LIBRARY[0].id;

    setDraft((prev) => ({
      ...prev,
      daysPerWeek: trainingDays.length + 1,
      updatedAt: new Date().toISOString(),
      schedule: prev.schedule.map((d) =>
        d.weekday === firstRest.weekday
          ? {
              weekday: d.weekday,
              isRest: false,
              session: {
                id: `custom_sess_${d.weekday}_${Date.now()}`,
                name: `Day ${nextNum}`,
                style: 'hypertrophy',
                muscleGroups: ['chest', 'back', 'shoulders'],
                customExercises: [
                  { exerciseId: defaultExId, sets: 3, reps: '8–12', restSeconds: 75 },
                ],
              },
            }
          : d
      ),
    }));
    setSelectedWeekday(firstRest.weekday);
  };

  const handleDuplicateSession = () => {
    if (!activeDay?.session || trainingDays.length >= 6) return;
    const firstRest = draft.schedule.find((d) => d.isRest);
    if (!firstRest) return;
    const sourceSess = activeDay.session;
    setDraft((prev) => ({
      ...prev,
      daysPerWeek: trainingDays.length + 1,
      updatedAt: new Date().toISOString(),
      schedule: prev.schedule.map((d) =>
        d.weekday === firstRest.weekday
          ? {
              weekday: d.weekday,
              isRest: false,
              session: {
                ...sourceSess,
                id: `${sourceSess.id}_dup_${Date.now()}`,
                name: `${sourceSess.name} (Copy)`,
                muscleGroups: [...sourceSess.muscleGroups],
                customExercises: (sourceSess.customExercises ?? []).map((e) => ({ ...e })),
              },
            }
          : d
      ),
    }));
    setSelectedWeekday(firstRest.weekday);
  };

  const handleDeleteSession = (weekday: WeekdayId) => {
    const idx = WEEKDAYS_ORDERED.findIndex((w) => w.id === weekday);
    const remaining = draft.schedule.filter(
      (d) => d.weekday !== weekday && !d.isRest && d.session
    );
    setDraft((prev) => ({
      ...prev,
      daysPerWeek: remaining.length,
      updatedAt: new Date().toISOString(),
      schedule: prev.schedule.map((d) =>
        d.weekday === weekday
          ? {
              weekday,
              isRest: true,
              session: null,
              recoveryTip: RECOVERY_TIPS[Math.max(0, idx) % RECOVERY_TIPS.length],
            }
          : d
      ),
    }));
    if (remaining[0]) setSelectedWeekday(remaining[0].weekday);
    setConfirmDeleteSession(null);
  };

  const handleToggleScheduleWeekday = (weekday: WeekdayId) => {
    const targetDay = draft.schedule.find((d) => d.weekday === weekday);
    if (!targetDay) return;
    if (targetDay.isRest) {
      if (trainingDays.length >= 6) return;
      const defaultExId =
        EXERCISE_LIBRARY.find((e) => allowedUserEq.has(e.equipment))?.id ?? EXERCISE_LIBRARY[0].id;
      setDraft((prev) => ({
        ...prev,
        daysPerWeek: trainingDays.length + 1,
        updatedAt: new Date().toISOString(),
        schedule: prev.schedule.map((d) =>
          d.weekday === weekday
            ? {
                weekday,
                isRest: false,
                session: {
                  id: `custom_sess_${weekday}_${Date.now()}`,
                  name: `Day ${trainingDays.length + 1}`,
                  style: 'hypertrophy',
                  muscleGroups: ['chest', 'back'],
                  customExercises: [
                    { exerciseId: defaultExId, sets: 3, reps: '8–12', restSeconds: 75 },
                  ],
                },
              }
            : d
        ),
      }));
      setSelectedWeekday(weekday);
    } else {
      if (trainingDays.length <= 1) return;
      setConfirmDeleteSession(weekday);
    }
  };

  const handleSave = (asNewCopy = false) => {
    if (!validation.isValid) return;
    clearSplitEditorDraft(draftStorageKey);
    const nowIso = new Date().toISOString();
    const actualDays = draft.schedule.filter((d) => !d.isRest && d.session).length;
    if (asNewCopy) {
      const newCopy: CustomSplit = {
        ...draft,
        id: `custom_split_${Date.now()}`,
        baseSplitId: undefined,
        name:
          draft.name === initialSplit.name ? `${draft.name} (Copy)` : draft.name.trim(),
        daysPerWeek: actualDays,
        isCustom: true,
        source: 'manual',
        createdAt: nowIso,
        updatedAt: nowIso,
        schedule: draft.schedule.map((d) =>
          d.isRest || !d.session
            ? d
            : {
                ...d,
                session: {
                  ...d.session,
                  id: `${d.session.id}_copy_${Date.now()}`,
                },
              }
        ),
      };
      onSave(newCopy, true);
      return;
    }

    onSave(
      {
        ...draft,
        name: draft.name.trim(),
        daysPerWeek: actualDays,
        isCustom: true,
        updatedAt: nowIso,
      },
      false
    );
  };

  const handleRequestClose = () => {
    if (isDirty) {
      setConfirmDiscard(true);
    } else {
      clearSplitEditorDraft(draftStorageKey);
      onClose();
    }
  };

  const reorderExercise = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0) return;
    updateExercises((list) => {
      if (toIdx >= list.length) return list;
      const next = [...list];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  return (
    <div className="space-y-5 pb-12" data-testid="split-editor-screen">
      {/* Sticky Top Header */}
      <div className="sticky top-0 z-30 bg-[#0B0B0B]/95 backdrop-blur-md py-3 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Close editor"
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#1C1B1A] border border-white/10 flex items-center justify-center text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-white truncate">
            Edit {draft.name || 'Split'}
          </h1>
        </div>

        <button
          type="button"
          data-testid="split-editor-save"
          disabled={!validation.isValid}
          onClick={() => handleSave(false)}
          className="min-h-[42px] px-5 rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
        >
          Save
        </button>
      </div>

      {/* Draft restored banner */}
      {draftRestoredBanner && (
        <div className="bg-[#1C1B1A] border border-[#3F8F77]/40 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-xs text-white">Unsaved draft restored.</p>
          <button
            type="button"
            onClick={() => {
              clearSplitEditorDraft(draftStorageKey);
              setDraft(initialSplit);
              setDraftRestoredBanner(false);
            }}
            className="text-xs font-semibold text-[#3F8F77] hover:underline shrink-0"
          >
            Discard draft
          </button>
        </div>
      )}

      {/* Split Name */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-2">
        <label htmlFor="edit-split-name" className="text-xs font-medium text-[#8A8886] block">
          Split name
        </label>
        <input
          id="edit-split-name"
          type="text"
          value={draft.name}
          onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0B0B] text-white text-sm font-semibold border border-white/10 focus:outline-none focus:border-white/30"
        />
      </section>

      {/* Scrollable Session Switcher Chips + Add/Duplicate/Delete */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8A8886]">
            Sessions ({trainingDays.length})
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={trainingDays.length >= 6}
              onClick={handleAddSession}
              className="min-h-[34px] px-3 rounded-xl bg-[#1C1B1A] text-white text-xs font-medium inline-flex items-center gap-1 hover:bg-white/10 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add session</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {trainingDays.map((td) => {
            const wdMeta = WEEKDAYS_ORDERED.find((w) => w.id === td.weekday);
            const active = activeDay?.weekday === td.weekday;
            return (
              <button
                key={td.weekday}
                type="button"
                onClick={() => setSelectedWeekday(td.weekday)}
                className={`min-h-[42px] px-4 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-white text-[#0B0B0B]' : 'bg-[#1C1B1A] text-[#8A8886] hover:text-white'
                }`}
              >
                {wdMeta?.short} · {td.session?.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Session Card */}
      {activeDay?.session && (
        <section className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-5">
          {/* Session Name + Duplicate/Delete */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor="editor-session-name"
                className="text-xs font-medium text-[#8A8886] block"
              >
                Session name ({WEEKDAYS_ORDERED.find((w) => w.id === activeDay.weekday)?.label})
              </label>
              <input
                id="editor-session-name"
                type="text"
                value={activeDay.session.name}
                onChange={(e) =>
                  updateActiveSession((sess) => ({ ...sess, name: e.target.value }))
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0B0B] text-white text-sm font-semibold border border-white/10 focus:outline-none focus:border-white/30"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={trainingDays.length >= 6}
                onClick={handleDuplicateSession}
                className="min-h-[40px] px-3 rounded-xl bg-[#0B0B0B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10 disabled:opacity-40"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Duplicate</span>
              </button>
              <button
                type="button"
                disabled={trainingDays.length <= 1}
                onClick={() => setConfirmDeleteSession(activeDay.weekday)}
                aria-label={`Delete ${activeDay.session.name}`}
                className="min-h-[40px] px-3 rounded-xl bg-[#0B0B0B] text-[#8A8886] hover:text-red-400 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            </div>
          </div>

          {/* Exercise List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">
                Exercises ({activeDay.session.customExercises?.length ?? 0})
              </h3>
              <button
                type="button"
                data-testid="split-editor-add-exercise"
                onClick={() => setShowAddPicker(true)}
                className="min-h-[40px] px-3.5 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/90"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add exercise</span>
              </button>
            </div>

            {(activeDay.session.customExercises ?? []).length === 0 ? (
              <div className="bg-[#0B0B0B] rounded-2xl p-5 text-center space-y-2 border border-red-400/30">
                <p className="text-sm font-semibold text-white">No exercises in this session</p>
                <p className="text-xs text-[#8A8886]">
                  Add at least 1 exercise before saving this split.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(activeDay.session.customExercises ?? []).map((spec, idx, arr) => {
                  const ex = getExerciseById(spec.exerciseId);
                  if (!ex) return null;
                  return (
                    <div
                      key={`${spec.exerciseId}_${idx}`}
                      draggable
                      onDragStart={() => setDraggedIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (draggedIdx !== null) {
                          reorderExercise(draggedIdx, idx);
                        }
                        setDraggedIdx(null);
                      }}
                      className="bg-[#0B0B0B] rounded-2xl p-4 space-y-3 border border-white/5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className="mt-0.5 text-[#8A8886] cursor-grab shrink-0"
                            title="Drag to reorder"
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white">
                              {idx + 1}. {ex.name}
                            </p>
                            <p className="text-xs text-[#8A8886]">
                              {formatMuscleLabel(ex.primaryMuscle)} ·{' '}
                              {formatEquipmentLabel(ex.equipment)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSwapTarget({ exIdx: idx, exercise: ex })}
                            aria-label={`Swap ${ex.name}`}
                            className="min-h-[36px] px-2.5 rounded-xl bg-[#1C1B1A] text-white text-xs inline-flex items-center gap-1 hover:bg-white/10"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Swap</span>
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => reorderExercise(idx, idx - 1)}
                            aria-label={`Move ${ex.name} up`}
                            className="min-h-[36px] min-w-[36px] rounded-xl bg-[#1C1B1A] text-[#8A8886] hover:text-white disabled:opacity-30 flex items-center justify-center"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === arr.length - 1}
                            onClick={() => reorderExercise(idx, idx + 1)}
                            aria-label={`Move ${ex.name} down`}
                            className="min-h-[36px] min-w-[36px] rounded-xl bg-[#1C1B1A] text-[#8A8886] hover:text-white disabled:opacity-30 flex items-center justify-center"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateExercises((list) => list.filter((_, i) => i !== idx))
                            }
                            aria-label={`Delete ${ex.name}`}
                            className="min-h-[36px] min-w-[36px] rounded-xl bg-[#1C1B1A] text-[#8A8886] hover:text-red-400 flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Steppers: Sets (1-8), Reps (1-50), Rest (15-300s) */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {/* Sets Stepper */}
                        <div className="bg-[#1C1B1A] rounded-xl p-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#8A8886] pl-1">Sets</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Decrease sets for ${ex.name}`}
                              disabled={spec.sets <= 1}
                              onClick={() =>
                                updateExercises((list) =>
                                  list.map((it, i) =>
                                    i === idx ? { ...it, sets: Math.max(1, it.sets - 1) } : it
                                  )
                                )
                              }
                              className="w-7 h-7 rounded-lg bg-[#0B0B0B] text-white flex items-center justify-center disabled:opacity-35"
                            >
                              <Minus className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <span className="w-7 text-center text-xs font-semibold text-white tabular-nums">
                              {spec.sets}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase sets for ${ex.name}`}
                              disabled={spec.sets >= 8}
                              onClick={() =>
                                updateExercises((list) =>
                                  list.map((it, i) =>
                                    i === idx ? { ...it, sets: Math.min(8, it.sets + 1) } : it
                                  )
                                )
                              }
                              className="w-7 h-7 rounded-lg bg-[#0B0B0B] text-white flex items-center justify-center disabled:opacity-35"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Reps Stepper + Range */}
                        <div className="bg-[#1C1B1A] rounded-xl p-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#8A8886] pl-1">Reps</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Decrease reps for ${ex.name}`}
                              onClick={() =>
                                updateExercises((list) =>
                                  list.map((it, i) =>
                                    i === idx ? { ...it, reps: stepRepString(it.reps, -1) } : it
                                  )
                                )
                              }
                              className="w-7 h-7 rounded-lg bg-[#0B0B0B] text-white flex items-center justify-center"
                            >
                              <Minus className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <input
                              type="text"
                              aria-label={`Reps for ${ex.name}`}
                              value={spec.reps}
                              onChange={(e) => {
                                const raw = e.target.value;
                                updateExercises((list) =>
                                  list.map((it, i) => (i === idx ? { ...it, reps: raw } : it))
                                );
                              }}
                              onBlur={() => {
                                const numeric = Number(spec.reps);
                                if (Number.isFinite(numeric) && spec.reps.trim() === String(numeric)) {
                                  const clamped = Math.max(1, Math.min(50, Math.round(numeric)));
                                  updateExercises((list) =>
                                    list.map((it, i) =>
                                      i === idx ? { ...it, reps: String(clamped) } : it
                                    )
                                  );
                                }
                              }}
                              className="w-12 h-7 text-center rounded-lg bg-[#0B0B0B] text-xs font-semibold text-white tabular-nums border border-white/5"
                            />
                            <button
                              type="button"
                              aria-label={`Increase reps for ${ex.name}`}
                              onClick={() =>
                                updateExercises((list) =>
                                  list.map((it, i) =>
                                    i === idx ? { ...it, reps: stepRepString(it.reps, 1) } : it
                                  )
                                )
                              }
                              className="w-7 h-7 rounded-lg bg-[#0B0B0B] text-white flex items-center justify-center"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Rest Stepper */}
                        <div className="bg-[#1C1B1A] rounded-xl p-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#8A8886] pl-1">Rest</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Decrease rest for ${ex.name}`}
                              disabled={spec.restSeconds <= 15}
                              onClick={() =>
                                updateExercises((list) =>
                                  list.map((it, i) =>
                                    i === idx
                                      ? { ...it, restSeconds: Math.max(15, it.restSeconds - 15) }
                                      : it
                                  )
                                )
                              }
                              className="w-7 h-7 rounded-lg bg-[#0B0B0B] text-white flex items-center justify-center disabled:opacity-35"
                            >
                              <Minus className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <span className="w-10 text-center text-xs font-semibold text-white tabular-nums">
                              {spec.restSeconds}s
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase rest for ${ex.name}`}
                              disabled={spec.restSeconds >= 300}
                              onClick={() =>
                                updateExercises((list) =>
                                  list.map((it, i) =>
                                    i === idx
                                      ? { ...it, restSeconds: Math.min(300, it.restSeconds + 15) }
                                      : it
                                  )
                                )
                              }
                              className="w-7 h-7 rounded-lg bg-[#0B0B0B] text-white flex items-center justify-center disabled:opacity-35"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Schedule Weekday Selector */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Schedule</h2>
          <span className="text-xs text-[#8A8886] tabular-nums">
            {trainingDays.length} training · {7 - trainingDays.length} rest
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {draft.schedule.map((day) => {
            const wdMeta = WEEKDAYS_ORDERED.find((w) => w.id === day.weekday);
            const active = !day.isRest && day.session;
            return (
              <button
                key={day.weekday}
                type="button"
                onClick={() => handleToggleScheduleWeekday(day.weekday)}
                aria-pressed={Boolean(active)}
                className={`min-h-[58px] p-1.5 rounded-2xl flex flex-col items-center justify-center gap-1 text-center transition-colors ${
                  active
                    ? 'bg-white text-[#0B0B0B]'
                    : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                }`}
              >
                <span className="text-[11px] font-semibold">{wdMeta?.short}</span>
                <span className="text-[10px] leading-tight line-clamp-1">
                  {active ? day.session?.name : 'Rest'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Validation Errors & Recovery Warnings */}
      {validation.errors.length > 0 && (
        <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-2 border border-red-400/35">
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
            <span>Schedule notes</span>
          </div>
          <ul className="space-y-1 text-xs text-[#8A8886]">
            {validation.warnings.map((w) => (
              <li key={w}>• {w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Footer Actions: Save as new split + Reset to original */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          disabled={!validation.isValid}
          onClick={() => handleSave(true)}
          className="min-h-[46px] px-4 rounded-2xl bg-[#1C1B1A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/10 disabled:opacity-40 transition-colors"
        >
          <Check className="w-4 h-4 text-[#3F8F77]" aria-hidden="true" />
          <span>Save as new split</span>
        </button>

        {isBuiltinOriginalAvailable && (
          <button
            type="button"
            data-testid="split-editor-reset-original"
            onClick={() => setConfirmReset(true)}
            className="min-h-[46px] px-4 rounded-2xl bg-[#1C1B1A] text-[#8A8886] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:text-white hover:bg-white/10 transition-colors"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Reset to original</span>
          </button>
        )}
      </div>

      {/* Add Exercise Picker Modal */}
      {showAddPicker && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-exercise-picker-title"
        >
          <div className="bg-[#1C1B1A] rounded-[24px] w-full max-w-xl p-5 space-y-4 border border-white/10 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between gap-3">
              <h2 id="add-exercise-picker-title" className="text-lg font-bold text-white">
                Add exercise
              </h2>
              <button
                type="button"
                onClick={() => setShowAddPicker(false)}
                aria-label="Close exercise picker"
                className="min-h-[40px] min-w-[40px] rounded-2xl bg-[#0B0B0B] text-[#8A8886] hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-[#8A8886] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search exercise name or muscle"
                aria-label="Search exercises"
                className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[#0B0B0B] text-white text-sm placeholder-[#8A8886] border border-white/10"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {EQUIPMENT_FILTERS.map((eq) => {
                  const active = pickerEquipment === eq;
                  const label =
                    eq === 'my_equipment'
                      ? 'My equipment'
                      : eq === 'all'
                      ? 'All equipment'
                      : formatEquipmentLabel(eq);
                  return (
                    <button
                      key={eq}
                      type="button"
                      onClick={() => setPickerEquipment(eq)}
                      className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-white text-[#0B0B0B]'
                          : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {MUSCLE_FILTERS.map((m) => {
                  const active = pickerMuscle === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPickerMuscle(m)}
                      className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#3F8F77] text-white'
                          : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                      }`}
                    >
                      {m === 'all' ? 'All muscles' : formatMuscleLabel(m)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {pickerResults.length === 0 ? (
                <p className="text-xs text-[#8A8886] py-6 text-center">
                  No exercises match those filters.
                </p>
              ) : (
                pickerResults.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      updateExercises((list) => [
                        ...list,
                        { exerciseId: ex.id, sets: 3, reps: '8–12', restSeconds: 75 },
                      ]);
                      setShowAddPicker(false);
                    }}
                    className="w-full p-3.5 rounded-2xl bg-[#0B0B0B] hover:bg-white/10 text-left flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{ex.name}</p>
                      <p className="text-xs text-[#8A8886] mt-0.5">
                        {formatMuscleLabel(ex.primaryMuscle)} ·{' '}
                        {formatEquipmentLabel(ex.equipment)}
                      </p>
                    </div>
                    <Plus className="w-4 h-4 text-[#3F8F77] shrink-0" aria-hidden="true" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Exercise Swap Modal */}
      {swapTarget && activeDay?.session && (
        <ExerciseSwapModal
          currentExercise={swapTarget.exercise}
          excludeIds={(activeDay.session.customExercises ?? []).map((c) => c.exerciseId)}
          profile={profile}
          onSelect={(newEx) => {
            updateExercises((list) =>
              list.map((it, i) =>
                i === swapTarget.exIdx ? { ...it, exerciseId: newEx.id } : it
              )
            );
            setSwapTarget(null);
          }}
          onClose={() => setSwapTarget(null)}
        />
      )}

      {/* Confirm Discard Modal */}
      {confirmDiscard && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-changes-title"
        >
          <div className="bg-[#1C1B1A] rounded-[24px] w-full max-w-sm p-6 space-y-4 border border-white/10">
            <h2 id="discard-changes-title" className="text-lg font-bold text-white">
              Discard changes?
            </h2>
            <p className="text-xs text-[#8A8886]">
              You have unsaved edits to this split. Discarding will return to the split view.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="min-h-[40px] px-4 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  clearSplitEditorDraft(draftStorageKey);
                  setConfirmDiscard(false);
                  onClose();
                }}
                className="min-h-[40px] px-4 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold"
              >
                Discard changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Reset to Original Modal */}
      {confirmReset && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-original-title"
        >
          <div className="bg-[#1C1B1A] rounded-[24px] w-full max-w-sm p-6 space-y-4 border border-white/10">
            <h2 id="reset-original-title" className="text-lg font-bold text-white">
              Reset to original?
            </h2>
            <p className="text-xs text-[#8A8886]">
              This restores the original built-in sessions and exercises for {draft.name}.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-4 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onResetToOriginal(draftStorageKey);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Session Modal */}
      {confirmDeleteSession && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-session-title"
        >
          <div className="bg-[#1C1B1A] rounded-[24px] w-full max-w-sm p-6 space-y-4 border border-white/10">
            <h2 id="delete-session-title" className="text-lg font-bold text-white">
              Remove this workout day?
            </h2>
            <p className="text-xs text-[#8A8886]">
              That day will become a rest day in this split.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmDeleteSession(null)}
                className="min-h-[40px] px-4 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteSession(confirmDeleteSession)}
                className="min-h-[40px] px-4 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold"
              >
                Remove day
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
