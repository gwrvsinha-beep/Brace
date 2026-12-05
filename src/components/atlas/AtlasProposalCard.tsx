import { useState } from 'react';
import { AlertTriangle, Check, Pencil, RotateCcw, X } from 'lucide-react';
import type {
  AtlasProposalCard as AtlasProposalCardData,
  AtlasProposalItem,
  ExperienceLevel,
  HabitCategory,
  HabitDifficulty,
  WorkoutCategory,
  WorkoutExercise,
} from '../../types/brace';

interface AtlasProposalCardProps {
  messageId: string;
  proposal: AtlasProposalCardData;
  isUndone?: boolean;
  onToggleItem: (messageId: string, itemId: string) => void;
  onUpdateItemArgs: (
    messageId: string,
    itemId: string,
    nextArgs: Record<string, unknown>,
    nextSummary?: string,
    nextDiffs?: AtlasProposalCardData['items'][number]['diffs']
  ) => void;
  onApply: (messageId: string) => void;
  onCancel: (messageId: string) => void;
  onUndo: (changeLogId: string) => void;
  onEditSplitProposal?: (messageId: string, item: AtlasProposalItem) => void;
}

const HABIT_CATEGORIES: HabitCategory[] = [
  'Health & Fitness',
  'Strength',
  'Cardio',
  'Mobility',
  'Nutrition',
  'Recovery',
];
const HABIT_DIFFICULTIES: HabitDifficulty[] = ['easy', 'medium', 'hard'];
const WORKOUT_CATEGORIES: WorkoutCategory[] = ['Strength', 'Cardio', 'Mobility', 'HIIT', 'Home'];
const EXPERIENCE_LEVELS: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];

