import type { HabitDifficulty } from '../types/brace';

export const HABIT_XP: Record<HabitDifficulty, number> = {
  easy: 10,
  medium: 20,
  hard: 30,
};

export const WORKOUT_XP = {
  under20Min: 50,
  between20And45Min: 100,
  over45Min: 150,
} as const;

export const BONUS_XP = {
  allDailyHabitsCompleted: 25,
  weeklyGoalCompleted: 100,
  streaks: {
    7: 50,
    15: 100,
    30: 250,
  } as Record<number, number>,
} as const;

export const ANTI_CHEAT_RULES = {
  maxHabitXpAwardsPerHabitPerDay: 1,
  maxWorkoutXpSessionsPerDay: 2,
  minWorkoutDurationSeconds: 300, // 5 minutes minimum for valid workout XP
} as const;

export interface LevelCurveSeed {
  level: number;
  name: 'Recruit' | 'Guardian' | 'Sentinel' | 'Reaper' | 'Warlord' | 'Champion' | 'Immortal';
  accentHex: string;
  description: string;
  visualSummary: string;
}

export const LEVEL_CURVE_CONFIG = {
  initialGap: 500,
  alternatingIncrements: [70, 45] as const,
  levels: [
    {
      level: 1,
      name: 'Recruit',
      accentHex: '#C88A4B',
      description: 'First discipline forged. Calm focus and foundational consistency.',
      visualSummary: 'Bronze helmet, calm face, amber glow',
    },
    {
      level: 2,
      name: 'Guardian',
      accentHex: '#3AA391',
      description: 'Steady under pressure. Daily habits have become armor.',
      visualSummary: 'Jade-teal horned bearded mask, orange eyes',
    },
    {
      level: 3,
      name: 'Sentinel',
      accentHex: '#5BA4E6',
      description: 'Sharp posture, measured effort, unshakable weekly rhythm.',
      visualSummary: 'Steel-blue knight helmet, glowing blue eyes',
    },
    {
      level: 4,
      name: 'Reaper',
      accentHex: '#D8A648',
      description: 'Relentless execution across strength, conditioning, and recovery.',
      visualSummary: 'Golden skull helmet, open jaw, white eyes',
    },
    {
      level: 5,
      name: 'Warlord',
      accentHex: '#C93B3B',
      description: 'Commanding presence built through hundreds of deliberate reps.',
      visualSummary: 'Crimson samurai-style armor, blue eyes, gold trim',
    },
    {
      level: 6,
      name: 'Champion',
      accentHex: '#E07A5F',
      description: 'Elite resilience. Consistency is now second nature.',
      visualSummary: 'Gold horned helm, coral face, purple gem',
    },
    {
      level: 7,
      name: 'Immortal',
      accentHex: '#E5E7EB',
      description: 'Peak mastery achieved. Unbroken standard.',
      visualSummary: 'Silver-white mask, gold crown, red eyes',
    },
  ] satisfies LevelCurveSeed[],
} as const;
