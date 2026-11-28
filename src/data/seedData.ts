import type {
  ChatMessage,
  Habit,
  HabitCompletionRecord,
  UserProfile,
  WorkoutSessionRecord,
  XpEvent,
} from '../types/brace';
import { getLocalDateKey, shiftLocalDateKey } from '../utils/xp';

export interface SampleDataset {
  profile: UserProfile;
  habits: Habit[];
  completions: HabitCompletionRecord[];
  workoutSessions: WorkoutSessionRecord[];
  xpEvents: XpEvent[];
  chatMessages: ChatMessage[];
}

export function createSampleDataset(todayKey: string = getLocalDateKey()): SampleDataset {
  const profile: UserProfile = {
    name: 'Jordan',
    goal: 'build_muscle',
    experience: 'intermediate',
    daysPerWeek: 4,
    equipment: 'dumbbells',
    injuriesOrLimits: '',
    ageRange: '30_44',
    bodyStats: {
      heightCm: 178,
      weightKg: 76,
      restingHr: 56,
    },
    units: 'metric',
    atlasPersonality: 'Balanced',
    reminders: {
      enabled: true,
      habitReminderTime: '08:00',
      streakAtRiskTime: '20:30',
      levelUpAlerts: true,
    },
    onboardingCompleted: true,
    weeklyWorkoutTarget: 4,
    createdAt: `${shiftLocalDateKey(todayKey, -18)}T08:00:00.000Z`,
  };

  const habits: Habit[] = [
    {
      id: 'h_protein',
      title: 'Eat 30g protein at breakfast',
      category: 'Health & Fitness',
      difficulty: 'medium',
      trigger: 'after morning coffee',
      source: 'atlas',
      accepted: true,
      createdAt: `${shiftLocalDateKey(todayKey, -18)}T08:00:00.000Z`,
    },
    {
      id: 'h_hydrate',
      title: 'Drink 500ml water on waking',
      category: 'Health & Fitness',
      difficulty: 'easy',
      trigger: 'before checking messages',
      source: 'atlas',
      accepted: true,
      createdAt: `${shiftLocalDateKey(todayKey, -18)}T08:00:00.000Z`,
    },
    {
      id: 'h_mobility',
      title: '5-minute hip & thoracic prep',
      category: 'Mobility',
      difficulty: 'easy',
      trigger: 'after afternoon work break',
      source: 'atlas',
      accepted: true,
      createdAt: `${shiftLocalDateKey(todayKey, -18)}T08:00:00.000Z`,
    },
    {
      id: 'h_sleep',
      title: 'No screens 30 min before bed',
      category: 'Recovery',
      difficulty: 'hard',
      trigger: 'at 10:00 PM wind-down',
      source: 'atlas',
      accepted: true,
      createdAt: `${shiftLocalDateKey(todayKey, -18)}T08:00:00.000Z`,
    },
  ];

  // Build 15-day active streak ending yesterday so today is ready to check off!
  // Plus a few completed today? Let's keep 1 completed today (Hydrate) and 3 ready to check off so Home feels interactive immediately!
  const completions: HabitCompletionRecord[] = [];
  for (let offset = 15; offset >= 1; offset--) {
    const dk = shiftLocalDateKey(todayKey, -offset);
    // Realistic ~89% completion rate across 15 days (every day has at least 3 of 4 completed so streak = 15 days)
    habits.forEach((h, hIdx) => {
      const skipSleepOccasionally = hIdx === 3 && (offset === 4 || offset === 9 || offset === 13);
      const skipMobOccasionally = hIdx === 2 && (offset === 6 || offset === 11);
      if (!skipSleepOccasionally && !skipMobOccasionally) {
        completions.push({
          habitId: h.id,
          dateKey: dk,
          completedAt: `${dk}T09:15:00.000Z`,
        });
      }
    });
  }

  // Mark 1 easy habit completed today so user sees progress & can check off remaining 3 today
  completions.push({
    habitId: 'h_hydrate',
    dateKey: todayKey,
    completedAt: `${todayKey}T07:35:00.000Z`,
  });

  const workoutSessions: WorkoutSessionRecord[] = [
    {
      id: 'ws_1',
      workoutId: 'str-full-body-foundation',
      workoutTitle: 'Full-Body Foundation',
      category: 'Strength',
      durationSeconds: 2100,
      completedSets: 14,
      totalSets: 14,
      xpEarned: 100,
      dateKey: shiftLocalDateKey(todayKey, -5),
      completedAt: `${shiftLocalDateKey(todayKey, -5)}T18:10:00.000Z`,
    },
    {
      id: 'ws_2',
      workoutId: 'mob-morning-joint-car',
      workoutTitle: 'Morning Joint Reset',
      category: 'Mobility',
      durationSeconds: 900,
      completedSets: 8,
      totalSets: 8,
      xpEarned: 50,
      dateKey: shiftLocalDateKey(todayKey, -3),
      completedAt: `${shiftLocalDateKey(todayKey, -3)}T07:40:00.000Z`,
    },
    {
      id: 'ws_3',
      workoutId: 'str-upper-push-pull',
      workoutTitle: 'Upper Push & Pull Density',
      category: 'Strength',
      durationSeconds: 2400,
      completedSets: 14,
      totalSets: 14,
      xpEarned: 100,
      dateKey: shiftLocalDateKey(todayKey, -1),
      completedAt: `${shiftLocalDateKey(todayKey, -1)}T17:55:00.000Z`,
    },
  ];

  // Total XP = 340 XP (Recruit: 340 / 500 XP — matches prompt's example & lets 1-2 actions reach Guardian!)
  const xpEvents: XpEvent[] = [
    {
      id: 'xp_seed_1',
      type: 'habit',
      label: 'Drink 500ml water on waking (easy)',
      amount: 10,
      timestamp: `${todayKey}T07:35:00.000Z`,
      dateKey: todayKey,
      referenceId: 'h_hydrate',
    },
    {
      id: 'xp_seed_2',
      type: 'workout',
      label: 'Upper Push & Pull Density (40 min)',
      amount: 100,
      timestamp: `${shiftLocalDateKey(todayKey, -1)}T17:55:00.000Z`,
      dateKey: shiftLocalDateKey(todayKey, -1),
      referenceId: 'str-upper-push-pull',
    },
    {
      id: 'xp_seed_3',
      type: 'habit',
      label: 'All daily habits completed',
      amount: 25,
      timestamp: `${shiftLocalDateKey(todayKey, -2)}T21:10:00.000Z`,
      dateKey: shiftLocalDateKey(todayKey, -2),
    },
    {
      id: 'xp_seed_4',
      type: 'workout',
      label: 'Morning Joint Reset (15 min)',
      amount: 50,
      timestamp: `${shiftLocalDateKey(todayKey, -3)}T07:40:00.000Z`,
      dateKey: shiftLocalDateKey(todayKey, -3),
      referenceId: 'mob-morning-joint-car',
    },
    {
      id: 'xp_seed_5',
      type: 'habit',
      label: 'No screens 30 min before bed (hard)',
      amount: 30,
      timestamp: `${shiftLocalDateKey(todayKey, -4)}T22:00:00.000Z`,
      dateKey: shiftLocalDateKey(todayKey, -4),
      referenceId: 'h_sleep',
    },
    {
      id: 'xp_seed_6',
      type: 'workout',
      label: 'Full-Body Foundation (35 min)',
      amount: 100,
      timestamp: `${shiftLocalDateKey(todayKey, -5)}T18:10:00.000Z`,
      dateKey: shiftLocalDateKey(todayKey, -5),
      referenceId: 'str-full-body-foundation',
    },
    {
      id: 'xp_seed_7',
      type: 'habit',
      label: 'All daily habits completed',
      amount: 25,
      timestamp: `${shiftLocalDateKey(todayKey, -6)}T21:30:00.000Z`,
      dateKey: shiftLocalDateKey(todayKey, -6),
    },
  ];

  const chatMessages: ChatMessage[] = [
    {
      id: 'chat_seed_1',
      role: 'atlas',
      content:
        "Welcome back, Jordan. You're at 340 / 500 XP toward Guardian with a 15-day streak holding strong. Want to map out today's dumbbell session or adjust your habits?",
      timestamp: `${todayKey}T07:45:00.000Z`,
      status: 'sent',
    },
  ];

  return {
    profile,
    habits,
    completions,
    workoutSessions,
    xpEvents,
    chatMessages,
  };
}