export function AtlasProposalCard({
  messageId,
  proposal,
  isUndone = false,
  onToggleItem,
  onUpdateItemArgs,
  onApply,
  onCancel,
  onUndo,
  onEditSplitProposal,
}: AtlasProposalCardProps) {
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  // Habit editor state
  const [habitTitle, setHabitTitle] = useState('');
  const [habitTrigger, setHabitTrigger] = useState('');
  const [habitCategory, setHabitCategory] = useState<HabitCategory>('Health & Fitness');
  const [habitDifficulty, setHabitDifficulty] = useState<HabitDifficulty>('easy');

  // Workout editor state
  const [workoutTitle, setWorkoutTitle] = useState('');
  const [workoutDuration, setWorkoutDuration] = useState(30);
  const [workoutCategory, setWorkoutCategory] = useState<WorkoutCategory>('Strength');
  const [workoutDifficulty, setWorkoutDifficulty] = useState<ExperienceLevel>('intermediate');
  const [workoutExercises, setWorkoutExercises] = useState<WorkoutExercise[]>([]);

  const isPending = proposal.status === 'pending';
  const hasMultiple = proposal.items.length > 1;
  const selectedCount = proposal.items.filter((it) => it.selected).length;
  const firstEditableItem = proposal.items.find(
    (it) => it.editableKind && (it.editableKind !== 'split' || Boolean(onEditSplitProposal))
  );

  const beginEdit = (item: AtlasProposalItem) => {
    if (item.editableKind === 'split' && onEditSplitProposal) {
      onEditSplitProposal(messageId, item);
      return;
    }
    setEditingItemId(item.id);
    if (item.editableKind === 'habit') {
      setHabitTitle(String(item.args.title || ''));
      setHabitTrigger(String(item.args.trigger || ''));
      setHabitCategory((item.args.category as HabitCategory) || 'Health & Fitness');
      setHabitDifficulty((item.args.difficulty as HabitDifficulty) || 'easy');
    } else if (item.editableKind === 'workout') {
      setWorkoutTitle(String(item.args.title || ''));
      setWorkoutDuration(Number(item.args.durationMinutes) || 30);
      setWorkoutCategory((item.args.category as WorkoutCategory) || 'Strength');
      setWorkoutDifficulty((item.args.difficulty as ExperienceLevel) || 'intermediate');
      setWorkoutExercises(
        Array.isArray(item.args.exercises)
          ? (item.args.exercises as WorkoutExercise[]).map((e) => ({ ...e }))
          : []
      );
    }
  };

  const saveEdit = (item: AtlasProposalItem) => {
    if (item.editableKind === 'habit') {
      const cleanTitle = habitTitle.trim() || String(item.args.title || 'Habit');
      const cleanTrigger = habitTrigger.trim() || String(item.args.trigger || 'after breakfast');
      const nextDiffs: AtlasProposalCardData['items'][number]['diffs'] = [
        { kind: 'added', label: 'Habit', after: cleanTitle },
        { kind: 'added', label: 'Trigger', after: cleanTrigger },
        { kind: 'added', label: 'Details', after: `${habitCategory} · ${habitDifficulty}` },
      ];
      onUpdateItemArgs(
        messageId,
        item.id,
        {
          title: cleanTitle,
          trigger: cleanTrigger,
          category: habitCategory,
          difficulty: habitDifficulty,
        },
        item.toolName === 'add_habit' ? `Add habit "${cleanTitle}"` : `Update habit "${cleanTitle}"`,
        nextDiffs
      );
    } else if (item.editableKind === 'workout') {
      const cleanTitle = workoutTitle.trim() || String(item.args.title || 'Workout');
      const cleanDuration = Math.min(180, Math.max(5, Math.round(Number(workoutDuration) || 30)));
      const cleanedExercises = workoutExercises.map((e) => ({
        ...e,
        sets: Math.min(8, Math.max(1, Math.round(Number(e.sets) || 3))),
      }));
      const nextDiffs: AtlasProposalCardData['items'][number]['diffs'] = [
        {
          kind: 'added',
          label: 'Workout',
          after: `${cleanTitle} (${cleanDuration} min · ${workoutCategory})`,
        },
        ...cleanedExercises.map((e, idx) => ({
          kind: 'added' as const,
          label: `Exercise ${idx + 1}`,
          after: `${e.name} (${e.sets}×${e.reps}, ${e.restSeconds}s rest)`,
        })),
      ];
      onUpdateItemArgs(
        messageId,
        item.id,
        {
          title: cleanTitle,
          durationMinutes: cleanDuration,
          category: workoutCategory,
          difficulty: workoutDifficulty,
          exercises: cleanedExercises,
        },
        item.toolName === 'create_workout'
          ? `Create workout "${cleanTitle}"`
          : `Update workout "${cleanTitle}"`,
        nextDiffs
      );
    }
    setEditingItemId(null);
  };

  const handleApply = async () => {
    if (!isPending || selectedCount === 0 || applying) return;
    setApplying(true);
    try {
      await onApply(messageId);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      data-testid="atlas-proposal-card"
      data-status={proposal.status}
      className={`mt-3 rounded-2xl p-4 space-y-3 border ${
        proposal.isDestructiveBulk && isPending
          ? 'bg-[#0B0B0B] border-red-400/35'
          : 'bg-[#0B0B0B] border-white/10'
      }`}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-white">{proposal.title}</p>
          {proposal.isDestructiveBulk && isPending && (
            <p className="text-xs text-red-300 mt-1 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>This removes multiple items. Review every item below before applying.</span>
            </p>
          )}
        </div>

        {proposal.status === 'applied' && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3F8F77] shrink-0">
            <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
            <span>{isUndone ? 'Undone' : 'Done'}</span>
          </span>
        )}
        {proposal.status === 'cancelled' && (
          <span className="text-xs text-[#8A8886] shrink-0">Cancelled</span>
        )}
        {proposal.status === 'expired' && (
          <span className="text-xs text-[#8A8886] shrink-0">Not applied</span>
        )}
        {proposal.status === 'failed' && (
          <span className="text-xs text-red-300 shrink-0">Failed</span>
        )}
      </div>

      {/* Safety / Equipment Warnings */}
      {proposal.warnings && proposal.warnings.length > 0 && (
        <div className="rounded-xl bg-[#1C1B1A] px-3 py-2.5 text-xs text-amber-200/90 space-y-1">
          {proposal.warnings.map((w, idx) => (
            <p key={idx} className="leading-snug">
              {w}
            </p>
          ))}
        </div>
      )}

      {/* Diff Rows (and Checkboxes when multiple changes) */}
      <div className="space-y-2.5">
        {proposal.items.map((item) => {
          const isEditingThis = editingItemId === item.id;

          if (isEditingThis && item.editableKind === 'habit') {
            return (
              <div key={item.id} className="bg-[#1C1B1A] rounded-xl p-3 space-y-2.5">
                <input
                  type="text"
                  value={habitTitle}
                  onChange={(e) => setHabitTitle(e.target.value)}
                  aria-label="Edit proposed habit title"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0B] text-white text-xs border border-white/10"
                />
                <input
                  type="text"
                  value={habitTrigger}
                  onChange={(e) => setHabitTrigger(e.target.value)}
                  aria-label="Edit proposed habit trigger"
                  placeholder="Trigger"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0B] text-white text-xs border border-white/10"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={habitCategory}
                    onChange={(e) => setHabitCategory(e.target.value as HabitCategory)}
                    aria-label="Edit proposed habit category"
                    className="min-h-[38px] px-2.5 rounded-xl bg-[#0B0B0B] text-white text-xs border border-white/10"
                  >
                    {HABIT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={habitDifficulty}
                    onChange={(e) => setHabitDifficulty(e.target.value as HabitDifficulty)}
                    aria-label="Edit proposed habit difficulty"
                    className="min-h-[38px] px-2.5 rounded-xl bg-[#0B0B0B] text-white text-xs border border-white/10"
                  >
                    {HABIT_DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingItemId(null)}
                    className="min-h-[34px] px-3 rounded-xl bg-[#0B0B0B] text-xs text-[#8A8886]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => saveEdit(item)}
                    className="min-h-[34px] px-3 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold"
                  >
                    Save
                  </button>
                </div>
              </div>
            );
          }

          if (isEditingThis && item.editableKind === 'workout') {
            return (
              <div key={item.id} className="bg-[#1C1B1A] rounded-xl p-3 space-y-2.5">
                <input
                  type="text"
                  value={workoutTitle}
                  onChange={(e) => setWorkoutTitle(e.target.value)}
                  aria-label="Edit proposed workout title"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0B0B0B] text-white text-xs border border-white/10"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={workoutDuration}
                    onChange={(e) => setWorkoutDuration(Number(e.target.value))}
                    aria-label="Edit workout duration minutes"
                    className="min-h-[38px] px-2.5 rounded-xl bg-[#0B0B0B] text-white text-xs border border-white/10 tabular-nums"
                  />
                  <select
                    value={workoutCategory}
                    onChange={(e) => setWorkoutCategory(e.target.value as WorkoutCategory)}
                    aria-label="Edit workout category"
                    className="min-h-[38px] px-2 rounded-xl bg-[#0B0B0B] text-white text-xs border border-white/10"
                  >
                    {WORKOUT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={workoutDifficulty}
                    onChange={(e) => setWorkoutDifficulty(e.target.value as ExperienceLevel)}
                    aria-label="Edit workout difficulty"
                    className="min-h-[38px] px-2 rounded-xl bg-[#0B0B0B] text-white text-xs border border-white/10"
                  >
                    {EXPERIENCE_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {workoutExercises.map((ex, idx) => (
                    <div key={ex.id || idx} className="grid grid-cols-12 gap-1.5 items-center">
                      <input
                        type="text"
                        value={ex.name}
                        onChange={(e) => {
                          const next = [...workoutExercises];
                          next[idx] = { ...ex, name: e.target.value };
                          setWorkoutExercises(next);
                        }}
                        aria-label={`Exercise ${idx + 1} name`}
                        className="col-span-6 min-h-[34px] px-2 rounded-lg bg-[#0B0B0B] text-white text-xs border border-white/10"
                      />
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={ex.sets}
                        onChange={(e) => {
                          const next = [...workoutExercises];
                          next[idx] = { ...ex, sets: Number(e.target.value) };
                          setWorkoutExercises(next);
                        }}
                        aria-label={`Exercise ${idx + 1} sets`}
                        className="col-span-2 min-h-[34px] px-1.5 rounded-lg bg-[#0B0B0B] text-white text-xs border border-white/10 tabular-nums"
                      />
                      <input
                        type="text"
                        value={ex.reps}
                        onChange={(e) => {
                          const next = [...workoutExercises];
                          next[idx] = { ...ex, reps: e.target.value };
                          setWorkoutExercises(next);
                        }}
                        aria-label={`Exercise ${idx + 1} reps`}
                        className="col-span-4 min-h-[34px] px-2 rounded-lg bg-[#0B0B0B] text-white text-xs border border-white/10 tabular-nums"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingItemId(null)}
                    className="min-h-[34px] px-3 rounded-xl bg-[#0B0B0B] text-xs text-[#8A8886]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => saveEdit(item)}
                    className="min-h-[34px] px-3 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold"
                  >
                    Save
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div key={item.id} className="space-y-1.5">
              {hasMultiple && (
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={item.selected}
                    disabled={!isPending}
                    onChange={() => onToggleItem(messageId, item.id)}
                    className="w-4 h-4 accent-[#3F8F77] rounded"
                  />
                  <span className="text-xs font-medium text-white">{item.summary}</span>
                </label>
              )}

              <div className={`space-y-1 ${hasMultiple ? 'pl-6' : ''}`}>
                {item.diffs.map((d, dIdx) => (
                  <div
                    key={dIdx}
                    className="text-xs leading-snug flex flex-wrap items-baseline gap-x-1.5"
                  >
                    <span className="text-[#8A8886]">{d.label}:</span>
                    {d.kind === 'removed' && (
                      <span className="text-[#8A8886] line-through">{d.before}</span>
                    )}
                    {d.kind === 'added' && <span className="text-white font-medium">{d.after}</span>}
                    {d.kind === 'changed' && (
                      <>
                        <span className="text-[#8A8886] line-through">{d.before}</span>
                        <span className="text-[#8A8886]">→</span>
                        <span className="text-white font-medium">{d.after}</span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {proposal.errorMessage && (
        <p className="text-xs text-red-300">{proposal.errorMessage}</p>
      )}

      {/* Action Buttons */}
      {isPending && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleApply}
            disabled={selectedCount === 0 || applying}
            className="min-h-[40px] px-4 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold hover:bg-white/90 disabled:opacity-40 transition-colors"
          >
            {applying ? 'Applying...' : 'Apply'}
          </button>

          <button
            type="button"
            onClick={() => onCancel(messageId)}
            disabled={applying}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#1C1B1A] text-[#8A8886] hover:text-white text-xs font-medium inline-flex items-center gap-1 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cancel</span>
          </button>

          {firstEditableItem && editingItemId === null && (
            <button
              type="button"
              onClick={() => beginEdit(firstEditableItem)}
              disabled={applying}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1C1B1A] text-white hover:bg-white/10 text-xs font-medium inline-flex items-center gap-1 transition-colors ml-auto"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
          )}
        </div>
      )}

      {proposal.status === 'applied' && proposal.appliedChangeLogId && !isUndone && (
        <div className="flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={() => onUndo(proposal.appliedChangeLogId!)}
            className="min-h-[36px] px-3 rounded-xl bg-[#1C1B1A] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>
        </div>
      )}
    </div>
  );
}
