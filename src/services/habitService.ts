import type {
  FitnessGoal,
  Habit,
  HabitCategory,
  HabitDifficulty,
  UserProfile,
} from '../types/brace';

export interface HabitService {
  generateInitialHabits(profile: Pick<UserProfile, 'goal' | 'experience' | 'injuriesOrLimits' | 'daysPerWeek'>): Habit[];
  createHabit(input: {
    title: string;
    category: HabitCategory;
    difficulty: HabitDifficulty;
    trigger: string;
    source?: 'atlas' | 'custom';
    accepted?: boolean;
  }): Habit;
  getSuggestedAtlasHabits(profile: UserProfile, existingHabits: Habit[]): Habit[];
}

const GOAL_HABITS: Record<
  FitnessGoal,
  Array<{ title: string; category: HabitCategory; difficulty: HabitDifficulty; trigger: string }>
> = {
  build_muscle: [
    { title: 'Eat 30g protein at first meal', category: 'Nutrition', difficulty: 'medium', trigger: 'after morning coffee' },
    { title: '5-minute shoulder & hip prep', category: 'Mobility', difficulty: 'easy', trigger: 'before picking up phone' },
    { title: 'Hit daily hydration (2.5L water)', category: 'Health & Fitness', difficulty: 'easy', trigger: 'keep bottle on desk' },
    { title: 'Log training weights & reps', category: 'Strength', difficulty: 'medium', trigger: 'right after final set' },
    { title: '7.5h sleep wind-down routine', category: 'Recovery', difficulty: 'hard', trigger: 'at 10:00 PM alarm' },
  ],
  lose_fat: [
    { title: '15-minute brisk walk', category: 'Cardio', difficulty: 'medium', trigger: 'right after lunch' },
    { title: 'Include protein + produce at meals', category: 'Nutrition', difficulty: 'medium', trigger: 'when plating dinner' },
    { title: 'Drink 500ml water first thing', category: 'Health & Fitness', difficulty: 'easy', trigger: 'after turning off alarm' },
    { title: '8,000 daily steps check-in', category: 'Cardio', difficulty: 'hard', trigger: 'after afternoon work wrap' },
    { title: 'No screens 30 min before bed', category: 'Recovery', difficulty: 'medium', trigger: 'after brushing teeth' },
  ],
  improve_endurance: [
    { title: '20-minute Zone 2 aerobic session', category: 'Cardio', difficulty: 'hard', trigger: 'after morning change into shoes' },
    { title: '5-minute calf & ankle mobility', category: 'Mobility', difficulty: 'easy', trigger: 'before putting on trainers' },
    { title: 'Electrolyte & water refill', category: 'Health & Fitness', difficulty: 'easy', trigger: 'immediately after cardio' },
    { title: '10-minute nasal breathing walk', category: 'Recovery', difficulty: 'easy', trigger: 'after dinner' },
    { title: 'Prep gear for tomorrow session', category: 'Health & Fitness', difficulty: 'easy', trigger: 'before locking front door' },
  ],
  mobility_recovery: [
    { title: '10-minute spine & hip flow', category: 'Mobility', difficulty: 'medium', trigger: 'after morning shower' },
    { title: '2-minute thoracic opener break', category: 'Mobility', difficulty: 'easy', trigger: 'at midday lunch break' },
    { title: '15-minute sunlight recovery walk', category: 'Recovery', difficulty: 'easy', trigger: 'after morning tea' },
    { title: 'Foam roll quads & upper back', category: 'Recovery', difficulty: 'medium', trigger: 'before evening shower' },
    { title: '5-minute box breathing downshift', category: 'Recovery', difficulty: 'easy', trigger: 'after getting into bed' },
  ],
  general_consistency: [
    { title: 'Drink 500ml water on waking', category: 'Health & Fitness', difficulty: 'easy', trigger: 'after feet hit floor' },
    { title: '10-minute brisk outdoor walk', category: 'Cardio', difficulty: 'easy', trigger: 'after breakfast' },
    { title: 'Complete 20 bodyweight reps', category: 'Strength', difficulty: 'medium', trigger: 'before midday lunch' },
    { title: '5-minute evening stretch', category: 'Mobility', difficulty: 'easy', trigger: 'after brushing teeth' },
    { title: 'Lights out on schedule', category: 'Recovery', difficulty: 'medium', trigger: 'at wind-down chime' },
  ],
};

function sanitizeForLimits(
  title: string,
  limits: string
): string {
  const lower = limits.toLowerCase();
  if ((lower.includes('knee') || lower.includes('ankle')) && title.toLowerCase().includes('8,000')) {
    return '15-minute low-impact cycling or upper-body circuit';
  }
  if ((lower.includes('back') || lower.includes('spine')) && title.toLowerCase().includes('spine')) {
    return '10-minute gentle breathing & hip-hinge relief flow';
  }
  return title;
}

export const habitService: HabitService = {
  generateInitialHabits(profile) {
    const templates = GOAL_HABITS[profile.goal] ?? GOAL_HABITS.general_consistency;
    const count = profile.experience === 'beginner' ? 4 : 5;
    const now = new Date().toISOString();

    return templates.slice(0, count).map((tpl, idx) => ({
      id: `habit_init_${Date.now()}_${idx}`,
      title: sanitizeForLimits(tpl.title, profile.injuriesOrLimits),
      category: tpl.category,
      difficulty: profile.experience === 'beginner' && tpl.difficulty === 'hard' ? 'medium' : tpl.difficulty,
      trigger: tpl.trigger,
      source: 'atlas',
      accepted: true,
      createdAt: now,
    }));
  },

  createHabit(input) {
    return {
      id: `habit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: input.title.trim(),
      category: input.category,
      difficulty: input.difficulty,
      trigger: input.trigger.trim() || 'after breakfast',
      source: input.source ?? 'custom',
      accepted: input.accepted ?? true,
      createdAt: new Date().toISOString(),
    };
  },

  getSuggestedAtlasHabits(profile, existingHabits) {
    const existingText = existingHabits.map((h) => h.title.toLowerCase()).join(' | ');
    const pool = [
      ...(GOAL_HABITS[profile.goal] ?? []),
      ...GOAL_HABITS.general_consistency,
    ];
    const now = new Date().toISOString();

    const isSemanticallyPresent = (candidate: string) => {
      const c = candidate.toLowerCase();
      if (existingText.includes(c)) return true;
      if (c.includes('protein') && existingText.includes('protein')) return true;
      if ((c.includes('water') || c.includes('hydration')) && (existingText.includes('water') || existingText.includes('hydration'))) return true;
      if (c.includes('hip') && existingText.includes('hip')) return true;
      if (c.includes('screen') && existingText.includes('screen')) return true;
      return false;
    };

    const suggestions: Habit[] = [];
    for (const tpl of pool) {
      const sanitized = sanitizeForLimits(tpl.title, profile.injuriesOrLimits);
      if (
        !isSemanticallyPresent(sanitized) &&
        !suggestions.some((s) => s.title.toLowerCase() === sanitized.toLowerCase())
      ) {
        suggestions.push({
          id: `habit_suggest_${suggestions.length}_${Date.now()}`,
          title: sanitized,
          category: tpl.category,
          difficulty: tpl.difficulty,
          trigger: tpl.trigger,
          source: 'atlas',
          accepted: false,
          createdAt: now,
        });
      }
      if (suggestions.length >= 3) break;
    }
    return suggestions;
  },
};
