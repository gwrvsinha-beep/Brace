import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { EmptyStateCard } from '../components/ScreenStateBanner';
import { HABIT_XP } from '../config/xp.config';
import { habitService } from '../services/habitService';
import { useBraceStore } from '../store/useBraceStore';
import type { Habit, HabitCategory, HabitDifficulty } from '../types/brace';
import { computeHabitStreak, getLocalDateKey } from '../utils/xp';

const CATEGORIES: HabitCategory[] = [
  'Health & Fitness',
  'Strength',
  'Cardio',
  'Mobility',
  'Nutrition',
  'Recovery',
];

const DIFFICULTIES: HabitDifficulty[] = ['easy', 'medium', 'hard'];

export function HabitsScreen() {
  const profile = useBraceStore((s) => s.profile);
  const habits = useBraceStore((s) => s.habits);
  const completions = useBraceStore((s) => s.completions);
  const toggleHabitToday = useBraceStore((s) => s.toggleHabitToday);
  const addHabit = useBraceStore((s) => s.addHabit);
  const updateHabit = useBraceStore((s) => s.updateHabit);
  const deleteHabit = useBraceStore((s) => s.deleteHabit);
  const setActiveSubView = useBraceStore((s) => s.setActiveSubView);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<HabitCategory>('Health & Fitness');
  const [difficulty, setDifficulty] = useState<HabitDifficulty>('easy');
  const [trigger, setTrigger] = useState('after breakfast');
  const [formError, setFormError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTrigger, setEditTrigger] = useState('');
  const [editDifficulty, setEditDifficulty] = useState<HabitDifficulty>('easy');

  const todayKey = getLocalDateKey();
  const completedToday = new Set(
    completions.filter((c) => c.dateKey === todayKey).map((c) => c.habitId)
  );
  const streak = computeHabitStreak(completions, habits, todayKey);
  const acceptedHabits = habits.filter((h) => h.accepted && !h.paused);
  const pausedHabits = habits.filter((h) => h.accepted && h.paused);

  const atlasSuggestions = useMemo(
    () => habitService.getSuggestedAtlasHabits(profile, habits),
    [profile, habits]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Enter a habit title.');
      return;
    }
    setFormError('');
    addHabit({
      title: title.trim(),
      category,
      difficulty,
      trigger: trigger.trim() || 'after breakfast',
      source: 'custom',
      accepted: true,
    });
    setTitle('');
    setTrigger('after breakfast');
  };

  const beginEdit = (h: Habit) => {
    setEditingId(h.id);
    setEditTitle(h.title);
    setEditTrigger(h.trigger);
    setEditDifficulty(h.difficulty);
  };

  const saveEdit = (habitId: string) => {
    if (!editTitle.trim()) return;
    updateHabit(habitId, {
      title: editTitle.trim(),
      trigger: editTrigger.trim() || 'after breakfast',
      difficulty: editDifficulty,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveSubView('none')}
            aria-label="Back to Home"
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#1C1B1A] flex items-center justify-center hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-white" aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Habits</h1>
            <p className="text-xs text-[#3F8F77] tabular-nums">
              Current Streak: {streak} {streak === 1 ? 'Day' : 'Days'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Habits List */}
        <section className="lg:col-span-7 bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
          <h2 className="text-lg font-bold text-white">Active Habits ({acceptedHabits.length})</h2>

          {acceptedHabits.length === 0 ? (
            <EmptyStateCard
              title="No habits added"
              description="Create a small trigger habit on the right or accept an Atlas suggestion below."
            />
          ) : (
            <div className="space-y-3">
              {acceptedHabits.map((h) => {
                const done = completedToday.has(h.id);
                const isEditing = editingId === h.id;

                if (isEditing) {
                  return (
                    <div key={h.id} className="bg-[#0B0B0B] rounded-2xl p-4 space-y-3">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        aria-label="Edit habit title"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1C1B1A] text-white text-sm border border-white/10"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={editTrigger}
                          onChange={(e) => setEditTrigger(e.target.value)}
                          aria-label="Edit habit trigger"
                          placeholder="Trigger"
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1C1B1A] text-white text-sm border border-white/10"
                        />
                        <select
                          value={editDifficulty}
                          onChange={(e) => setEditDifficulty(e.target.value as HabitDifficulty)}
                          aria-label="Edit habit difficulty"
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1C1B1A] text-white text-sm border border-white/10"
                        >
                          {DIFFICULTIES.map((d) => (
                            <option key={d} value={d}>
                              {d} (+{HABIT_XP[d]} XP)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[40px] px-4 rounded-xl bg-[#1C1B1A] text-[#8A8886] text-xs font-medium"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(h.id)}
                          className="min-h-[40px] px-4 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={h.id}
                    className="bg-[#0B0B0B] rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => toggleHabitToday(h.id)}
                      aria-pressed={done}
                      aria-label={`Toggle ${h.title}`}
                      className="flex items-center gap-3.5 flex-1 min-w-0 text-left min-h-[44px]"
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          done ? 'bg-[#3F8F77] text-white' : 'border border-white/25'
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
                          {h.title}
                        </p>
                        <p className="text-xs text-[#8A8886] mt-0.5 leading-snug">
                          {h.category} · {h.difficulty} (+{HABIT_XP[h.difficulty]} XP) · {h.trigger}
                          {h.editedByAtlas ? ' · Atlas' : ''}
                        </p>
                      </div>
                    </motion.button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => beginEdit(h)}
                        aria-label={`Edit ${h.title}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#8A8886] hover:text-white hover:bg-white/5 transition-colors"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHabit(h.id)}
                        aria-label={`Delete ${h.title}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#8A8886] hover:text-white hover:bg-white/5 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {pausedHabits.length > 0 && (
            <div className="pt-4 border-t border-white/5 space-y-3">
              <h3 className="text-sm font-semibold text-[#8A8886]">
                Paused Habits ({pausedHabits.length})
              </h3>
              <div className="space-y-2">
                {pausedHabits.map((h) => (
                  <div
                    key={h.id}
                    className="bg-[#0B0B0B] rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#8A8886] truncate">{h.title}</p>
                      <p className="text-xs text-[#8A8886] mt-0.5">
                        {h.category} · Paused{h.editedByAtlas ? ' · Atlas' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateHabit(h.id, { paused: false })}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#1C1B1A] text-white text-xs font-semibold hover:bg-white/10 transition-colors shrink-0"
                    >
                      Resume
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Add Habit + Atlas Suggestions */}
        <div className="lg:col-span-5 space-y-6">
          <form onSubmit={handleCreate} className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Add Habit</h2>

            <div className="space-y-1.5">
              <label htmlFor="new-habit-title" className="text-xs font-medium text-[#8A8886]">
                Habit title
              </label>
              <input
                id="new-habit-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="e.g. 10-minute walk"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#0B0B0B] text-white placeholder-[#8A8886] text-sm border border-white/10 focus:outline-none focus:border-white/40"
              />
              {formError && <p className="text-xs text-white">{formError}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="new-habit-cat" className="text-xs font-medium text-[#8A8886]">
                  Category
                </label>
                <select
                  id="new-habit-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as HabitCategory)}
                  className="w-full min-h-[46px] px-3 rounded-2xl bg-[#0B0B0B] text-white text-sm border border-white/10"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-habit-diff" className="text-xs font-medium text-[#8A8886]">
                  Difficulty
                </label>
                <select
                  id="new-habit-diff"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as HabitDifficulty)}
                  className="w-full min-h-[46px] px-3 rounded-2xl bg-[#0B0B0B] text-white text-sm border border-white/10"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d} (+{HABIT_XP[d]} XP)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-habit-trigger" className="text-xs font-medium text-[#8A8886]">
                Daily trigger
              </label>
              <input
                id="new-habit-trigger"
                type="text"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value)}
                placeholder="e.g. after breakfast"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#0B0B0B] text-white placeholder-[#8A8886] text-sm border border-white/10 focus:outline-none focus:border-white/40"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-white/90 transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Habit</span>
            </button>
          </form>

          {atlasSuggestions.length > 0 && (
            <section className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-3">
              <h2 className="text-base font-bold text-white">Atlas Suggestions</h2>
              <div className="space-y-2.5">
                {atlasSuggestions.map((s) => (
                  <div
                    key={s.id}
                    className="bg-[#0B0B0B] rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{s.title}</p>
                      <p className="text-xs text-[#8A8886] truncate mt-0.5">
                        {s.trigger} · {s.difficulty} (+{HABIT_XP[s.difficulty]} XP)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        addHabit({
                          title: s.title,
                          category: s.category,
                          difficulty: s.difficulty,
                          trigger: s.trigger,
                          source: 'atlas',
                          accepted: true,
                        })
                      }
                      className="min-h-[40px] px-3.5 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold shrink-0 hover:bg-white/90 transition-colors"
                    >
                      Accept
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
