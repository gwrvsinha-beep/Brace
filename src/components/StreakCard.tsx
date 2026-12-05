import { Flame } from 'lucide-react';
import { useBraceStore } from '../store/useBraceStore';
import { computeHabitStreak } from '../utils/xp';

interface StreakCardProps {
  highlighted?: boolean;
}

export function StreakCard({ highlighted = false }: StreakCardProps) {
  const habits = useBraceStore((s) => s.habits);
  const completions = useBraceStore((s) => s.completions);
  const streak = computeHabitStreak(completions, habits);

  const milestoneText =
    streak >= 30
      ? '30-day milestone achieved'
      : streak >= 15
      ? '15-day milestone active · +250 XP at 30d'
      : streak >= 7
      ? '7-day milestone active · +100 XP at 15d'
      : `${Math.max(0, 7 - streak)} days to +50 XP milestone`;

  return (
    <section
      id="streak-card"
      data-testid="streak-card"
      aria-labelledby="current-streak-heading"
      className={`bg-[#1C1B1A] rounded-[24px] p-6 flex items-center justify-between transition-all duration-300 ${
        highlighted ? 'ring-2 ring-[#3F8F77]/80' : ''
      }`}
    >
      <div>
        <h2 id="current-streak-heading" className="text-xs font-medium text-[#8A8886]">
          Current Streak
        </h2>
        <p className="text-3xl font-bold text-white tabular-nums mt-1">
          {streak} {streak === 1 ? 'Day' : 'Days'}
        </p>
        <p className="text-xs text-[#3F8F77] mt-1">{milestoneText}</p>
      </div>
      <div className="w-12 h-12 rounded-2xl bg-[#3F8F77]/15 flex items-center justify-center shrink-0">
        <Flame className="w-6 h-6 text-[#3F8F77]" aria-hidden="true" />
      </div>
    </section>
  );
}
