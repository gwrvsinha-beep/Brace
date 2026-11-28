export type FitnessGoal =
  | 'build_muscle'
  | 'lose_fat'
  | 'improve_endurance'
  | 'mobility_recovery'
  | 'general_consistency';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export type EquipmentAccess =
  | 'bodyweight'
  | 'dumbbells'
  | 'home_gym'
  | 'full_gym';

export type AgeRange = 'under_18' | '18_29' | '30_44' | '45_59' | '60_plus';

export type AtlasPersonality = 'Balanced' | 'Tough' | 'Gentle';

export type UnitSystem = 'metric' | 'imperial';

export type HabitDifficulty = 'easy' | 'medium' | 'hard';

export type HabitCategory =
  | 'Health & Fitness'
  | 'Strength'
  | 'Cardio'
  | 'Mobility'
  | 'Nutrition'
  | 'Recovery';

export type WorkoutCategory = 'Strength' | 'Cardio' | 'Mobility' | 'HIIT' | 'Home';

export type TabId = 'home' | 'workouts' | 'atlas' | 'progress' | 'profile';

export interface BodyStats {
  heightCm: number;
  weightKg: number;
  restingHr?: number;
}

export interface ReminderSettings {
  enabled: boolean;
  habitReminderTime: string; // HH:MM
  streakAtRiskTime: string; // HH:MM
  levelUpAlerts: boolean;
}

export interface UserProfile {
  name: string;
  goal: FitnessGoal;
  experience: ExperienceLevel;
  daysPerWeek: number;
  equipment: EquipmentAccess;
  injuriesOrLimits: string;
  ageRange: AgeRange;
  bodyStats: BodyStats;
  units: UnitSystem;
  atlasPersonality: AtlasPersonality;
  reminders: ReminderSettings;
  onboardingCompleted: boolean;
  weeklyWorkoutTarget: number;
  createdAt: string;
}

export interface Habit {
  id: string;
  title: string;
  category: HabitCategory;
  difficulty: HabitDifficulty;
  trigger: string;
  source: 'atlas' | 'custom';
  accepted: boolean;
  createdAt: string;
}

export interface HabitCompletionRecord {
  habitId: string;
  dateKey: string; // YYYY-MM-DD local device date
  completedAt: string;
}

export interface WorkoutExercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  notes?: string;
}

export interface Workout {
  id: string;
  title: string;
  category: WorkoutCategory;
  durationMinutes: number;
  difficulty: ExperienceLevel;
  equipment: EquipmentAccess[];
  description: string;
  warmup: string;
  cooldown: string;
  exercises: WorkoutExercise[];
}

export interface WorkoutSessionRecord {
  id: string;
  workoutId: string;
  workoutTitle: string;
  category: WorkoutCategory;
  durationSeconds: number;
  completedSets: number;
  totalSets: number;
  xpEarned: number;
  dateKey: string;
  completedAt: string;
}

export type XpEventType =
  | 'habit'
  | 'all_habits_bonus'
  | 'workout'
  | 'streak_bonus'
  | 'weekly_goal_bonus';

export interface XpEvent {
  id: string;
  type: XpEventType;
  label: string;
  amount: number;
  timestamp: string;
  dateKey: string;
  referenceId?: string;
}

export interface LevelDefinition {
  level: number;
  name: 'Recruit' | 'Guardian' | 'Sentinel' | 'Reaper' | 'Warlord' | 'Champion' | 'Immortal';
  minXp: number;
  gapToNext: number | null;
  accentHex: string;
  description: string;
  visualSummary: string;
}

export interface LevelProgressInfo {
  current: LevelDefinition;
  next: LevelDefinition | null;
  totalXp: number;
  xpIntoLevel: number;
  xpRequiredForNext: number | null;
  progressRatio: number;
  isMaxLevel: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'atlas';
  content: string;
  timestamp: string;
  status?: 'sent' | 'failed';
  errorMessage?: string;
  retryPrompt?: string;
}

export type WeekdayId = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'core'
  | 'forearms';

export type ExerciseEquipment =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'bands';

export type MovementType = 'compound' | 'isolation';

export type RepSchemeStyle = 'power' | 'hypertrophy' | 'full_body' | 'accessory';

export type SplitTag =
  | 'Strength'
  | 'Hypertrophy'
  | 'Beginner-friendly'
  | 'Advanced';

export interface Exercise {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: ExerciseEquipment;
  movementType: MovementType;
  difficulty: ExperienceLevel;
  formCue: string;
  easierAlternative: string;
  injuryTags?: Array<'knee' | 'lower_back' | 'shoulder' | 'wrist' | 'elbow' | 'ankle'>;
}

export interface SessionExerciseSpec {
  exerciseId: string;
  sets: number;
  reps: string;
  restSeconds: number;
}

export interface Session {
  id: string;
  name: string;
  style: RepSchemeStyle;
  muscleGroups: MuscleGroup[];
  customExercises?: SessionExerciseSpec[];
}

export interface SplitDay {
  weekday: WeekdayId;
  isRest: boolean;
  session: Session | null;
  recoveryTip?: string;
}

export interface Split {
  id: string;
  name: string;
  daysPerWeek: number;
  description: string;
  tag: SplitTag;
  suits: string;
  schedule: SplitDay[];
  isCustom?: boolean;
}

export interface CustomSplit extends Split {
  isCustom: true;
  createdAt: string;
  updatedAt: string;
}

export interface SetLogEntry {
  setIndex: number;
  weight: number;
  reps: number;
  completed: boolean;
}

export interface ExerciseWorkoutLog {
  exerciseId: string;
  exerciseName: string;
  primaryMuscle?: MuscleGroup;
  sets: SetLogEntry[];
}

export interface WorkoutLog {
  id: string;
  dateKey: string;
  completedAt: string;
  workoutId: string;
  workoutTitle: string;
  splitId?: string;
  splitDayWeekday?: WeekdayId;
  durationSeconds: number;
  totalVolume: number;
  xpEarned: number;
  exercises: ExerciseWorkoutLog[];
}

export interface AtlasContextBlock {
  name: string;
  goal: FitnessGoal;
  experience: ExperienceLevel;
  daysPerWeek: number;
  equipment: EquipmentAccess;
  injuriesOrLimits: string;
  ageRange: AgeRange;
  personality: AtlasPersonality;
  levelName: string;
  levelNumber: number;
  totalXp: number;
  currentStreak: number;
  activeHabits: Array<{ title: string; difficulty: HabitDifficulty; trigger: string; category: HabitCategory }>;
  last7DaysCompletions: Array<{ dateKey: string; completedCount: number; totalHabits: number }>;
  recentWorkouts: Array<{ title: string; category: WorkoutCategory; durationMinutes: number; dateKey: string }>;
  activeSplit?: {
    name: string;
    todaySession: string;
    sessionsCompletedThisWeek: number;
    weeklyTarget: number;
  };
  rollingSummary: string;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressLabel: string;
}
