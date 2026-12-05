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

export type SubViewId = 'none' | 'habits' | 'levels' | 'settings' | 'xp_history';

export type SettingsSectionId = 'general' | 'atlas' | 'reminders_sound' | 'data';

export type SplitSource = 'manual' | 'atlas';

export interface BodyStats {
  heightCm: number;
  weightKg: number;
  restingHr?: number;
}

export interface WeightEntry {
  id: string;
  dateKey: string;
  weightKg: number;
  recordedAt: string;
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
  sessionMinutes?: number;
  diet?: string;
  healthCaution?: boolean;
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
  paused?: boolean;
  editedByAtlas?: boolean;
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
  isCustom?: boolean;
  editedByAtlas?: boolean;
  createdAt?: string;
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

export type AtlasToolName =
  | 'add_habit'
  | 'update_habit'
  | 'pause_habit'
  | 'resume_habit'
  | 'delete_habit'
  | 'create_workout'
  | 'update_workout'
  | 'delete_workout'
  | 'set_active_split'
  | 'create_custom_split'
  | 'update_custom_split'
  | 'move_training_day'
  | 'regenerate_plan'
  | 'update_profile'
  | 'update_setting'
  | 'set_reminder_time'
  | 'open_screen'
  | 'clear_chat'
  | 'undo_last_change'
  | 'log_daily_checkin'
  | 'create_goal_plan'
  | 'save_weekly_report';

export type SleepQuality = 'poor' | 'fair' | 'good' | 'great';
export type SorenessLevel = 'none' | 'mild' | 'moderate' | 'high';
export type WorkoutAdjustmentMode = 'push' | 'normal' | 'lighter' | 'recovery';

export interface DailyWorkoutAdjustment {
  mode: WorkoutAdjustmentMode;
  setMultiplier: number; // e.g., 1.0, 0.7, 0.5
  maxSetsPerExercise: number | null;
  extraRestSeconds: number;
  headline: string;
  guidance: string;
  atlasSummary: string;
}

export interface DailyCheckIn {
  id: string;
  dateKey: string;
  sleepQuality: SleepQuality;
  sleepHours: number;
  soreness: SorenessLevel;
  notes?: string;
  recordedAt: string;
  adjustment: DailyWorkoutAdjustment;
}

export type GoalPlanCategory =
  | 'weight_loss'
  | 'muscle_gain'
  | 'strength'
  | 'endurance'
  | 'consistency';

export interface GoalCheckpoint {
  id: string;
  weekNumber: number; // 3, 6, 9, 12
  targetDateKey: string;
  title: string;
  targetWeightKg?: number;
  targetMetricLabel: string;
  completed: boolean;
  completedAt?: string;
}

export interface TwelveWeekGoalPlan {
  id: string;
  title: string;
  category: GoalPlanCategory;
  startDateKey: string;
  targetDateKey: string; // +84 days
  startWeightKg?: number;
  targetWeightDeltaKg?: number; // negative for loss, positive for gain
  targetWeightKg?: number;
  weeklyTargetSummary: string;
  checkpoints: GoalCheckpoint[];
  createdAt: string;
  updatedAt: string;
}

export interface ExercisePlateauSignal {
  exerciseId: string;
  exerciseName: string;
  sessionsStalled: number;
  lastTopWeightKg: number;
  lastReps: number;
  suggestion: string;
}

export interface WeeklyReport {
  id: string;
  weekStartKey: string;
  weekEndKey: string;
  generatedAt: string;
  summary: string;
  plateaus: string[];
  wins: string[];
  nextWeekFocus: string;
  suggestedAdjustment?: string;
  metrics: {
    workoutsCompleted: number;
    workoutsTarget: number;
    habitCompletionPct: number;
    avgSleepHours: number | null;
    weightDeltaKg: number | null;
  };
}

export interface AtlasDiffLine {
  kind: 'added' | 'removed' | 'changed';
  label: string;
  before?: string;
  after?: string;
}

export interface AtlasProposalItem {
  id: string;
  toolName: AtlasToolName;
  summary: string;
  args: Record<string, unknown>;
  diffs: AtlasDiffLine[];
  selected: boolean;
  editableKind?: 'habit' | 'workout' | 'split';
  warnings?: string[];
  destructiveTargets?: string[];
}

export type AtlasProposalStatus = 'pending' | 'applied' | 'cancelled' | 'expired' | 'failed';

export interface AtlasProposalCard {
  id: string;
  title: string;
  items: AtlasProposalItem[];
  status: AtlasProposalStatus;
  isDestructiveBulk?: boolean;
  warnings?: string[];
  appliedChangeLogId?: string;
  errorMessage?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'atlas';
  content: string;
  timestamp: string;
  status?: 'sent' | 'failed';
  errorMessage?: string;
  retryPrompt?: string;
  proposal?: AtlasProposalCard;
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
  editedByAtlas?: boolean;
}

export interface Session {
  id: string;
  name: string;
  style: RepSchemeStyle;
  muscleGroups: MuscleGroup[];
  customExercises?: SessionExerciseSpec[];
  editedByAtlas?: boolean;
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
  baseSplitId?: string;
  source?: SplitSource;
  whyItWorks?: string;
  editedByAtlas?: boolean;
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

export interface AtlasContextHabitSummary {
  id: string;
  title: string;
  difficulty: HabitDifficulty;
  trigger: string;
  category: HabitCategory;
  paused?: boolean;
}

export interface AtlasContextSplitSession {
  weekday: WeekdayId;
  sessionId: string;
  sessionName: string;
  isRest: boolean;
  muscleGroups: MuscleGroup[];
  exercises: Array<{ index: number; exerciseId: string; name: string }>;
}

export interface AtlasContextBlock {
  name: string;
  goal: FitnessGoal;
  experience: ExperienceLevel;
  daysPerWeek: number;
  equipment: EquipmentAccess;
  injuriesOrLimits: string;
  ageRange: AgeRange;
  healthCaution?: boolean;
  bodyStats?: BodyStats;
  units?: UnitSystem;
  sessionMinutes?: number;
  diet?: string;
  personality: AtlasPersonality;
  allowAtlasEdits?: boolean;
  levelName: string;
  levelNumber: number;
  totalXp: number;
  currentStreak: number;
  activeHabits: AtlasContextHabitSummary[];
  pausedHabits?: AtlasContextHabitSummary[];
  last7DaysCompletions: Array<{ dateKey: string; completedCount: number; totalHabits: number }>;
  recentWorkouts: Array<{ title: string; category: WorkoutCategory; durationMinutes: number; dateKey: string }>;
  customWorkouts?: Array<{
    id: string;
    title: string;
    category: WorkoutCategory;
    durationMinutes: number;
    difficulty: ExperienceLevel;
    exercises: Array<{ name: string; sets: number; reps: string; restSeconds: number }>;
  }>;
  activeSplit?: {
    id: string;
    name: string;
    isCustom: boolean;
    todaySession: string;
    sessionsCompletedThisWeek: number;
    weeklyTarget: number;
    schedule: AtlasContextSplitSession[];
  };
  focusedSplit?: {
    id: string;
    baseSplitId?: string;
    name: string;
    daysPerWeek: number;
    isCustom: boolean;
    schedule: AtlasContextSplitSession[];
  };
  customSplits?: Array<{ id: string; name: string; daysPerWeek: number }>;
  todayCheckIn?: {
    dateKey: string;
    sleepQuality: SleepQuality;
    sleepHours: number;
    soreness: SorenessLevel;
    adjustmentMode: WorkoutAdjustmentMode;
    adjustmentHeadline: string;
  } | null;
  goalPlan?: {
    title: string;
    category: GoalPlanCategory;
    currentWeek: number;
    startWeightKg?: number;
    currentWeightKg?: number;
    targetWeightKg?: number;
    nextCheckpoint?: { weekNumber: number; title: string; targetMetricLabel: string; completed: boolean };
    completedCheckpoints: number;
    totalCheckpoints: number;
  } | null;
  weeklyAnalysis?: {
    weekStartKey: string;
    weekEndKey: string;
    workoutsCompleted: number;
    workoutsTarget: number;
    habitCompletionPct: number;
    avgSleepHours: number | null;
    weightDeltaKg: number | null;
    plateaus: ExercisePlateauSignal[];
    wins: string[];
  };
  latestWeeklyReport?: {
    weekStartKey: string;
    nextWeekFocus: string;
    summary: string;
  } | null;
  rollingSummary: string;
}

export interface AtlasUndoSnapshot {
  habits?: Habit[];
  customWorkouts?: Workout[];
  activeSplitId?: string | null;
  customSplits?: CustomSplit[];
  splitStartDateKey?: string | null;
  weekdaySelectionBySplit?: Record<string, WeekdayId[]>;
  weeklyOverrides?: Record<
    string,
    Partial<
      Record<
        WeekdayId,
        {
          action: 'skipped' | 'swapped_from' | 'swapped_to';
          targetSession?: Session | null;
          targetWeekday?: WeekdayId;
        }
      >
    >
  >;
  exerciseSwaps?: Record<string, string>;
  profile?: UserProfile;
  soundEffectsEnabled?: boolean;
  reduceMotion?: boolean;
  activeTab?: TabId;
  activeSubView?: SubViewId;
  dailyCheckIns?: DailyCheckIn[];
  goalPlan?: TwelveWeekGoalPlan | null;
  weeklyReports?: WeeklyReport[];
}

export interface AtlasChangeLogEntry {
  id: string;
  timestamp: string;
  title: string;
  summary: string;
  toolNames: AtlasToolName[];
  status: 'applied' | 'undone' | 'partial';
  snapshot: AtlasUndoSnapshot;
  undoneAt?: string;
}

export interface AppSnapshotForAtlas {
  profile: UserProfile;
  habits: Habit[];
  customWorkouts: Workout[];
  activeSplitId: string | null;
  customSplits: CustomSplit[];
  weekdaySelectionBySplit: Record<string, WeekdayId[]>;
  exerciseSwaps: Record<string, string>;
  soundEffectsEnabled: boolean;
  reduceMotion: boolean;
  activeSplitSchedule?: AtlasContextSplitSession[];
  focusedSplitId?: string | null;
  focusedSplitSchedule?: AtlasContextSplitSession[];
  todayCheckIn?: DailyCheckIn | null;
  goalPlan?: TwelveWeekGoalPlan | null;
  weeklyReports?: WeeklyReport[];
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressLabel: string;
}
