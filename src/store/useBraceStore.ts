import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { buildMilestoneCongratulation } from '../atlas/systemPrompt';
import { createSampleDataset } from '../data/seedData';
import { TRAINING_SPLITS } from '../data/splits';
import { atlasService } from '../services/atlasService';
import { habitService } from '../services/habitService';
import { notificationService } from '../services/notificationService';
import { soundService } from '../services/soundService';
import { appendWeightHistory } from '../utils/bodyStats';
import {
  buildSessionExercises,
  computeTotalVolume,
  findSplitById,
  getCompletedSessionsThisWeek,
  getLocalWeekStartKey,
  recommendSplitForProfile,
  resolveActiveWeekDays,
  type WeeklyOverridesMap,
} from '../services/splitService';
import type {
  AppSnapshotForAtlas,
  AtlasChangeLogEntry,
  AtlasContextBlock,
  AtlasContextSplitSession,
  AtlasPersonality,
  AtlasProposalCard,
  AtlasToolName,
  AtlasUndoSnapshot,
  ChatMessage,
  CustomSplit,
  DailyCheckIn,
  EquipmentAccess,
  ExerciseWorkoutLog,
  ExperienceLevel,
  FitnessGoal,
  GoalPlanCategory,
  Habit,
  HabitCategory,
  HabitCompletionRecord,
  HabitDifficulty,
  LevelDefinition,
  MuscleGroup,
  ReminderSettings,
  Session,
  SettingsSectionId,
  SleepQuality,
  SorenessLevel,
  Split,
  SubViewId,
  TabId,
  TwelveWeekGoalPlan,
  UnitSystem,
  UserProfile,
  WeekdayId,
  WeeklyReport,
  WeightEntry,
  Workout,
  WorkoutAdjustmentMode,
  WorkoutCategory,
  WorkoutExercise,
  WorkoutLog,
  WorkoutSessionRecord,
  XpEvent,
} from '../types/brace';
import {
  analyzeWeeklyTrainingAndPlateaus,
  buildTwelveWeekGoalPlan,
  computeDailyWorkoutAdjustment,
  DEFAULT_SLEEP_HOURS_BY_QUALITY,
} from '../utils/atlasCoaching';
import {
  buildEditedCustomSplitFromAtlas,
  clearAllSplitEditorDrafts,
  clearSplitEditorDraft,
  getSplitWhyItWorks,
} from '../utils/splitMetadata';
import {
  BRACE_STORAGE_KEY,
  BRACE_STORE_VERSION,
  consumeUrlResetFlag,
  migratePersistedBraceState,
} from '../utils/storeMigration';
import {
  computeHabitStreak,
  detectLevelUp,
  evaluateHabitCompletionXp,
  evaluateWorkoutXp,
  getLocalDateKey,
  sumXpEvents,
} from '../utils/xp';

export interface FloatingXpItem {
  id: string;
  amount: number;
  label: string;
}

export interface LevelUpCelebration {
  newLevel: LevelDefinition;
  atlasMessage: string;
  xpEarned: number;
}

const CHANGE_LOG_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const CHANGE_LOG_MAX_ENTRIES = 20;

function pruneChangeLog(entries: AtlasChangeLogEntry[]): AtlasChangeLogEntry[] {
  const cutoff = Date.now() - CHANGE_LOG_RETENTION_MS;
  return entries
    .filter((entry) => {
      const ts = Date.parse(entry.timestamp);
      return Number.isNaN(ts) || ts >= cutoff;
    })
    .slice(0, CHANGE_LOG_MAX_ENTRIES);
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export interface BraceState {
  activeTab: TabId;
  activeSubView: SubViewId;
  xpHistoryReturnTo: 'profile' | 'settings';
  settingsFocusSection: SettingsSectionId | null;
  profileFocusTarget: 'streak' | null;
  workoutsSegment: 'splits' | 'library';
  workoutsDayFilter: 'all' | 3 | 4 | 5 | 6;
  splitDetailId: string | null;
  editingSplitState: {
    split: CustomSplit;
    fromAtlasProposal?: { messageId: string; splitId: string };
  } | null;
  atlasSplitSheetOpen: boolean;
  builderModalState: { open: boolean; editing: CustomSplit | null };
  splitChatMessagesBySplitId: Record<string, ChatMessage[]>;
  splitAtlasTyping: boolean;
  splitStreamingReply: string;
  activeWorkoutId: string | null;
  activeSplitSession: {
    splitId: string;
    weekday: WeekdayId;
    session: Session;
  } | null;
  lastCompletedSummary: {
    workoutTitle: string;
    durationSeconds: number;
    xpEarned: number;
    totalVolume?: number;
    cappedReason?: string;
    leveledUpTo: LevelDefinition | null;
  } | null;

  profile: UserProfile;
  habits: Habit[];
  completions: HabitCompletionRecord[];
  workoutSessions: WorkoutSessionRecord[];
  workoutLogs: WorkoutLog[];
  xpEvents: XpEvent[];
  chatMessages: ChatMessage[];
  atlasTyping: boolean;
  streamingReply: string;
  atlasDraftPrefill: string | null;

  // Atlas editing & history
  allowAtlasEdits: boolean;
  customWorkouts: Workout[];
  atlasChangeLog: AtlasChangeLogEntry[];
  hasShownAtlasUndoTip: boolean;

  // Training Splits
  activeSplitId: string | null;
  customSplits: CustomSplit[];
  splitStartDateKey: string | null;
  weekdaySelectionBySplit: Record<string, WeekdayId[]>;
  weeklyOverrides: WeeklyOverridesMap;
  exerciseSwaps: Record<string, string>;

  floatingXpQueue: FloatingXpItem[];
  pendingLevelUp: LevelUpCelebration | null;

  soundEffectsEnabled: boolean;
  reduceMotion: boolean;
  badgeRotateHintSeen: boolean;
  weightHistory: WeightEntry[];
  editingOnboarding: boolean;

  // Coaching Check-in, 12-Week Goal Plan & Weekly Report
  dailyCheckIns: DailyCheckIn[];
  goalPlan: TwelveWeekGoalPlan | null;
  weeklyReports: WeeklyReport[];

  // Navigation
  setActiveTab: (tab: TabId) => void;
  setActiveSubView: (view: SubViewId) => void;
  openSettings: (section?: SettingsSectionId) => void;
  openXpHistory: (returnTo?: 'profile' | 'settings') => void;
  openProfileStreak: () => void;
  clearProfileFocusTarget: () => void;
  clearSettingsFocusSection: () => void;
  goBackProfileSubView: () => void;
  setWorkoutsSegment: (segment: 'splits' | 'library') => void;
  setWorkoutsDayFilter: (filter: 'all' | 3 | 4 | 5 | 6) => void;
  openSplitDetail: (splitId: string) => void;
  closeSplitDetail: () => void;
  openSplitEditor: (
    split: CustomSplit,
    fromAtlasProposal?: { messageId: string; splitId: string }
  ) => void;
  closeSplitEditor: () => void;
  setAtlasSplitSheetOpen: (open: boolean) => void;
  openSplitBuilder: (editing?: CustomSplit | null) => void;
  closeSplitBuilder: () => void;
  startWorkout: (workoutId: string) => void;
  startSplitSession: (splitId: string, weekday: WeekdayId, session: Session) => void;
  exitWorkout: () => void;
  clearWorkoutSummary: () => void;
  setAtlasDraftPrefill: (text: string | null) => void;

  // Onboarding & Sample data
  completeOnboarding: (
    input: Omit<
      UserProfile,
      | 'onboardingCompleted'
      | 'createdAt'
      | 'reminders'
      | 'units'
      | 'atlasPersonality'
      | 'weeklyWorkoutTarget'
    > & {
      units?: UnitSystem;
      atlasPersonality?: AtlasPersonality;
    }
  ) => void;
  startEditingOnboarding: () => void;
  cancelEditingOnboarding: () => void;
  saveEditedOnboardingAnswers: (
    input: Omit<
      UserProfile,
      | 'onboardingCompleted'
      | 'createdAt'
      | 'reminders'
      | 'atlasPersonality'
      | 'weeklyWorkoutTarget'
    > & {
      atlasPersonality?: AtlasPersonality;
    }
  ) => void;
  loadSampleProfile: () => void;

  // Habits
  toggleHabitToday: (habitId: string) => void;
  addHabit: (input: {
    title: string;
    category: HabitCategory;
    difficulty: HabitDifficulty;
    trigger: string;
    source?: 'atlas' | 'custom';
    accepted?: boolean;
    editedByAtlas?: boolean;
  }) => void;
  updateHabit: (
    habitId: string,
    patch: Partial<
      Pick<Habit, 'title' | 'category' | 'difficulty' | 'trigger' | 'accepted' | 'paused' | 'editedByAtlas'>
    >
  ) => void;
  deleteHabit: (habitId: string) => void;

  // Custom workouts
  addCustomWorkout: (workout: Workout) => void;
  updateCustomWorkout: (workoutId: string, patch: Partial<Workout>) => void;
  deleteCustomWorkout: (workoutId: string) => void;

  // Workouts
  completeWorkoutSession: (params: {
    workout: Workout;
    durationSeconds: number;
    completedSets: number;
    totalSets: number;
  }) => void;
  completeSplitSession: (params: {
    splitId: string;
    weekday: WeekdayId;
    session: Session;
    durationSeconds: number;
    exercisesLog: ExerciseWorkoutLog[];
  }) => void;

  // Training Splits
  activateSplit: (splitId: string, chosenWeekdays?: WeekdayId[]) => void;
  setSplitWeekdays: (splitId: string, weekdays: WeekdayId[]) => void;
  skipSplitDay: (weekday: WeekdayId) => void;
  swapSplitDay: (fromWeekday: WeekdayId, toWeekday: WeekdayId, session: Session) => void;
  swapSessionExercise: (sessionId: string, exerciseIndex: number, newExerciseId: string) => void;
  saveCustomSplit: (split: CustomSplit, activateNow?: boolean) => void;
  duplicateCustomSplit: (splitId: string) => CustomSplit | null;
  deleteCustomSplit: (splitId: string) => void;
  resetSplitToOriginal: (splitId: string) => void;

  // Atlas Chat & Tool Proposals
  sendAtlasMessage: (content: string) => Promise<void>;
  retryAtlasMessage: (failedMessageId: string) => Promise<void>;
  clearChat: () => void;
  setAllowAtlasEdits: (enabled: boolean) => void;
  toggleProposalItemSelection: (messageId: string, itemId: string) => void;
  updateProposalItemArgs: (
    messageId: string,
    itemId: string,
    nextArgs: Record<string, unknown>,
    nextSummary?: string,
    nextDiffs?: AtlasProposalCard['items'][number]['diffs']
  ) => void;
  applyAtlasProposal: (messageId: string) => Promise<void>;
  cancelAtlasProposal: (messageId: string) => void;
  undoAtlasChange: (changeId: string, announceInChat?: boolean) => void;

  // Scoped Split Edit with Atlas sheet actions
  sendSplitAtlasMessage: (splitId: string, content: string) => Promise<void>;
  retrySplitAtlasMessage: (splitId: string, failedMessageId: string) => Promise<void>;
  toggleSplitProposalItemSelection: (splitId: string, messageId: string, itemId: string) => void;
  applySplitAtlasProposal: (splitId: string, messageId: string) => Promise<void>;
  cancelSplitAtlasProposal: (splitId: string, messageId: string) => void;
  markSplitProposalAppliedManually: (splitId: string, messageId: string) => void;

  // Profile & Settings
  updateProfilePatch: (patch: Partial<UserProfile>) => void;
  logWeightUpdate: (weightKg: number) => void;
  setUnits: (units: UnitSystem) => void;
  setAtlasPersonality: (personality: AtlasPersonality) => void;
  updateReminders: (patch: Partial<ReminderSettings>) => void;
  setSoundEffectsEnabled: (enabled: boolean) => void;
  setReduceMotion: (enabled: boolean) => void;
  markBadgeRotateHintSeen: () => void;
  resetAllData: () => void;

  // Coaching Check-in, 12-Week Goal Plan & Weekly Report
  submitDailyCheckIn: (input: {
    sleepQuality: SleepQuality;
    sleepHours?: number;
    soreness: SorenessLevel;
    notes?: string;
    overrideMode?: WorkoutAdjustmentMode;
  }) => DailyCheckIn;
  setGoalPlan: (plan: TwelveWeekGoalPlan) => void;
  clearGoalPlan: () => void;
  saveWeeklyReport: (input: {
    summary: string;
    plateaus: string[];
    wins: string[];
    nextWeekFocus: string;
    suggestedAdjustment?: string;
  }) => WeeklyReport;

  // Celebrations
  dismissFloatingXp: (id: string) => void;
  dismissLevelUp: () => void;
}

const DEFAULT_EMPTY_PROFILE: UserProfile = {
  name: '',
  goal: 'build_muscle',
  experience: 'beginner',
  daysPerWeek: 3,
  equipment: 'bodyweight',
  injuriesOrLimits: '',
  ageRange: '18_29',
  bodyStats: { heightCm: 175, weightKg: 72, restingHr: 60 },
  units: 'metric',
  atlasPersonality: 'Balanced',
  reminders: {
    enabled: true,
    habitReminderTime: '08:00',
    streakAtRiskTime: '20:30',
    levelUpAlerts: true,
  },
  onboardingCompleted: false,
  weeklyWorkoutTarget: 3,
  createdAt: new Date().toISOString(),
  healthCaution: false,
};

function getInitialHydration(): Pick<
  BraceState,
  | 'profile'
  | 'habits'
  | 'completions'
  | 'workoutSessions'
  | 'workoutLogs'
  | 'xpEvents'
  | 'chatMessages'
  | 'activeSplitId'
  | 'weightHistory'
> {
  consumeUrlResetFlag();

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  if (autostart) {
    const sample = createSampleDataset();
    return {
      profile: sample.profile,
      habits: sample.habits,
      completions: sample.completions,
      workoutSessions: sample.workoutSessions,
      workoutLogs: [],
      xpEvents: sample.xpEvents,
      chatMessages: sample.chatMessages,
      activeSplitId: recommendSplitForProfile(sample.profile, TRAINING_SPLITS).id,
      weightHistory: [
        {
          id: 'wt_seed_1',
          dateKey: getLocalDateKey(),
          weightKg: sample.profile.bodyStats.weightKg,
          recordedAt: new Date().toISOString(),
        },
      ],
    };
  }

  return {
    profile: DEFAULT_EMPTY_PROFILE,
    habits: [],
    completions: [],
    workoutSessions: [],
    workoutLogs: [],
    xpEvents: [],
    chatMessages: [],
    activeSplitId: null,
    weightHistory: [],
  };
}

function buildSplitScheduleForAtlas(
  state: Pick<
    BraceState,
    | 'activeSplitId'
    | 'customSplits'
    | 'weekdaySelectionBySplit'
    | 'weeklyOverrides'
    | 'workoutLogs'
    | 'splitStartDateKey'
    | 'profile'
    | 'exerciseSwaps'
  >,
  todayKey: string
): { activeSplitObj?: Split; schedule: AtlasContextSplitSession[] } {
  const activeSplitObj = findSplitById(state.activeSplitId, state.customSplits);
  if (!activeSplitObj) return { activeSplitObj: undefined, schedule: [] };

  const resolvedDays = resolveActiveWeekDays({
    split: activeSplitObj,
    todayKey,
    chosenWeekdays: state.weekdaySelectionBySplit[activeSplitObj.id],
    weeklyOverrides: state.weeklyOverrides,
    workoutLogs: state.workoutLogs,
    splitStartDateKey: state.splitStartDateKey,
  });

  const schedule: AtlasContextSplitSession[] = resolvedDays.map((d) => {
    if (d.isRest || !d.session) {
      return {
        weekday: d.weekday,
        sessionId: '',
        sessionName: 'Rest',
        isRest: true,
        muscleGroups: [],
        exercises: [],
      };
    }
    const resolvedExercises = buildSessionExercises({
      session: d.session,
      profile: state.profile,
      exerciseSwaps: state.exerciseSwaps,
    });
    return {
      weekday: d.weekday,
      sessionId: d.session.id,
      sessionName: d.session.name,
      isRest: false,
      muscleGroups: d.session.muscleGroups,
      exercises: resolvedExercises.map((ex, idx) => ({
        index: idx,
        exerciseId: ex.exercise.id,
        name: ex.exercise.name,
      })),
    };
  });

  return { activeSplitObj, schedule };
}

function buildFocusedSplitForAtlas(
  state: Pick<BraceState, 'customSplits' | 'profile' | 'exerciseSwaps'>,
  splitId: string
): {
  focusedSplit: NonNullable<AtlasContextBlock['focusedSplit']> | undefined;
  focusedSplitSchedule: AtlasContextSplitSession[];
} {
  const targetSplit = findSplitById(splitId, state.customSplits);
  if (!targetSplit) {
    return { focusedSplit: undefined, focusedSplitSchedule: [] };
  }
  const schedule: AtlasContextSplitSession[] = targetSplit.schedule.map((d) => {
    if (d.isRest || !d.session) {
      return {
        weekday: d.weekday,
        sessionId: '',
        sessionName: 'Rest',
        isRest: true,
        muscleGroups: [],
        exercises: [],
      };
    }
    const resolvedExercises = buildSessionExercises({
      session: d.session,
      profile: state.profile,
      exerciseSwaps: state.exerciseSwaps,
    });
    return {
      weekday: d.weekday,
      sessionId: d.session.id,
      sessionName: d.session.name,
      isRest: false,
      muscleGroups: d.session.muscleGroups,
      exercises: resolvedExercises.map((ex, idx) => ({
        index: idx,
        exerciseId: ex.exercise.id,
        name: ex.exercise.name,
      })),
    };
  });

  const cs = targetSplit as Partial<CustomSplit>;
  return {
    focusedSplit: {
      id: targetSplit.id,
      baseSplitId: cs.baseSplitId,
      name: targetSplit.name,
      daysPerWeek: targetSplit.daysPerWeek,
      isCustom: Boolean(targetSplit.isCustom),
      schedule,
    },
    focusedSplitSchedule: schedule,
  };
}

function buildAtlasSnapshot(
  state: BraceState,
  todayKey: string,
  focusedSplitId?: string | null
): AppSnapshotForAtlas {
  const { schedule } = buildSplitScheduleForAtlas(state, todayKey);
  const focused = focusedSplitId
    ? buildFocusedSplitForAtlas(state, focusedSplitId)
    : { focusedSplit: undefined, focusedSplitSchedule: undefined };
  const todayCheckIn = state.dailyCheckIns.find((c) => c.dateKey === todayKey) ?? null;

  return {
    profile: state.profile,
    habits: state.habits,
    customWorkouts: state.customWorkouts,
    activeSplitId: state.activeSplitId,
    customSplits: state.customSplits,
    weekdaySelectionBySplit: state.weekdaySelectionBySplit,
    exerciseSwaps: state.exerciseSwaps,
    soundEffectsEnabled: state.soundEffectsEnabled,
    reduceMotion: state.reduceMotion,
    activeSplitSchedule: schedule,
    todayCheckIn,
    goalPlan: state.goalPlan,
    weeklyReports: state.weeklyReports.slice(0, 4),
    ...(focusedSplitId
      ? {
          focusedSplitId,
          focusedSplitSchedule: focused.focusedSplitSchedule,
        }
      : {}),
  };
}

function buildAtlasContextAndSnapshot(
  state: BraceState,
  historyForSummary: ChatMessage[],
  focusedSplitId?: string | null
): { contextBlock: AtlasContextBlock; appSnapshot: AppSnapshotForAtlas } {
  const todayKey = getLocalDateKey();
  const totalXp = sumXpEvents(state.xpEvents);
  const streak = computeHabitStreak(state.completions, state.habits);
  const { activeSplitObj, schedule } = buildSplitScheduleForAtlas(state, todayKey);
  const focused = focusedSplitId
    ? buildFocusedSplitForAtlas(state, focusedSplitId)
    : { focusedSplit: undefined };

  let activeSplitSummary;
  if (activeSplitObj) {
    const resolvedDays = resolveActiveWeekDays({
      split: activeSplitObj,
      todayKey,
      chosenWeekdays: state.weekdaySelectionBySplit[activeSplitObj.id],
      weeklyOverrides: state.weeklyOverrides,
      workoutLogs: state.workoutLogs,
      splitStartDateKey: state.splitStartDateKey,
    });
    const todayDay = resolvedDays.find((d) => d.isToday);
    activeSplitSummary = {
      id: activeSplitObj.id,
      name: activeSplitObj.name,
      isCustom: Boolean(activeSplitObj.isCustom),
      todaySession:
        todayDay && !todayDay.isRest && todayDay.session ? todayDay.session.name : 'Rest day',
      sessionsCompletedThisWeek: getCompletedSessionsThisWeek(state.workoutLogs, todayKey),
      weeklyTarget: activeSplitObj.daysPerWeek,
      schedule,
    };
  }

  const contextBlock = atlasService.buildContextBlock({
    profile: state.profile,
    totalXp,
    currentStreak: streak,
    habits: state.habits,
    completions: state.completions,
    workoutSessions: state.workoutSessions,
    workoutLogs: state.workoutLogs,
    dailyCheckIns: state.dailyCheckIns,
    goalPlan: state.goalPlan,
    weeklyReports: state.weeklyReports,
    weightHistory: state.weightHistory,
    fullHistory: historyForSummary,
    activeSplit: activeSplitSummary,
    focusedSplit: focused.focusedSplit,
    customSplits: state.customSplits.map((s) => ({
      id: s.id,
      name: s.name,
      daysPerWeek: s.daysPerWeek,
    })),
    customWorkouts: state.customWorkouts.map((w) => ({
      id: w.id,
      title: w.title,
      category: w.category,
      durationMinutes: w.durationMinutes,
      difficulty: w.difficulty,
      exercises: w.exercises.map((e) => ({
        name: e.name,
        sets: e.sets,
        reps: e.reps,
        restSeconds: e.restSeconds,
      })),
    })),
    allowAtlasEdits: state.allowAtlasEdits,
    todayKey,
  });

  const appSnapshot = buildAtlasSnapshot(state, todayKey, focusedSplitId);
  return { contextBlock, appSnapshot };
}

const initialSeed = getInitialHydration();

export const useBraceStore = create<BraceState>()(
  persist(
    (set, get) => ({
      activeTab: 'home',
      activeSubView: 'none',
      xpHistoryReturnTo: 'profile',
      settingsFocusSection: null,
      profileFocusTarget: null,
      workoutsSegment: 'splits',
      workoutsDayFilter: 'all',
      splitDetailId: null,
      editingSplitState: null,
      atlasSplitSheetOpen: false,
      builderModalState: { open: false, editing: null },
      splitChatMessagesBySplitId: {},
      splitAtlasTyping: false,
      splitStreamingReply: '',
      activeWorkoutId: null,
      activeSplitSession: null,
      lastCompletedSummary: null,
      atlasTyping: false,
      streamingReply: '',
      atlasDraftPrefill: null,
      allowAtlasEdits: true,
      customWorkouts: [],
      atlasChangeLog: [],
      hasShownAtlasUndoTip: false,
      customSplits: [],
      splitStartDateKey: null,
      weekdaySelectionBySplit: {},
      weeklyOverrides: {},
      exerciseSwaps: {},
      floatingXpQueue: [],
      pendingLevelUp: null,
      soundEffectsEnabled: true,
      reduceMotion: false,
      badgeRotateHintSeen: false,
      editingOnboarding: false,
      dailyCheckIns: [],
      goalPlan: null,
      weeklyReports: [],

      ...initialSeed,

      setActiveTab: (tab) =>
        set((s) => ({
          activeTab: tab,
          activeSubView: 'none',
          settingsFocusSection: null,
          profileFocusTarget: null,
          ...(tab === 'workouts'
            ? {
                splitDetailId: null,
                editingSplitState: null,
                atlasSplitSheetOpen: false,
                builderModalState: { open: false, editing: null },
                activeWorkoutId: null,
                activeSplitSession: null,
              }
            : {
                atlasSplitSheetOpen: false,
              }),
          xpHistoryReturnTo: tab === 'profile' ? 'profile' : s.xpHistoryReturnTo,
        })),
      setActiveSubView: (view) => set({ activeSubView: view }),
      openSettings: (section) =>
        set({
          activeTab: 'profile',
          activeSubView: 'settings',
          settingsFocusSection: section ?? null,
          profileFocusTarget: null,
          atlasSplitSheetOpen: false,
          editingSplitState: null,
        }),
      openXpHistory: (returnTo) =>
        set((s) => ({
          activeTab: 'profile',
          activeSubView: 'xp_history',
          xpHistoryReturnTo: returnTo ?? (s.activeSubView === 'settings' ? 'settings' : 'profile'),
          settingsFocusSection: null,
          profileFocusTarget: null,
        })),
      openProfileStreak: () =>
        set({
          activeTab: 'profile',
          activeSubView: 'none',
          profileFocusTarget: 'streak',
          settingsFocusSection: null,
        }),
      clearProfileFocusTarget: () => set({ profileFocusTarget: null }),
      clearSettingsFocusSection: () => set({ settingsFocusSection: null }),
      goBackProfileSubView: () =>
        set((s) => {
          if (s.activeSubView === 'xp_history') {
            return {
              activeSubView: s.xpHistoryReturnTo === 'settings' ? 'settings' : 'none',
            };
          }
          return { activeSubView: 'none', settingsFocusSection: null };
        }),
      setWorkoutsSegment: (segment) =>
        set({
          workoutsSegment: segment,
          splitDetailId: null,
          editingSplitState: null,
          atlasSplitSheetOpen: false,
        }),
      setWorkoutsDayFilter: (filter) => set({ workoutsDayFilter: filter }),
      openSplitDetail: (splitId) =>
        set({
          activeTab: 'workouts',
          activeSubView: 'none',
          workoutsSegment: 'splits',
          splitDetailId: splitId,
          editingSplitState: null,
          atlasSplitSheetOpen: false,
          builderModalState: { open: false, editing: null },
        }),
      closeSplitDetail: () =>
        set({
          splitDetailId: null,
          editingSplitState: null,
          atlasSplitSheetOpen: false,
        }),
      openSplitEditor: (split, fromAtlasProposal) =>
        set({
          editingSplitState: { split, fromAtlasProposal },
          atlasSplitSheetOpen: false,
        }),
      closeSplitEditor: () => set({ editingSplitState: null }),
      setAtlasSplitSheetOpen: (open) => set({ atlasSplitSheetOpen: open }),
      openSplitBuilder: (editing) =>
        set({
          builderModalState: { open: true, editing: editing ?? null },
          atlasSplitSheetOpen: false,
        }),
      closeSplitBuilder: () => set({ builderModalState: { open: false, editing: null } }),
      startWorkout: (workoutId) =>
        set({ activeWorkoutId: workoutId, activeSplitSession: null, lastCompletedSummary: null }),
      startSplitSession: (splitId, weekday, session) =>
        set({
          activeWorkoutId: null,
          activeSplitSession: { splitId, weekday, session: deepClone(session) },
          lastCompletedSummary: null,
        }),
      exitWorkout: () => set({ activeWorkoutId: null, activeSplitSession: null }),
      clearWorkoutSummary: () => set({ lastCompletedSummary: null }),
      setAtlasDraftPrefill: (text) => set({ atlasDraftPrefill: text }),

      completeOnboarding: (input) => {
        const nowIso = new Date().toISOString();
        const todayKey = getLocalDateKey();
        const currentUnits = input.units ?? get().profile.units ?? 'metric';
        const chosenPersonality: AtlasPersonality =
          input.atlasPersonality ?? get().profile.atlasPersonality ?? 'Balanced';
        const profile: UserProfile = {
          ...DEFAULT_EMPTY_PROFILE,
          ...input,
          units: currentUnits,
          atlasPersonality: chosenPersonality,
          weeklyWorkoutTarget: input.daysPerWeek,
          onboardingCompleted: true,
          createdAt: nowIso,
        };
        const generatedHabits = habitService.generateInitialHabits(profile);
        const goalLabel = profile.goal.replace(/_/g, ' ');
        const introContent =
          chosenPersonality === 'Tough'
            ? `Good to meet you, ${profile.name}. ${generatedHabits.length} daily habits are locked in for your ${goalLabel} goal. No excuses—what is your first move today?`
            : chosenPersonality === 'Gentle'
            ? `Welcome, ${profile.name}. I set up ${generatedHabits.length} steady, low-friction habits around your ${goalLabel} goal. How is your energy feeling today?`
            : `Good to meet you, ${profile.name}. I set up ${generatedHabits.length} daily habits tailored to your ${goalLabel} goal. How are you feeling about training today?`;
        const introMessage: ChatMessage = {
          id: `atlas_intro_${Date.now()}`,
          role: 'atlas',
          content: introContent,
          timestamp: nowIso,
          status: 'sent',
        };

        const recommended = recommendSplitForProfile(profile, TRAINING_SPLITS);
        notificationService.triggerHaptic('success');
        set({
          profile,
          habits: generatedHabits,
          completions: [],
          workoutSessions: [],
          workoutLogs: [],
          xpEvents: [],
          chatMessages: [introMessage],
          activeSplitId: recommended.id,
          splitStartDateKey: todayKey,
          weightHistory: appendWeightHistory([], {
            weightKg: profile.bodyStats.weightKg,
            dateKey: todayKey,
            recordedAt: nowIso,
          }),
          editingOnboarding: false,
          activeTab: 'home',
          activeSubView: 'none',
        });
      },

      startEditingOnboarding: () => set({ editingOnboarding: true }),

      cancelEditingOnboarding: () => set({ editingOnboarding: false }),

      saveEditedOnboardingAnswers: (input) => {
        const state = get();
        const nowIso = new Date().toISOString();
        const todayKey = getLocalDateKey();
        const prevWeight = state.profile.bodyStats.weightKg;
        const nextWeight = input.bodyStats.weightKg;
        const shouldAppendWeight =
          state.weightHistory.length === 0 || Math.abs(prevWeight - nextWeight) >= 0.05;

        const nextProfile: UserProfile = {
          ...state.profile,
          ...input,
          atlasPersonality: input.atlasPersonality ?? state.profile.atlasPersonality,
          weeklyWorkoutTarget: input.daysPerWeek,
          onboardingCompleted: true,
        };

        notificationService.triggerHaptic('success');
        set({
          profile: nextProfile,
          weightHistory: shouldAppendWeight
            ? appendWeightHistory(state.weightHistory, {
                weightKg: nextWeight,
                dateKey: todayKey,
                recordedAt: nowIso,
              })
            : state.weightHistory,
          editingOnboarding: false,
          activeTab: 'profile',
          activeSubView: 'none',
        });
      },

      loadSampleProfile: () => {
        const sample = createSampleDataset();
        const recommended = recommendSplitForProfile(sample.profile, TRAINING_SPLITS);
        notificationService.triggerHaptic('success');
        set({
          profile: sample.profile,
          habits: sample.habits,
          completions: sample.completions,
          workoutSessions: sample.workoutSessions,
          workoutLogs: [],
          xpEvents: sample.xpEvents,
          chatMessages: sample.chatMessages,
          activeSplitId: recommended.id,
          splitStartDateKey: null,
          weightHistory: [
            {
              id: `wt_sample_${Date.now()}`,
              dateKey: getLocalDateKey(),
              weightKg: sample.profile.bodyStats.weightKg,
              recordedAt: new Date().toISOString(),
            },
          ],
          editingOnboarding: false,
          activeTab: 'home',
          activeSubView: 'none',
        });
      },

      toggleHabitToday: (habitId) => {
        const state = get();
        const todayKey = getLocalDateKey();
        const nowIso = new Date().toISOString();
        const habit = state.habits.find((h) => h.id === habitId);
        if (!habit) return;

        const alreadyCompleted = state.completions.some(
          (c) => c.habitId === habitId && c.dateKey === todayKey
        );

        if (alreadyCompleted) {
          const updatedCompletions = state.completions.filter(
            (c) => !(c.habitId === habitId && c.dateKey === todayKey)
          );
          notificationService.triggerHaptic('light');
          set({ completions: updatedCompletions });
          return;
        }

        const streakBefore = computeHabitStreak(state.completions, state.habits, todayKey);
        const prevTotalXp = sumXpEvents(state.xpEvents);

        const updatedCompletions: HabitCompletionRecord[] = [
          ...state.completions,
          { habitId, dateKey: todayKey, completedAt: nowIso },
        ];

        const award = evaluateHabitCompletionXp({
          habit,
          allHabits: state.habits,
          completionsAfterToggle: updatedCompletions,
          existingEvents: state.xpEvents,
          dateKey: todayKey,
          nowIso,
          streakBefore,
        });

        const nextXpEvents = [...state.xpEvents, ...award.events];
        const nextTotalXp = prevTotalXp + award.totalAwarded;
        const leveledUp = detectLevelUp(prevTotalXp, nextTotalXp);

        notificationService.triggerHaptic(leveledUp ? 'levelUp' : 'success');
        soundService.play('habit');

        let updatedMessages = state.chatMessages;
        if (award.streakMilestoneReached) {
          const milestoneMsg: ChatMessage = {
            id: `atlas_streak_${award.streakMilestoneReached}_${Date.now()}`,
            role: 'atlas',
            content: buildMilestoneCongratulation({
              name: state.profile.name || 'Athlete',
              personality: state.profile.atlasPersonality,
              kind: 'streak',
              streakDays: award.streakMilestoneReached,
            }),
            timestamp: nowIso,
            status: 'sent',
          };
          updatedMessages = [...updatedMessages, milestoneMsg];
        }

        let pendingLevelUp = state.pendingLevelUp;
        if (leveledUp) {
          const atlasCongrats = buildMilestoneCongratulation({
            name: state.profile.name || 'Athlete',
            personality: state.profile.atlasPersonality,
            kind: 'level_up',
            levelName: leveledUp.name,
            levelNumber: leveledUp.level,
          });
          updatedMessages = [
            ...updatedMessages,
            {
              id: `atlas_lvl_${leveledUp.level}_${Date.now()}`,
              role: 'atlas',
              content: atlasCongrats,
              timestamp: nowIso,
              status: 'sent',
            },
          ];
          pendingLevelUp = {
            newLevel: leveledUp,
            atlasMessage: atlasCongrats,
            xpEarned: award.totalAwarded,
          };
        }

        const floatingXpQueue =
          award.totalAwarded > 0
            ? [
                ...state.floatingXpQueue,
                {
                  id: `float_${Date.now()}`,
                  amount: award.totalAwarded,
                  label: `+${award.totalAwarded} XP`,
                },
              ]
            : state.floatingXpQueue;

        set({
          completions: updatedCompletions,
          xpEvents: nextXpEvents,
          chatMessages: updatedMessages,
          floatingXpQueue,
          pendingLevelUp,
        });
      },

      addHabit: (input) => {
        const newHabit = habitService.createHabit(input);
        if (input.editedByAtlas) {
          newHabit.editedByAtlas = true;
        }
        notificationService.triggerHaptic('light');
        set((s) => ({ habits: [...s.habits, newHabit] }));
      },

      updateHabit: (habitId, patch) => {
        set((s) => ({
          habits: s.habits.map((h) => (h.id === habitId ? { ...h, ...patch } : h)),
        }));
      },

      deleteHabit: (habitId) => {
        notificationService.triggerHaptic('light');
        set((s) => ({
          habits: s.habits.filter((h) => h.id !== habitId),
        }));
      },

      addCustomWorkout: (workout) => {
        notificationService.triggerHaptic('light');
        set((s) => ({ customWorkouts: [...s.customWorkouts, workout] }));
      },

      updateCustomWorkout: (workoutId, patch) => {
        set((s) => ({
          customWorkouts: s.customWorkouts.map((w) =>
            w.id === workoutId ? { ...w, ...patch } : w
          ),
        }));
      },

      deleteCustomWorkout: (workoutId) => {
        notificationService.triggerHaptic('light');
        set((s) => ({
          customWorkouts: s.customWorkouts.filter((w) => w.id !== workoutId),
        }));
      },

      completeWorkoutSession: ({ workout, durationSeconds, completedSets, totalSets }) => {
        const state = get();
        const todayKey = getLocalDateKey();
        const nowIso = new Date().toISOString();
        const prevTotalXp = sumXpEvents(state.xpEvents);

        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
        const minDateKey = getLocalDateKey(sevenDaysAgo);
        const weeklyCountAfter =
          state.workoutSessions.filter((s) => s.dateKey >= minDateKey && s.dateKey <= todayKey)
            .length + 1;

        const award = evaluateWorkoutXp({
          workoutId: workout.id,
          workoutTitle: workout.title,
          durationSeconds,
          existingEvents: state.xpEvents,
          weeklyWorkoutCountAfter: weeklyCountAfter,
          weeklyWorkoutTarget: state.profile.weeklyWorkoutTarget,
          dateKey: todayKey,
          nowIso,
        });

        const sessionRecord: WorkoutSessionRecord = {
          id: `ws_${Date.now()}`,
          workoutId: workout.id,
          workoutTitle: workout.title,
          category: workout.category,
          durationSeconds,
          completedSets,
          totalSets,
          xpEarned: award.totalAwarded,
          dateKey: todayKey,
          completedAt: nowIso,
        };

        const nextXpEvents = [...state.xpEvents, ...award.events];
        const nextTotalXp = prevTotalXp + award.totalAwarded;
        const leveledUp = detectLevelUp(prevTotalXp, nextTotalXp);

        notificationService.triggerHaptic(leveledUp ? 'levelUp' : 'success');
        soundService.play('workout');

        let updatedMessages = state.chatMessages;
        let pendingLevelUp = state.pendingLevelUp;

        if (leveledUp) {
          const atlasCongrats = buildMilestoneCongratulation({
            name: state.profile.name || 'Athlete',
            personality: state.profile.atlasPersonality,
            kind: 'level_up',
            levelName: leveledUp.name,
            levelNumber: leveledUp.level,
          });
          updatedMessages = [
            ...updatedMessages,
            {
              id: `atlas_lvl_${leveledUp.level}_${Date.now()}`,
              role: 'atlas',
              content: atlasCongrats,
              timestamp: nowIso,
              status: 'sent',
            },
          ];
          pendingLevelUp = {
            newLevel: leveledUp,
            atlasMessage: atlasCongrats,
            xpEarned: award.totalAwarded,
          };
        }

        const floatingXpQueue =
          award.totalAwarded > 0
            ? [
                ...state.floatingXpQueue,
                {
                  id: `float_w_${Date.now()}`,
                  amount: award.totalAwarded,
                  label: `+${award.totalAwarded} XP`,
                },
              ]
            : state.floatingXpQueue;

        set({
          workoutSessions: [...state.workoutSessions, sessionRecord],
          xpEvents: nextXpEvents,
          chatMessages: updatedMessages,
          activeWorkoutId: null,
          lastCompletedSummary: {
            workoutTitle: workout.title,
            durationSeconds,
            xpEarned: award.totalAwarded,
            cappedReason: award.cappedReason,
            leveledUpTo: leveledUp,
          },
          floatingXpQueue,
          pendingLevelUp,
        });
      },

      completeSplitSession: ({ splitId, weekday, session, durationSeconds, exercisesLog }) => {
        const state = get();
        const todayKey = getLocalDateKey();
        const nowIso = new Date().toISOString();
        const prevTotalXp = sumXpEvents(state.xpEvents);

        const completedSets = exercisesLog.reduce(
          (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
          0
        );
        const totalSets = exercisesLog.reduce((acc, ex) => acc + ex.sets.length, 0);
        const totalVolume = computeTotalVolume(exercisesLog);

        const activeSplit = findSplitById(splitId, state.customSplits);
        const weeklyTarget = activeSplit?.daysPerWeek ?? state.profile.weeklyWorkoutTarget;
        const weekStartKey = getLocalWeekStartKey(todayKey);
        const weeklyCountAfter =
          state.workoutSessions.filter((s) => s.dateKey >= weekStartKey && s.dateKey <= todayKey)
            .length + 1;

        const award = evaluateWorkoutXp({
          workoutId: session.id,
          workoutTitle: session.name,
          durationSeconds,
          existingEvents: state.xpEvents,
          weeklyWorkoutCountAfter: weeklyCountAfter,
          weeklyWorkoutTarget: weeklyTarget,
          dateKey: todayKey,
          nowIso,
        });

        const sessionRecord: WorkoutSessionRecord = {
          id: `ws_${Date.now()}`,
          workoutId: session.id,
          workoutTitle: session.name,
          category: 'Strength',
          durationSeconds,
          completedSets,
          totalSets,
          xpEarned: award.totalAwarded,
          dateKey: todayKey,
          completedAt: nowIso,
        };

        const workoutLog: WorkoutLog = {
          id: `wl_${Date.now()}`,
          dateKey: todayKey,
          completedAt: nowIso,
          workoutId: session.id,
          workoutTitle: session.name,
          splitId,
          splitDayWeekday: weekday,
          durationSeconds,
          totalVolume,
          xpEarned: award.totalAwarded,
          exercises: exercisesLog,
        };

        const nextXpEvents = [...state.xpEvents, ...award.events];
        const nextTotalXp = prevTotalXp + award.totalAwarded;
        const leveledUp = detectLevelUp(prevTotalXp, nextTotalXp);

        notificationService.triggerHaptic(leveledUp ? 'levelUp' : 'success');
        soundService.play('workout');

        let updatedMessages = state.chatMessages;
        let pendingLevelUp = state.pendingLevelUp;

        if (leveledUp) {
          const atlasCongrats = buildMilestoneCongratulation({
            name: state.profile.name || 'Athlete',
            personality: state.profile.atlasPersonality,
            kind: 'level_up',
            levelName: leveledUp.name,
            levelNumber: leveledUp.level,
          });
          updatedMessages = [
            ...updatedMessages,
            {
              id: `atlas_lvl_${leveledUp.level}_${Date.now()}`,
              role: 'atlas',
              content: atlasCongrats,
              timestamp: nowIso,
              status: 'sent',
            },
          ];
          pendingLevelUp = {
            newLevel: leveledUp,
            atlasMessage: atlasCongrats,
            xpEarned: award.totalAwarded,
          };
        }

        const floatingXpQueue =
          award.totalAwarded > 0
            ? [
                ...state.floatingXpQueue,
                {
                  id: `float_sw_${Date.now()}`,
                  amount: award.totalAwarded,
                  label: `+${award.totalAwarded} XP`,
                },
              ]
            : state.floatingXpQueue;

        set({
          workoutSessions: [...state.workoutSessions, sessionRecord],
          workoutLogs: [...state.workoutLogs, workoutLog],
          xpEvents: nextXpEvents,
          chatMessages: updatedMessages,
          activeSplitSession: null,
          activeWorkoutId: null,
          lastCompletedSummary: {
            workoutTitle: session.name,
            durationSeconds,
            xpEarned: award.totalAwarded,
            totalVolume,
            cappedReason: award.cappedReason,
            leveledUpTo: leveledUp,
          },
          floatingXpQueue,
          pendingLevelUp,
        });
      },

      activateSplit: (splitId, chosenWeekdays) => {
        const state = get();
        const split = findSplitById(splitId, state.customSplits);
        if (!split) return;
        const todayKey = getLocalDateKey();
        const nextWeekdays =
          chosenWeekdays && chosenWeekdays.length === split.daysPerWeek
            ? { ...state.weekdaySelectionBySplit, [splitId]: chosenWeekdays }
            : state.weekdaySelectionBySplit;

        set({
          activeSplitId: splitId,
          splitStartDateKey: todayKey,
          weekdaySelectionBySplit: nextWeekdays,
          profile: {
            ...state.profile,
            weeklyWorkoutTarget: split.daysPerWeek,
          },
        });
      },

      setSplitWeekdays: (splitId, weekdays) => {
        set((s) => ({
          weekdaySelectionBySplit: {
            ...s.weekdaySelectionBySplit,
            [splitId]: weekdays,
          },
        }));
      },

      skipSplitDay: (weekday) => {
        const weekStartKey = getLocalWeekStartKey(getLocalDateKey());
        set((s) => ({
          weeklyOverrides: {
            ...s.weeklyOverrides,
            [weekStartKey]: {
              ...(s.weeklyOverrides[weekStartKey] ?? {}),
              [weekday]: { action: 'skipped' },
            },
          },
        }));
      },

      swapSplitDay: (fromWeekday, toWeekday, session) => {
        const weekStartKey = getLocalWeekStartKey(getLocalDateKey());
        set((s) => ({
          weeklyOverrides: {
            ...s.weeklyOverrides,
            [weekStartKey]: {
              ...(s.weeklyOverrides[weekStartKey] ?? {}),
              [fromWeekday]: { action: 'swapped_from', targetWeekday: toWeekday },
              [toWeekday]: { action: 'swapped_to', targetSession: session },
            },
          },
        }));
      },

      swapSessionExercise: (sessionId, exerciseIndex, newExerciseId) => {
        const key = `${sessionId}::${exerciseIndex}`;
        set((s) => ({
          exerciseSwaps: {
            ...s.exerciseSwaps,
            [key]: newExerciseId,
          },
        }));
      },

      saveCustomSplit: (customSplit, activateNow = true) => {
        const state = get();
        const exists = state.customSplits.some(
          (s) =>
            s.id === customSplit.id ||
            (customSplit.baseSplitId && s.baseSplitId === customSplit.baseSplitId)
        );
        const updatedList = exists
          ? state.customSplits.map((s) =>
              s.id === customSplit.id ||
              (customSplit.baseSplitId && s.baseSplitId === customSplit.baseSplitId)
                ? customSplit
                : s
            )
          : [...state.customSplits, customSplit];

        const editedSessionPrefixes = new Set(
          customSplit.schedule
            .filter((d) => !d.isRest && d.session && d.session.customExercises)
            .map((d) => `${d.session!.id}::`)
        );
        const cleanedSwaps: Record<string, string> = {};
        for (const [k, v] of Object.entries(state.exerciseSwaps)) {
          const shadowed = Array.from(editedSessionPrefixes).some((p) => k.startsWith(p));
          if (!shadowed) cleanedSwaps[k] = v;
        }

        const isActiveEdited =
          state.activeSplitId === customSplit.id ||
          (customSplit.baseSplitId && state.activeSplitId === customSplit.baseSplitId);

        set({
          customSplits: updatedList,
          exerciseSwaps: cleanedSwaps,
          ...(activateNow
            ? {
                activeSplitId: customSplit.id,
                splitStartDateKey: getLocalDateKey(),
                profile: {
                  ...state.profile,
                  weeklyWorkoutTarget: customSplit.daysPerWeek,
                },
              }
            : isActiveEdited
            ? {
                profile: {
                  ...state.profile,
                  weeklyWorkoutTarget: customSplit.daysPerWeek,
                },
              }
            : {}),
        });
      },

      duplicateCustomSplit: (splitId) => {
        const state = get();
        const source = findSplitById(splitId, state.customSplits);
        if (!source) return null;
        const nowIso = new Date().toISOString();
        const copy: CustomSplit = {
          ...source,
          id: `custom_split_${Date.now()}`,
          baseSplitId: undefined,
          name: `${source.name} (Copy)`,
          isCustom: true,
          createdAt: nowIso,
          updatedAt: nowIso,
          schedule: source.schedule.map((d) => ({
            ...d,
            session: d.session ? { ...d.session, id: `${d.session.id}_copy_${Date.now()}` } : null,
          })),
        };
        set((s) => ({ customSplits: [...s.customSplits, copy] }));
        return copy;
      },

      deleteCustomSplit: (splitId) => {
        set((s) => ({
          customSplits: s.customSplits.filter((c) => c.id !== splitId),
          activeSplitId: s.activeSplitId === splitId ? null : s.activeSplitId,
        }));
      },

      resetSplitToOriginal: (splitId) => {
        const state = get();
        const target = state.customSplits.find(
          (c) => c.id === splitId || c.baseSplitId === splitId
        );
        const baseId = target?.baseSplitId ?? splitId;
        const originalBuiltin = TRAINING_SPLITS.find((b) => b.id === baseId);
        clearSplitEditorDraft(splitId);
        if (baseId !== splitId) clearSplitEditorDraft(baseId);

        const sessionIdsToClean = new Set<string>();
        target?.schedule.forEach((d) => {
          if (d.session) sessionIdsToClean.add(`${d.session.id}::`);
        });
        originalBuiltin?.schedule.forEach((d) => {
          if (d.session) sessionIdsToClean.add(`${d.session.id}::`);
        });
        const cleanedSwaps: Record<string, string> = {};
        for (const [k, v] of Object.entries(state.exerciseSwaps)) {
          const match = Array.from(sessionIdsToClean).some((p) => k.startsWith(p));
          if (!match) cleanedSwaps[k] = v;
        }

        const nextCustomSplits = state.customSplits.filter(
          (c) => c.id !== splitId && c.baseSplitId !== baseId && c.id !== baseId
        );

        const nextWeekdays = { ...state.weekdaySelectionBySplit };
        delete nextWeekdays[splitId];
        delete nextWeekdays[baseId];

        const wasActive = state.activeSplitId === splitId || state.activeSplitId === baseId;
        const nextActiveId = wasActive
          ? originalBuiltin
            ? originalBuiltin.id
            : null
          : state.activeSplitId;

        set({
          customSplits: nextCustomSplits,
          exerciseSwaps: cleanedSwaps,
          weekdaySelectionBySplit: nextWeekdays,
          activeSplitId: nextActiveId,
          ...(wasActive && originalBuiltin
            ? {
                profile: {
                  ...state.profile,
                  weeklyWorkoutTarget: originalBuiltin.daysPerWeek,
                },
              }
            : {}),
          splitDetailId: originalBuiltin
            ? originalBuiltin.id
            : state.splitDetailId === splitId
            ? null
            : state.splitDetailId,
        });
      },

      sendAtlasMessage: async (rawContent) => {
        const content = rawContent.trim();
        if (!content || get().atlasTyping) return;

        const state = get();
        const historyBeforeUser = state.chatMessages.filter((m) => m.status !== 'failed');
        const nowIso = new Date().toISOString();
        const userMsg: ChatMessage = {
          id: `user_${Date.now()}`,
          role: 'user',
          content,
          timestamp: nowIso,
          status: 'sent',
        };

        const nextHistory = [...historyBeforeUser, userMsg];
        set({ chatMessages: nextHistory, atlasTyping: true, streamingReply: '' });

        try {
          const { contextBlock, appSnapshot } = buildAtlasContextAndSnapshot(
            state,
            historyBeforeUser
          );

          const response = await atlasService.sendMessageStream({
            userMessage: content,
            historyBeforeUser,
            contextBlock,
            allowAtlasEdits: state.allowAtlasEdits,
            appSnapshot,
            onDelta: (accumulatedText) => {
              set({ streamingReply: accumulatedText });
            },
          });

          const atlasMsg: ChatMessage = {
            id: `atlas_${Date.now()}`,
            role: 'atlas',
            content: response.reply,
            timestamp: new Date().toISOString(),
            status: 'sent',
            ...(response.proposal ? { proposal: response.proposal } : {}),
          };

          notificationService.triggerHaptic('light');
          set((s) => ({
            chatMessages: [...s.chatMessages, atlasMsg],
            atlasTyping: false,
            streamingReply: '',
          }));
        } catch (err) {
          const failedMsg: ChatMessage = {
            id: `atlas_err_${Date.now()}`,
            role: 'atlas',
            content: '',
            timestamp: new Date().toISOString(),
            status: 'failed',
            errorMessage:
              err instanceof Error
                ? err.message
                : 'Could not reach Atlas right now. Tap Retry.',
            retryPrompt: content,
          };
          set((s) => ({
            chatMessages: [...s.chatMessages, failedMsg],
            atlasTyping: false,
            streamingReply: '',
          }));
        }
      },

      retryAtlasMessage: async (failedMessageId) => {
        const state = get();
        if (state.atlasTyping) return;
        const target = state.chatMessages.find((m) => m.id === failedMessageId);
        if (!target || !target.retryPrompt) return;

        const withoutFailed = state.chatMessages.filter((m) => m.id !== failedMessageId);
        const lastUserIdx = [...withoutFailed]
          .reverse()
          .findIndex((m) => m.role === 'user' && m.content === target.retryPrompt);
        const realLastIdx = lastUserIdx === -1 ? -1 : withoutFailed.length - 1 - lastUserIdx;
        const historyBeforeUser =
          realLastIdx >= 0
            ? withoutFailed.slice(0, realLastIdx).filter((m) => m.status !== 'failed')
            : withoutFailed.filter((m) => m.status !== 'failed');

        set({ chatMessages: withoutFailed, atlasTyping: true, streamingReply: '' });

        try {
          const { contextBlock, appSnapshot } = buildAtlasContextAndSnapshot(
            state,
            historyBeforeUser
          );

          const response = await atlasService.sendMessageStream({
            userMessage: target.retryPrompt,
            historyBeforeUser,
            contextBlock,
            allowAtlasEdits: state.allowAtlasEdits,
            appSnapshot,
            onDelta: (accumulatedText) => {
              set({ streamingReply: accumulatedText });
            },
          });

          const atlasMsg: ChatMessage = {
            id: `atlas_${Date.now()}`,
            role: 'atlas',
            content: response.reply,
            timestamp: new Date().toISOString(),
            status: 'sent',
            ...(response.proposal ? { proposal: response.proposal } : {}),
          };

          notificationService.triggerHaptic('light');
          set((s) => ({
            chatMessages: [...s.chatMessages, atlasMsg],
            atlasTyping: false,
            streamingReply: '',
          }));
        } catch (err) {
          set((s) => ({
            chatMessages: [
              ...s.chatMessages,
              {
                ...target,
                errorMessage:
                  err instanceof Error ? err.message : 'Retry failed. Please try again.',
              },
            ],
            atlasTyping: false,
            streamingReply: '',
          }));
        }
      },

      clearChat: () => {
        set({
          chatMessages: [],
          streamingReply: '',
          atlasTyping: false,
        });
      },

      setAllowAtlasEdits: (enabled) => set({ allowAtlasEdits: enabled }),

      toggleProposalItemSelection: (messageId, itemId) => {
        set((s) => ({
          chatMessages: s.chatMessages.map((msg) => {
            if (msg.id !== messageId || !msg.proposal || msg.proposal.status !== 'pending') {
              return msg;
            }
            return {
              ...msg,
              proposal: {
                ...msg.proposal,
                items: msg.proposal.items.map((it) =>
                  it.id === itemId ? { ...it, selected: !it.selected } : it
                ),
              },
            };
          }),
        }));
      },

      updateProposalItemArgs: (messageId, itemId, nextArgs, nextSummary, nextDiffs) => {
        set((s) => ({
          chatMessages: s.chatMessages.map((msg) => {
            if (msg.id !== messageId || !msg.proposal || msg.proposal.status !== 'pending') {
              return msg;
            }
            const nextTitle =
              msg.proposal.items.length === 1 && nextSummary
                ? nextSummary
                : msg.proposal.title;
            return {
              ...msg,
              proposal: {
                ...msg.proposal,
                title: nextTitle,
                items: msg.proposal.items.map((it) =>
                  it.id === itemId
                    ? {
                        ...it,
                        args: { ...it.args, ...nextArgs },
                        summary: nextSummary ?? it.summary,
                        diffs: nextDiffs ?? it.diffs,
                      }
                    : it
                ),
              },
            };
          }),
        }));
      },

      applyAtlasProposal: async (messageId) => {
        const stateBefore = get();
        const targetMsg = stateBefore.chatMessages.find((m) => m.id === messageId);
        const proposal: AtlasProposalCard | undefined = targetMsg?.proposal;
        if (!proposal || proposal.status !== 'pending') return;

        const selectedItems = proposal.items.filter((it) => it.selected);
        if (selectedItems.length === 0) return;

        // Capture exact pre-change snapshot for reliable Undo
        const snapshot: AtlasUndoSnapshot = {
          habits: deepClone(stateBefore.habits),
          customWorkouts: deepClone(stateBefore.customWorkouts),
          activeSplitId: stateBefore.activeSplitId,
          customSplits: deepClone(stateBefore.customSplits),
          splitStartDateKey: stateBefore.splitStartDateKey,
          weekdaySelectionBySplit: deepClone(stateBefore.weekdaySelectionBySplit),
          weeklyOverrides: deepClone(stateBefore.weeklyOverrides),
          exerciseSwaps: deepClone(stateBefore.exerciseSwaps),
          profile: deepClone(stateBefore.profile),
          soundEffectsEnabled: stateBefore.soundEffectsEnabled,
          reduceMotion: stateBefore.reduceMotion,
          activeTab: stateBefore.activeTab,
          activeSubView: stateBefore.activeSubView,
          dailyCheckIns: deepClone(stateBefore.dailyCheckIns),
          goalPlan: deepClone(stateBefore.goalPlan),
          weeklyReports: deepClone(stateBefore.weeklyReports),
        };

        const succeededLabels: string[] = [];
        const failedLabels: string[] = [];
        const appliedTools: AtlasToolName[] = [];
        let clearedChat = false;

        for (const item of selectedItems) {
          const args = item.args;
          const live = get();

          if (item.toolName === 'add_habit') {
            live.addHabit({
              title: String(args.title || 'Daily Habit'),
              category: (args.category as HabitCategory) || 'Health & Fitness',
              difficulty: (args.difficulty as HabitDifficulty) || 'easy',
              trigger: String(args.trigger || 'after breakfast'),
              source: 'atlas',
              accepted: true,
              editedByAtlas: true,
            });
            succeededLabels.push(`Added habit "${String(args.title)}"`);
            appliedTools.push('add_habit');
          } else if (item.toolName === 'update_habit') {
            const habitId = String(args.habitId || '');
            const exists = live.habits.find((h) => h.id === habitId);
            if (!exists) {
              failedLabels.push(`Habit "${String(args.title || habitId)}" no longer exists`);
            } else {
              live.updateHabit(habitId, {
                title: typeof args.title === 'string' ? args.title : exists.title,
                category: (args.category as HabitCategory) || exists.category,
                difficulty: (args.difficulty as HabitDifficulty) || exists.difficulty,
                trigger: typeof args.trigger === 'string' ? args.trigger : exists.trigger,
                editedByAtlas: true,
              });
              succeededLabels.push(`Updated habit "${String(args.title || exists.title)}"`);
              appliedTools.push('update_habit');
            }
          } else if (item.toolName === 'pause_habit' || item.toolName === 'resume_habit') {
            const habitId = String(args.habitId || '');
            const exists = live.habits.find((h) => h.id === habitId);
            if (!exists) {
              failedLabels.push(`Habit "${String(args.title || habitId)}" no longer exists`);
            } else {
              const pausing = item.toolName === 'pause_habit';
              live.updateHabit(habitId, { paused: pausing, editedByAtlas: true });
              succeededLabels.push(`${pausing ? 'Paused' : 'Resumed'} "${exists.title}"`);
              appliedTools.push(item.toolName);
            }
          } else if (item.toolName === 'delete_habit') {
            if (args.deleteAll === true) {
              const ids = Array.isArray(args.habitIds) ? args.habitIds.map(String) : [];
              const existingCount = live.habits.filter((h) => ids.includes(h.id)).length;
              if (existingCount === 0) {
                failedLabels.push('No matching habits left to delete');
              } else {
                for (const id of ids) {
                  if (get().habits.some((h) => h.id === id)) {
                    get().deleteHabit(id);
                  }
                }
                succeededLabels.push(`Deleted ${existingCount} habits`);
                appliedTools.push('delete_habit');
              }
            } else {
              const habitId = String(args.habitId || '');
              const exists = live.habits.find((h) => h.id === habitId);
              if (!exists) {
                failedLabels.push(`Habit "${String(args.title || habitId)}" no longer exists`);
              } else {
                live.deleteHabit(habitId);
                succeededLabels.push(`Deleted "${exists.title}"`);
                appliedTools.push('delete_habit');
              }
            }
          } else if (item.toolName === 'create_workout') {
            const nowIso = new Date().toISOString();
            const newWorkout: Workout = {
              id: `atlas_w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              title: String(args.title || 'Custom Workout'),
              category: (args.category as WorkoutCategory) || 'Strength',
              durationMinutes: Number(args.durationMinutes) || 30,
              difficulty: (args.difficulty as ExperienceLevel) || live.profile.experience,
              equipment: [live.profile.equipment],
              description: String(args.description || 'Custom workout created with Atlas.'),
              warmup: String(args.warmup || '3 min dynamic warm-up.'),
              cooldown: String(args.cooldown || '3 min recovery stretch.'),
              exercises: (Array.isArray(args.exercises) ? args.exercises : []) as WorkoutExercise[],
              isCustom: true,
              editedByAtlas: true,
              createdAt: nowIso,
            };
            live.addCustomWorkout(newWorkout);
            succeededLabels.push(`Created workout "${newWorkout.title}"`);
            appliedTools.push('create_workout');
          } else if (item.toolName === 'update_workout') {
            const wid = String(args.workoutId || '');
            const exists = live.customWorkouts.find((w) => w.id === wid);
            if (!exists) {
              failedLabels.push(`Workout "${String(args.title || wid)}" no longer exists`);
            } else {
              live.updateCustomWorkout(wid, {
                title: typeof args.title === 'string' ? args.title : exists.title,
                category: (args.category as WorkoutCategory) || exists.category,
                durationMinutes:
                  typeof args.durationMinutes === 'number'
                    ? args.durationMinutes
                    : exists.durationMinutes,
                difficulty: (args.difficulty as ExperienceLevel) || exists.difficulty,
                description:
                  typeof args.description === 'string' ? args.description : exists.description,
                exercises: Array.isArray(args.exercises)
                  ? (args.exercises as WorkoutExercise[])
                  : exists.exercises,
                editedByAtlas: true,
              });
              succeededLabels.push(`Updated workout "${String(args.title || exists.title)}"`);
              appliedTools.push('update_workout');
            }
          } else if (item.toolName === 'delete_workout') {
            const wid = String(args.workoutId || '');
            const exists = live.customWorkouts.find((w) => w.id === wid);
            if (!exists) {
              failedLabels.push(`Workout "${String(args.title || wid)}" no longer exists`);
            } else {
              live.deleteCustomWorkout(wid);
              succeededLabels.push(`Deleted workout "${exists.title}"`);
              appliedTools.push('delete_workout');
            }
          } else if (item.toolName === 'set_active_split') {
            const splitId = String(args.splitId || '');
            const found = findSplitById(splitId, live.customSplits);
            if (!found) {
              failedLabels.push(`Split "${String(args.splitName || splitId)}" was not found`);
            } else {
              live.activateSplit(
                splitId,
                Array.isArray(args.chosenWeekdays) ? (args.chosenWeekdays as WeekdayId[]) : undefined
              );
              succeededLabels.push(`Switched split to ${found.name}`);
              appliedTools.push('set_active_split');
            }
          } else if (item.toolName === 'create_custom_split') {
            const nowIso = new Date().toISOString();
            const newSplit: CustomSplit = {
              id: `custom_split_atlas_${Date.now()}`,
              name: String(args.name || 'Atlas Split'),
              daysPerWeek: Number(args.daysPerWeek) || 4,
              description: String(args.description || ''),
              tag: 'Hypertrophy',
              suits: String(args.suits || ''),
              schedule: (Array.isArray(args.schedule) ? args.schedule : []) as CustomSplit['schedule'],
              isCustom: true,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            live.saveCustomSplit(newSplit, args.activateNow !== false);
            succeededLabels.push(`Created split "${newSplit.name}"`);
            appliedTools.push('create_custom_split');
          } else if (item.toolName === 'update_custom_split') {
            const action = String(args.action || '');
            if (action === 'swap_exercise') {
              const sessionId = String(args.sessionId || '');
              const exIdx = Number(args.exerciseIndex);
              const newExId = String(args.newExerciseId || '');
              if (!sessionId || Number.isNaN(exIdx) || !newExId) {
                failedLabels.push('Could not resolve exercise swap target');
              } else {
                live.swapSessionExercise(sessionId, exIdx, newExId);
                succeededLabels.push(
                  `Swapped ${String(args.oldExerciseName || 'exercise')} for ${String(
                    args.newExerciseName || newExId
                  )}`
                );
                appliedTools.push('update_custom_split');
              }
            } else if (action === 'edit_split_sessions') {
              const splitId = String(args.splitId || live.activeSplitId || '');
              const source = findSplitById(splitId, live.customSplits);
              if (!source) {
                failedLabels.push('Could not find split to edit');
              } else {
                const updatedCustom = buildEditedCustomSplitFromAtlas({
                  sourceSplit: source,
                  args,
                  profile: live.profile,
                  exerciseSwaps: live.exerciseSwaps,
                });
                const shouldActivate =
                  args.activateNow === true ||
                  live.activeSplitId === source.id ||
                  live.activeSplitId === updatedCustom.id ||
                  Boolean(
                    updatedCustom.baseSplitId && live.activeSplitId === updatedCustom.baseSplitId
                  );
                live.saveCustomSplit(updatedCustom, shouldActivate);
                succeededLabels.push(`Updated split "${updatedCustom.name}"`);
                appliedTools.push('update_custom_split');
              }
            } else {
              const splitId = String(args.splitId || live.activeSplitId || '');
              const source = findSplitById(splitId, live.customSplits);
              if (!source) {
                failedLabels.push('Could not find split to edit');
              } else {
                const nowIso = new Date().toISOString();
                const existingCustom = source as Partial<CustomSplit>;
                const isBuiltin = TRAINING_SPLITS.some((b) => b.id === source.id);
                const baseSplitId = existingCustom.baseSplitId ?? (isBuiltin ? source.id : undefined);
                const nextSchedule =
                  action === 'update_day'
                    ? source.schedule.map((d) =>
                        d.weekday === args.weekday && d.session
                          ? {
                              ...d,
                              session: {
                                ...d.session,
                                name: String(args.sessionName || d.session.name),
                                muscleGroups: Array.isArray(args.muscleGroups)
                                  ? (args.muscleGroups as MuscleGroup[])
                                  : d.session.muscleGroups,
                                editedByAtlas: true,
                              },
                            }
                          : d
                      )
                    : source.schedule;
                const updatedCustom: CustomSplit = {
                  ...source,
                  id: source.id,
                  name:
                    action === 'rename_split' && typeof args.newSplitName === 'string'
                      ? args.newSplitName
                      : source.name,
                  isCustom: true,
                  baseSplitId,
                  source: 'atlas',
                  whyItWorks: existingCustom.whyItWorks ?? getSplitWhyItWorks(source),
                  editedByAtlas: true,
                  createdAt: existingCustom.createdAt ?? nowIso,
                  updatedAt: nowIso,
                  schedule: nextSchedule,
                };
                const shouldActivate =
                  live.activeSplitId === source.id ||
                  Boolean(baseSplitId && live.activeSplitId === baseSplitId);
                live.saveCustomSplit(updatedCustom, shouldActivate);
                succeededLabels.push(`Updated split "${updatedCustom.name}"`);
                appliedTools.push('update_custom_split');
              }
            }
          } else if (item.toolName === 'move_training_day') {
            const fromWd = args.fromWeekday as WeekdayId;
            const toWd = args.toWeekday as WeekdayId;
            const activeSplit = findSplitById(live.activeSplitId, live.customSplits);
            if (!activeSplit) {
              failedLabels.push('No active split to adjust');
            } else {
              const todayKey = getLocalDateKey();
              const resolved = resolveActiveWeekDays({
                split: activeSplit,
                todayKey,
                chosenWeekdays: live.weekdaySelectionBySplit[activeSplit.id],
                weeklyOverrides: live.weeklyOverrides,
                workoutLogs: live.workoutLogs,
                splitStartDateKey: live.splitStartDateKey,
              });
              const fromDay = resolved.find((d) => d.weekday === fromWd);
              if (!fromDay || fromDay.isRest || !fromDay.session) {
                failedLabels.push(`No active session found on ${fromWd.toUpperCase()}`);
              } else {
                live.swapSplitDay(fromWd, toWd, fromDay.session);
                succeededLabels.push(
                  `Moved ${fromDay.session.name} to ${toWd.toUpperCase()}`
                );
                appliedTools.push('move_training_day');
              }
            }
          } else if (item.toolName === 'regenerate_plan') {
            const nextProfile: UserProfile = {
              ...live.profile,
              goal: (args.goal as FitnessGoal) || live.profile.goal,
              daysPerWeek:
                typeof args.daysPerWeek === 'number' ? args.daysPerWeek : live.profile.daysPerWeek,
              weeklyWorkoutTarget:
                typeof args.daysPerWeek === 'number'
                  ? args.daysPerWeek
                  : live.profile.weeklyWorkoutTarget,
              equipment: (args.equipment as EquipmentAccess) || live.profile.equipment,
              injuriesOrLimits:
                typeof args.injuriesOrLimits === 'string'
                  ? args.injuriesOrLimits
                  : live.profile.injuriesOrLimits,
            };
            live.updateProfilePatch(nextProfile);
            const recommended = recommendSplitForProfile(nextProfile, TRAINING_SPLITS);
            live.activateSplit(recommended.id);
            if (args.includeHabits) {
              const suggestions = habitService.getSuggestedAtlasHabits(nextProfile, live.habits);
              for (const sg of suggestions.slice(0, 2)) {
                get().addHabit({
                  title: sg.title,
                  category: sg.category,
                  difficulty: sg.difficulty,
                  trigger: sg.trigger,
                  source: 'atlas',
                  accepted: true,
                  editedByAtlas: true,
                });
              }
            }
            succeededLabels.push(`Regenerated plan with ${recommended.name}`);
            appliedTools.push('regenerate_plan');
          } else if (item.toolName === 'update_profile') {
            const patch: Partial<UserProfile> = {};
            if (typeof args.name === 'string') patch.name = args.name;
            if (typeof args.goal === 'string') patch.goal = args.goal as FitnessGoal;
            if (typeof args.experience === 'string')
              patch.experience = args.experience as ExperienceLevel;
            if (typeof args.daysPerWeek === 'number') patch.daysPerWeek = args.daysPerWeek;
            if (typeof args.weeklyWorkoutTarget === 'number')
              patch.weeklyWorkoutTarget = args.weeklyWorkoutTarget;
            if (typeof args.equipment === 'string')
              patch.equipment = args.equipment as EquipmentAccess;
            if (typeof args.injuriesOrLimits === 'string')
              patch.injuriesOrLimits = args.injuriesOrLimits;
            if (typeof args.sessionMinutes === 'number') patch.sessionMinutes = args.sessionMinutes;
            if (typeof args.diet === 'string') patch.diet = args.diet;
            if (args.bodyStats && typeof args.bodyStats === 'object') {
              const nextBodyStats = args.bodyStats as UserProfile['bodyStats'];
              patch.bodyStats = nextBodyStats;
              if (
                typeof nextBodyStats.weightKg === 'number' &&
                Math.abs(nextBodyStats.weightKg - live.profile.bodyStats.weightKg) >= 0.05
              ) {
                live.logWeightUpdate(nextBodyStats.weightKg);
              }
            }
            live.updateProfilePatch(patch);
            succeededLabels.push('Updated profile');
            appliedTools.push('update_profile');
          } else if (item.toolName === 'update_setting') {
            if (args.units) live.setUnits(args.units as UnitSystem);
            if (args.atlasPersonality)
              live.setAtlasPersonality(args.atlasPersonality as AtlasPersonality);
            if (typeof args.soundEffectsEnabled === 'boolean')
              live.setSoundEffectsEnabled(args.soundEffectsEnabled);
            if (typeof args.reduceMotion === 'boolean') live.setReduceMotion(args.reduceMotion);
            if (
              typeof args.remindersEnabled === 'boolean' ||
              typeof args.levelUpAlerts === 'boolean'
            ) {
              live.updateReminders({
                ...(typeof args.remindersEnabled === 'boolean'
                  ? { enabled: args.remindersEnabled }
                  : {}),
                ...(typeof args.levelUpAlerts === 'boolean'
                  ? { levelUpAlerts: args.levelUpAlerts }
                  : {}),
              });
            }
            succeededLabels.push('Updated settings');
            appliedTools.push('update_setting');
          } else if (item.toolName === 'set_reminder_time') {
            live.updateReminders({
              ...(typeof args.habitReminderTime === 'string'
                ? { habitReminderTime: args.habitReminderTime }
                : {}),
              ...(typeof args.streakAtRiskTime === 'string'
                ? { streakAtRiskTime: args.streakAtRiskTime }
                : {}),
              ...(typeof args.enabled === 'boolean' ? { enabled: args.enabled } : {}),
            });
            succeededLabels.push('Updated reminder schedule');
            appliedTools.push('set_reminder_time');
          } else if (item.toolName === 'open_screen') {
            const screen = String(args.screen || 'home');
            if (screen === 'habits' || screen === 'levels') {
              live.setActiveTab('home');
              live.setActiveSubView(screen);
            } else if (screen === 'settings') {
              const sec = args.section;
              const validSec: SettingsSectionId | undefined =
                sec === 'general' ||
                sec === 'atlas' ||
                sec === 'reminders_sound' ||
                sec === 'data'
                  ? sec
                  : undefined;
              live.openSettings(validSec);
            } else if (screen === 'xp_history') {
              live.openXpHistory('profile');
            } else if (screen === 'profile' && args.section === 'streak') {
              live.openProfileStreak();
            } else if (
              screen === 'workouts' &&
              typeof args.splitId === 'string' &&
              args.splitId.trim()
            ) {
              live.openSplitDetail(args.splitId.trim());
            } else {
              live.setActiveTab(screen as TabId);
            }
            succeededLabels.push(`Opened ${screen}`);
            appliedTools.push('open_screen');
          } else if (item.toolName === 'clear_chat') {
            live.clearChat();
            clearedChat = true;
            succeededLabels.push('Cleared Atlas chat');
            appliedTools.push('clear_chat');
          } else if (item.toolName === 'undo_last_change') {
            const latestApplied = live.atlasChangeLog.find((c) => c.status === 'applied');
            const targetId =
              typeof args.targetChangeId === 'string' && args.targetChangeId
                ? args.targetChangeId
                : latestApplied?.id;
            if (!targetId) {
              failedLabels.push('No recent applied Atlas change found to undo');
            } else {
              live.undoAtlasChange(targetId, false);
              succeededLabels.push('Undid last Atlas change');
              appliedTools.push('undo_last_change');
            }
          } else if (item.toolName === 'log_daily_checkin') {
            const sleepQuality = (args.sleepQuality as SleepQuality) || 'good';
            const sleepHours =
              typeof args.sleepHours === 'number'
                ? args.sleepHours
                : DEFAULT_SLEEP_HOURS_BY_QUALITY[sleepQuality];
            const soreness = (args.soreness as SorenessLevel) || 'none';
            const notes = typeof args.notes === 'string' ? args.notes : undefined;
            const overrideMode =
              args.adjustment &&
              typeof args.adjustment === 'object' &&
              'mode' in (args.adjustment as Record<string, unknown>)
                ? ((args.adjustment as { mode?: WorkoutAdjustmentMode }).mode ?? undefined)
                : undefined;
            const saved = live.submitDailyCheckIn({
              sleepQuality,
              sleepHours,
              soreness,
              notes,
              overrideMode,
            });
            succeededLabels.push(`Logged morning check-in (${saved.adjustment.headline})`);
            appliedTools.push('log_daily_checkin');
          } else if (item.toolName === 'create_goal_plan') {
            const rawPlan = args.plan as TwelveWeekGoalPlan | undefined;
            const plan =
              rawPlan && rawPlan.id && Array.isArray(rawPlan.checkpoints)
                ? rawPlan
                : buildTwelveWeekGoalPlan({
                    title: String(args.title || '12-Week Goal Plan'),
                    category: (args.category as GoalPlanCategory) || 'consistency',
                    startWeightKg:
                      typeof args.targetWeightDeltaKg === 'number'
                        ? live.profile.bodyStats.weightKg
                        : undefined,
                    targetWeightDeltaKg:
                      typeof args.targetWeightDeltaKg === 'number'
                        ? args.targetWeightDeltaKg
                        : undefined,
                    units: live.profile.units,
                  });
            live.setGoalPlan(plan);
            succeededLabels.push(`Started 12-week plan "${plan.title}"`);
            appliedTools.push('create_goal_plan');
          } else if (item.toolName === 'save_weekly_report') {
            const summary = String(args.summary || '');
            const nextWeekFocus = String(args.nextWeekFocus || '');
            const plateaus = Array.isArray(args.plateaus) ? args.plateaus.map(String) : [];
            const wins = Array.isArray(args.wins) ? args.wins.map(String) : [];
            const suggestedAdjustment =
              typeof args.suggestedAdjustment === 'string' ? args.suggestedAdjustment : undefined;
            live.saveWeeklyReport({
              summary,
              plateaus,
              wins,
              nextWeekFocus,
              suggestedAdjustment,
            });
            succeededLabels.push(`Saved weekly report (focus: ${nextWeekFocus})`);
            appliedTools.push('save_weekly_report');
          }
        }

        const nowIso = new Date().toISOString();
        const changeLogId = `chg_${Date.now()}`;

        if (succeededLabels.length > 0 && !appliedTools.includes('undo_last_change')) {
          const entry: AtlasChangeLogEntry = {
            id: changeLogId,
            timestamp: nowIso,
            title: proposal.title,
            summary: succeededLabels.join('; '),
            toolNames: appliedTools,
            status: failedLabels.length > 0 ? 'partial' : 'applied',
            snapshot,
          };
          set((s) => ({
            atlasChangeLog: pruneChangeLog([entry, ...s.atlasChangeLog]),
          }));
        }

        if (!clearedChat) {
          set((s) => ({
            chatMessages: s.chatMessages.map((m) =>
              m.id === messageId && m.proposal
                ? {
                    ...m,
                    proposal: {
                      ...m.proposal,
                      status: succeededLabels.length > 0 ? 'applied' : 'failed',
                      appliedChangeLogId: succeededLabels.length > 0 ? changeLogId : undefined,
                      errorMessage: failedLabels.length > 0 ? failedLabels.join('; ') : undefined,
                    },
                  }
                : m
            ),
          }));
        }

        const mentionUndo =
          !stateBefore.hasShownAtlasUndoTip &&
          succeededLabels.length > 0 &&
          !appliedTools.includes('undo_last_change');

        const reply = await atlasService.confirmAppliedChanges({
          appliedSummary: succeededLabels.join(', '),
          failedItems: failedLabels,
          personality: get().profile.atlasPersonality,
          mentionUndo,
        });

        notificationService.triggerHaptic(succeededLabels.length > 0 ? 'success' : 'light');

        if (!clearedChat) {
          set((s) => ({
            hasShownAtlasUndoTip: mentionUndo ? true : s.hasShownAtlasUndoTip,
            chatMessages: [
              ...s.chatMessages,
              {
                id: `atlas_confirm_${Date.now()}`,
                role: 'atlas',
                content: reply,
                timestamp: new Date().toISOString(),
                status: 'sent',
              },
            ],
          }));
        }
      },

      cancelAtlasProposal: (messageId) => {
        const nowIso = new Date().toISOString();
        set((s) => ({
          chatMessages: [
            ...s.chatMessages.map((m) =>
              m.id === messageId && m.proposal
                ? {
                    ...m,
                    proposal: { ...m.proposal, status: 'cancelled' as const },
                  }
                : m
            ),
            {
              id: `atlas_cancel_${Date.now()}`,
              role: 'atlas',
              content: 'No problem, nothing was changed.',
              timestamp: nowIso,
              status: 'sent',
            },
          ],
        }));
      },

      undoAtlasChange: (changeId, announceInChat = false) => {
        const state = get();
        const entry = state.atlasChangeLog.find((c) => c.id === changeId);
        if (!entry || entry.status === 'undone') return;

        const snap = entry.snapshot;
        if (typeof snap.soundEffectsEnabled === 'boolean') {
          soundService.setEnabled(snap.soundEffectsEnabled);
        }

        const nowIso = new Date().toISOString();
        set((s) => ({
          ...(snap.habits !== undefined ? { habits: snap.habits } : {}),
          ...(snap.customWorkouts !== undefined ? { customWorkouts: snap.customWorkouts } : {}),
          ...(snap.activeSplitId !== undefined ? { activeSplitId: snap.activeSplitId } : {}),
          ...(snap.customSplits !== undefined ? { customSplits: snap.customSplits } : {}),
          ...(snap.splitStartDateKey !== undefined
            ? { splitStartDateKey: snap.splitStartDateKey }
            : {}),
          ...(snap.weekdaySelectionBySplit !== undefined
            ? { weekdaySelectionBySplit: snap.weekdaySelectionBySplit }
            : {}),
          ...(snap.weeklyOverrides !== undefined ? { weeklyOverrides: snap.weeklyOverrides } : {}),
          ...(snap.exerciseSwaps !== undefined ? { exerciseSwaps: snap.exerciseSwaps } : {}),
          ...(snap.profile !== undefined ? { profile: snap.profile } : {}),
          ...(snap.soundEffectsEnabled !== undefined
            ? { soundEffectsEnabled: snap.soundEffectsEnabled }
            : {}),
          ...(snap.reduceMotion !== undefined ? { reduceMotion: snap.reduceMotion } : {}),
          ...(snap.activeTab !== undefined ? { activeTab: snap.activeTab } : {}),
          ...(snap.activeSubView !== undefined ? { activeSubView: snap.activeSubView } : {}),
          ...(snap.dailyCheckIns !== undefined ? { dailyCheckIns: snap.dailyCheckIns } : {}),
          ...(snap.goalPlan !== undefined ? { goalPlan: snap.goalPlan } : {}),
          ...(snap.weeklyReports !== undefined ? { weeklyReports: snap.weeklyReports } : {}),
          atlasChangeLog: s.atlasChangeLog.map((c) =>
            c.id === changeId ? { ...c, status: 'undone', undoneAt: nowIso } : c
          ),
          ...(announceInChat
            ? {
                chatMessages: [
                  ...s.chatMessages,
                  {
                    id: `atlas_undo_${Date.now()}`,
                    role: 'atlas',
                    content: `Undone: ${entry.summary}. Everything is back to how it was.`,
                    timestamp: nowIso,
                    status: 'sent',
                  },
                ],
              }
            : {}),
        }));
      },

      sendSplitAtlasMessage: async (splitId, rawContent) => {
        const content = rawContent.trim();
        if (!content || get().splitAtlasTyping) return;

        const state = get();
        const existingHistory = (state.splitChatMessagesBySplitId[splitId] ?? []).filter(
          (m) => m.status !== 'failed'
        );
        const nowIso = new Date().toISOString();
        const userMsg: ChatMessage = {
          id: `split_user_${Date.now()}`,
          role: 'user',
          content,
          timestamp: nowIso,
          status: 'sent',
        };

        set((s) => ({
          splitChatMessagesBySplitId: {
            ...s.splitChatMessagesBySplitId,
            [splitId]: [...existingHistory, userMsg],
          },
          splitAtlasTyping: true,
          splitStreamingReply: '',
        }));

        try {
          const { contextBlock, appSnapshot } = buildAtlasContextAndSnapshot(
            state,
            existingHistory,
            splitId
          );

          const response = await atlasService.sendMessageStream({
            userMessage: content,
            historyBeforeUser: existingHistory,
            contextBlock,
            allowAtlasEdits: state.allowAtlasEdits,
            appSnapshot,
            onDelta: (accumulatedText) => {
              set({ splitStreamingReply: accumulatedText });
            },
          });

          const atlasMsg: ChatMessage = {
            id: `split_atlas_${Date.now()}`,
            role: 'atlas',
            content: response.reply,
            timestamp: new Date().toISOString(),
            status: 'sent',
            ...(response.proposal ? { proposal: response.proposal } : {}),
          };

          notificationService.triggerHaptic('light');
          set((s) => ({
            splitChatMessagesBySplitId: {
              ...s.splitChatMessagesBySplitId,
              [splitId]: [...(s.splitChatMessagesBySplitId[splitId] ?? []), atlasMsg],
            },
            splitAtlasTyping: false,
            splitStreamingReply: '',
          }));
        } catch (err) {
          const failedMsg: ChatMessage = {
            id: `split_err_${Date.now()}`,
            role: 'atlas',
            content: '',
            timestamp: new Date().toISOString(),
            status: 'failed',
            errorMessage:
              err instanceof Error
                ? err.message
                : 'Could not reach Atlas right now. Tap Retry.',
            retryPrompt: content,
          };
          set((s) => ({
            splitChatMessagesBySplitId: {
              ...s.splitChatMessagesBySplitId,
              [splitId]: [...(s.splitChatMessagesBySplitId[splitId] ?? []), failedMsg],
            },
            splitAtlasTyping: false,
            splitStreamingReply: '',
          }));
        }
      },

      retrySplitAtlasMessage: async (splitId, failedMessageId) => {
        const state = get();
        if (state.splitAtlasTyping) return;
        const list = state.splitChatMessagesBySplitId[splitId] ?? [];
        const target = list.find((m) => m.id === failedMessageId);
        if (!target || !target.retryPrompt) return;

        const withoutFailed = list.filter((m) => m.id !== failedMessageId);
        const prompt = target.retryPrompt;
        set((s) => ({
          splitChatMessagesBySplitId: {
            ...s.splitChatMessagesBySplitId,
            [splitId]: withoutFailed.filter(
              (m, idx) =>
                !(
                  idx === withoutFailed.length - 1 &&
                  m.role === 'user' &&
                  m.content === prompt
                )
            ),
          },
        }));
        await get().sendSplitAtlasMessage(splitId, prompt);
      },

      toggleSplitProposalItemSelection: (splitId, messageId, itemId) => {
        set((s) => ({
          splitChatMessagesBySplitId: {
            ...s.splitChatMessagesBySplitId,
            [splitId]: (s.splitChatMessagesBySplitId[splitId] ?? []).map((msg) => {
              if (msg.id !== messageId || !msg.proposal || msg.proposal.status !== 'pending') {
                return msg;
              }
              return {
                ...msg,
                proposal: {
                  ...msg.proposal,
                  items: msg.proposal.items.map((it) =>
                    it.id === itemId ? { ...it, selected: !it.selected } : it
                  ),
                },
              };
            }),
          },
        }));
      },

      applySplitAtlasProposal: async (splitId, messageId) => {
        const stateBefore = get();
        const messages = stateBefore.splitChatMessagesBySplitId[splitId] ?? [];
        const targetMsg = messages.find((m) => m.id === messageId);
        const proposal: AtlasProposalCard | undefined = targetMsg?.proposal;
        if (!proposal || proposal.status !== 'pending') return;

        const selectedItems = proposal.items.filter((it) => it.selected);
        if (selectedItems.length === 0) return;

        const snapshot: AtlasUndoSnapshot = {
          habits: deepClone(stateBefore.habits),
          customWorkouts: deepClone(stateBefore.customWorkouts),
          activeSplitId: stateBefore.activeSplitId,
          customSplits: deepClone(stateBefore.customSplits),
          splitStartDateKey: stateBefore.splitStartDateKey,
          weekdaySelectionBySplit: deepClone(stateBefore.weekdaySelectionBySplit),
          weeklyOverrides: deepClone(stateBefore.weeklyOverrides),
          exerciseSwaps: deepClone(stateBefore.exerciseSwaps),
          profile: deepClone(stateBefore.profile),
          soundEffectsEnabled: stateBefore.soundEffectsEnabled,
          reduceMotion: stateBefore.reduceMotion,
          activeTab: stateBefore.activeTab,
          activeSubView: stateBefore.activeSubView,
        };

        const succeededLabels: string[] = [];
        const failedLabels: string[] = [];
        const appliedTools: AtlasToolName[] = [];

        for (const item of selectedItems) {
          const args = item.args;
          const live = get();

          if (item.toolName === 'update_custom_split') {
            const action = String(args.action || '');
            if (action === 'swap_exercise') {
              const sessionId = String(args.sessionId || '');
              const exIdx = Number(args.exerciseIndex);
              const newExId = String(args.newExerciseId || '');
              if (!sessionId || Number.isNaN(exIdx) || !newExId) {
                failedLabels.push('Could not resolve exercise swap target');
              } else {
                live.swapSessionExercise(sessionId, exIdx, newExId);
                succeededLabels.push(
                  `Swapped ${String(args.oldExerciseName || 'exercise')} for ${String(
                    args.newExerciseName || newExId
                  )}`
                );
                appliedTools.push('update_custom_split');
              }
            } else if (action === 'edit_split_sessions') {
              const targetSplitId = String(args.splitId || splitId);
              const source = findSplitById(targetSplitId, live.customSplits);
              if (!source) {
                failedLabels.push('Could not find split to edit');
              } else {
                const updatedCustom = buildEditedCustomSplitFromAtlas({
                  sourceSplit: source,
                  args,
                  profile: live.profile,
                  exerciseSwaps: live.exerciseSwaps,
                });
                const shouldActivate =
                  args.activateNow === true ||
                  live.activeSplitId === source.id ||
                  live.activeSplitId === updatedCustom.id ||
                  Boolean(
                    updatedCustom.baseSplitId && live.activeSplitId === updatedCustom.baseSplitId
                  );
                live.saveCustomSplit(updatedCustom, shouldActivate);
                succeededLabels.push(`Updated split "${updatedCustom.name}"`);
                appliedTools.push('update_custom_split');
              }
            } else {
              const targetSplitId = String(args.splitId || splitId);
              const source = findSplitById(targetSplitId, live.customSplits);
              if (!source) {
                failedLabels.push('Could not find split to edit');
              } else {
                const nowIso = new Date().toISOString();
                const existingCustom = source as Partial<CustomSplit>;
                const isBuiltin = TRAINING_SPLITS.some((b) => b.id === source.id);
                const baseSplitId = existingCustom.baseSplitId ?? (isBuiltin ? source.id : undefined);
                const nextSchedule =
                  action === 'update_day'
                    ? source.schedule.map((d) =>
                        d.weekday === args.weekday && d.session
                          ? {
                              ...d,
                              session: {
                                ...d.session,
                                name: String(args.sessionName || d.session.name),
                                muscleGroups: Array.isArray(args.muscleGroups)
                                  ? (args.muscleGroups as MuscleGroup[])
                                  : d.session.muscleGroups,
                                editedByAtlas: true,
                              },
                            }
                          : d
                      )
                    : source.schedule;
                const updatedCustom: CustomSplit = {
                  ...source,
                  id: source.id,
                  name:
                    action === 'rename_split' && typeof args.newSplitName === 'string'
                      ? args.newSplitName
                      : source.name,
                  isCustom: true,
                  baseSplitId,
                  source: 'atlas',
                  whyItWorks: existingCustom.whyItWorks ?? getSplitWhyItWorks(source),
                  editedByAtlas: true,
                  createdAt: existingCustom.createdAt ?? nowIso,
                  updatedAt: nowIso,
                  schedule: nextSchedule,
                };
                const shouldActivate =
                  live.activeSplitId === source.id ||
                  Boolean(baseSplitId && live.activeSplitId === baseSplitId);
                live.saveCustomSplit(updatedCustom, shouldActivate);
                succeededLabels.push(`Updated split "${updatedCustom.name}"`);
                appliedTools.push('update_custom_split');
              }
            }
          } else if (item.toolName === 'set_active_split') {
            const targetSplitId = String(args.splitId || splitId);
            const found = findSplitById(targetSplitId, live.customSplits);
            if (!found) {
              failedLabels.push(`Split "${String(args.splitName || targetSplitId)}" was not found`);
            } else {
              live.activateSplit(
                targetSplitId,
                Array.isArray(args.chosenWeekdays) ? (args.chosenWeekdays as WeekdayId[]) : undefined
              );
              succeededLabels.push(`Switched split to ${found.name}`);
              appliedTools.push('set_active_split');
            }
          } else if (item.toolName === 'move_training_day') {
            const fromWd = args.fromWeekday as WeekdayId;
            const toWd = args.toWeekday as WeekdayId;
            const targetSplit = findSplitById(splitId, live.customSplits);
            if (!targetSplit) {
              failedLabels.push('No split found to adjust');
            } else {
              const resolved = resolveActiveWeekDays({
                split: targetSplit,
                todayKey: getLocalDateKey(),
                chosenWeekdays: live.weekdaySelectionBySplit[targetSplit.id],
                weeklyOverrides: live.weeklyOverrides,
                workoutLogs: live.workoutLogs,
                splitStartDateKey: live.splitStartDateKey,
              });
              const fromDay = resolved.find((d) => d.weekday === fromWd);
              if (!fromDay || fromDay.isRest || !fromDay.session) {
                failedLabels.push(`No session found on ${fromWd.toUpperCase()}`);
              } else {
                live.swapSplitDay(fromWd, toWd, fromDay.session);
                succeededLabels.push(`Moved ${fromDay.session.name} to ${toWd.toUpperCase()}`);
                appliedTools.push('move_training_day');
              }
            }
          } else if (item.toolName === 'create_custom_split') {
            const nowIso = new Date().toISOString();
            const newSplit: CustomSplit = {
              id: `custom_split_atlas_${Date.now()}`,
              name: String(args.name || 'Atlas Split'),
              daysPerWeek: Number(args.daysPerWeek) || 4,
              description: String(args.description || ''),
              tag: 'Hypertrophy',
              suits: String(args.suits || ''),
              schedule: (Array.isArray(args.schedule) ? args.schedule : []) as CustomSplit['schedule'],
              isCustom: true,
              source: 'atlas',
              editedByAtlas: true,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            live.saveCustomSplit(newSplit, args.activateNow !== false);
            succeededLabels.push(`Created split "${newSplit.name}"`);
            appliedTools.push('create_custom_split');
          } else if (item.toolName === 'undo_last_change') {
            const latestApplied = live.atlasChangeLog.find((c) => c.status === 'applied');
            if (!latestApplied) {
              failedLabels.push('No recent applied Atlas change found to undo');
            } else {
              live.undoAtlasChange(latestApplied.id, false);
              succeededLabels.push('Undid last Atlas change');
              appliedTools.push('undo_last_change');
            }
          }
        }

        const nowIso = new Date().toISOString();
        const changeLogId = `chg_${Date.now()}`;
        if (succeededLabels.length > 0 && !appliedTools.includes('undo_last_change')) {
          const entry: AtlasChangeLogEntry = {
            id: changeLogId,
            timestamp: nowIso,
            title: proposal.title,
            summary: succeededLabels.join('; '),
            toolNames: appliedTools,
            status: failedLabels.length > 0 ? 'partial' : 'applied',
            snapshot,
          };
          set((s) => ({
            atlasChangeLog: pruneChangeLog([entry, ...s.atlasChangeLog]),
          }));
        }

        set((s) => ({
          splitChatMessagesBySplitId: {
            ...s.splitChatMessagesBySplitId,
            [splitId]: (s.splitChatMessagesBySplitId[splitId] ?? []).map((m) =>
              m.id === messageId && m.proposal
                ? {
                    ...m,
                    proposal: {
                      ...m.proposal,
                      status: succeededLabels.length > 0 ? 'applied' : 'failed',
                      appliedChangeLogId: succeededLabels.length > 0 ? changeLogId : undefined,
                      errorMessage: failedLabels.length > 0 ? failedLabels.join('; ') : undefined,
                    },
                  }
                : m
            ),
          },
        }));

        const reply = await atlasService.confirmAppliedChanges({
          appliedSummary: succeededLabels.join(', '),
          failedItems: failedLabels,
          personality: get().profile.atlasPersonality,
          mentionUndo: false,
        });

        notificationService.triggerHaptic(succeededLabels.length > 0 ? 'success' : 'light');
        set((s) => ({
          splitChatMessagesBySplitId: {
            ...s.splitChatMessagesBySplitId,
            [splitId]: [
              ...(s.splitChatMessagesBySplitId[splitId] ?? []),
              {
                id: `split_atlas_confirm_${Date.now()}`,
                role: 'atlas',
                content: reply,
                timestamp: new Date().toISOString(),
                status: 'sent',
              },
            ],
          },
        }));
      },

      cancelSplitAtlasProposal: (splitId, messageId) => {
        const nowIso = new Date().toISOString();
        set((s) => ({
          splitChatMessagesBySplitId: {
            ...s.splitChatMessagesBySplitId,
            [splitId]: [
              ...(s.splitChatMessagesBySplitId[splitId] ?? []).map((m) =>
                m.id === messageId && m.proposal
                  ? {
                      ...m,
                      proposal: { ...m.proposal, status: 'cancelled' as const },
                    }
                  : m
              ),
              {
                id: `split_atlas_cancel_${Date.now()}`,
                role: 'atlas',
                content: 'No problem, nothing was changed.',
                timestamp: nowIso,
                status: 'sent',
              },
            ],
          },
        }));
      },

      markSplitProposalAppliedManually: (splitId, messageId) => {
        set((s) => ({
          splitChatMessagesBySplitId: {
            ...s.splitChatMessagesBySplitId,
            [splitId]: (s.splitChatMessagesBySplitId[splitId] ?? []).map((m) =>
              m.id === messageId && m.proposal
                ? {
                    ...m,
                    proposal: { ...m.proposal, status: 'applied' as const },
                  }
                : m
            ),
          },
        }));
      },

      updateProfilePatch: (patch) =>
        set((s) => ({ profile: { ...s.profile, ...patch } })),

      logWeightUpdate: (weightKg) => {
        const rounded = Math.round(weightKg * 10) / 10;
        const nowIso = new Date().toISOString();
        const dateKey = getLocalDateKey();
        set((s) => ({
          profile: {
            ...s.profile,
            bodyStats: { ...s.profile.bodyStats, weightKg: rounded },
          },
          weightHistory: appendWeightHistory(s.weightHistory, {
            weightKg: rounded,
            dateKey,
            recordedAt: nowIso,
          }),
        }));
      },

      setUnits: (units) => set((s) => ({ profile: { ...s.profile, units } })),

      setAtlasPersonality: (atlasPersonality) =>
        set((s) => ({ profile: { ...s.profile, atlasPersonality } })),

      updateReminders: (patch) =>
        set((s) => ({
          profile: {
            ...s.profile,
            reminders: { ...s.profile.reminders, ...patch },
          },
        })),

      setSoundEffectsEnabled: (enabled) => {
        soundService.setEnabled(enabled);
        set({ soundEffectsEnabled: enabled });
      },

      setReduceMotion: (enabled) => set({ reduceMotion: enabled }),

      markBadgeRotateHintSeen: () => set({ badgeRotateHintSeen: true }),

      resetAllData: () => {
        soundService.setEnabled(true);
        clearAllSplitEditorDrafts();
        set({
          activeTab: 'home',
          activeSubView: 'none',
          xpHistoryReturnTo: 'profile',
          settingsFocusSection: null,
          profileFocusTarget: null,
          workoutsSegment: 'splits',
          workoutsDayFilter: 'all',
          splitDetailId: null,
          editingSplitState: null,
          atlasSplitSheetOpen: false,
          builderModalState: { open: false, editing: null },
          splitChatMessagesBySplitId: {},
          splitAtlasTyping: false,
          splitStreamingReply: '',
          activeWorkoutId: null,
          activeSplitSession: null,
          lastCompletedSummary: null,
          profile: { ...DEFAULT_EMPTY_PROFILE, createdAt: new Date().toISOString() },
          habits: [],
          completions: [],
          workoutSessions: [],
          workoutLogs: [],
          xpEvents: [],
          chatMessages: [],
          streamingReply: '',
          atlasTyping: false,
          atlasDraftPrefill: null,
          allowAtlasEdits: true,
          customWorkouts: [],
          atlasChangeLog: [],
          hasShownAtlasUndoTip: false,
          activeSplitId: null,
          customSplits: [],
          splitStartDateKey: null,
          weekdaySelectionBySplit: {},
          weeklyOverrides: {},
          exerciseSwaps: {},
          floatingXpQueue: [],
          pendingLevelUp: null,
          soundEffectsEnabled: true,
          reduceMotion: false,
          badgeRotateHintSeen: false,
          weightHistory: [],
          editingOnboarding: false,
          dailyCheckIns: [],
          goalPlan: null,
          weeklyReports: [],
        });
      },

      submitDailyCheckIn: ({ sleepQuality, sleepHours, soreness, notes, overrideMode }) => {
        const state = get();
        const todayKey = getLocalDateKey();
        const resolvedHours =
          typeof sleepHours === 'number' && Number.isFinite(sleepHours)
            ? Math.round(Math.min(14, Math.max(2, sleepHours)) * 2) / 2
            : DEFAULT_SLEEP_HOURS_BY_QUALITY[sleepQuality];

        let todaySessionName = "today's workout";
        let isRestDay = false;
        const activeSplit = findSplitById(state.activeSplitId, state.customSplits);
        if (activeSplit) {
          const resolvedDays = resolveActiveWeekDays({
            split: activeSplit,
            todayKey,
            chosenWeekdays: state.weekdaySelectionBySplit[activeSplit.id],
            weeklyOverrides: state.weeklyOverrides,
            workoutLogs: state.workoutLogs,
            splitStartDateKey: state.splitStartDateKey,
          });
          const todaySlot = resolvedDays.find((d) => d.isToday);
          if (todaySlot) {
            isRestDay = todaySlot.isRest || !todaySlot.session;
            todaySessionName =
              !isRestDay && todaySlot.session ? todaySlot.session.name : 'today’s rest day';
          }
        }

        const adjustment = computeDailyWorkoutAdjustment({
          sleepQuality,
          sleepHours: resolvedHours,
          soreness,
          personality: state.profile.atlasPersonality,
          todaySessionName,
          isRestDay,
          overrideMode,
        });

        const entry: DailyCheckIn = {
          id: `checkin_${todayKey}`,
          dateKey: todayKey,
          sleepQuality,
          sleepHours: resolvedHours,
          soreness,
          ...(notes?.trim() ? { notes: notes.trim().slice(0, 160) } : {}),
          recordedAt: new Date().toISOString(),
          adjustment,
        };

        set((s) => ({
          dailyCheckIns: [entry, ...s.dailyCheckIns.filter((c) => c.dateKey !== todayKey)].slice(
            0,
            60
          ),
        }));

        return entry;
      },

      setGoalPlan: (plan) => set({ goalPlan: plan }),

      clearGoalPlan: () => set({ goalPlan: null }),

      saveWeeklyReport: ({ summary, plateaus, wins, nextWeekFocus, suggestedAdjustment }) => {
        const state = get();
        const todayKey = getLocalDateKey();
        const analysis = analyzeWeeklyTrainingAndPlateaus({
          workoutLogs: state.workoutLogs,
          workoutSessions: state.workoutSessions,
          habits: state.habits,
          completions: state.completions,
          checkIns: state.dailyCheckIns,
          weightHistory: state.weightHistory,
          profile: state.profile,
          todayKey,
        });

        const resolvedPlateaus =
          plateaus.length > 0
            ? plateaus
            : analysis.plateaus.map((p) => `${p.exerciseName}: ${p.suggestion}`);
        const resolvedWins = wins.length > 0 ? wins : analysis.wins;

        const report: WeeklyReport = {
          id: `report_${analysis.weekStartKey}_${Date.now()}`,
          weekStartKey: analysis.weekStartKey,
          weekEndKey: analysis.weekEndKey,
          generatedAt: new Date().toISOString(),
          summary: summary.trim(),
          plateaus: resolvedPlateaus,
          wins: resolvedWins,
          nextWeekFocus: nextWeekFocus.trim(),
          ...(suggestedAdjustment?.trim()
            ? { suggestedAdjustment: suggestedAdjustment.trim() }
            : {}),
          metrics: {
            workoutsCompleted: analysis.workoutsCompleted,
            workoutsTarget: analysis.workoutsTarget,
            habitCompletionPct: analysis.habitCompletionPct,
            avgSleepHours: analysis.avgSleepHours,
            weightDeltaKg: analysis.weightDeltaKg,
          },
        };

        set((s) => ({
          weeklyReports: [
            report,
            ...s.weeklyReports.filter((r) => r.weekStartKey !== report.weekStartKey),
          ].slice(0, 24),
        }));

        return report;
      },

      dismissFloatingXp: (id) =>
        set((s) => ({
          floatingXpQueue: s.floatingXpQueue.filter((item) => item.id !== id),
        })),

      dismissLevelUp: () => set({ pendingLevelUp: null }),
    }),
    {
      name: BRACE_STORAGE_KEY,
      version: BRACE_STORE_VERSION,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState: unknown, version: number) =>
        migratePersistedBraceState(
          persistedState,
          version,
          DEFAULT_EMPTY_PROFILE
        ) as unknown as BraceState,
      onRehydrateStorage: () => (state) => {
        if (state) {
          soundService.setEnabled(state.soundEffectsEnabled);
          if (!Array.isArray(state.habits)) state.habits = [];
          if (!Array.isArray(state.completions)) state.completions = [];
          if (!Array.isArray(state.workoutSessions)) state.workoutSessions = [];
          if (!Array.isArray(state.workoutLogs)) state.workoutLogs = [];
          if (!Array.isArray(state.xpEvents)) state.xpEvents = [];
          if (!Array.isArray(state.chatMessages)) state.chatMessages = [];
          if (!Array.isArray(state.customWorkouts)) state.customWorkouts = [];
          if (!Array.isArray(state.customSplits)) state.customSplits = [];
          if (!Array.isArray(state.atlasChangeLog)) state.atlasChangeLog = [];
          if (!Array.isArray(state.weightHistory)) state.weightHistory = [];
          if (!Array.isArray(state.dailyCheckIns)) state.dailyCheckIns = [];
          if (state.goalPlan === undefined) state.goalPlan = null;
          if (!Array.isArray(state.weeklyReports)) state.weeklyReports = [];
          if (!state.weekdaySelectionBySplit || typeof state.weekdaySelectionBySplit !== 'object') {
            state.weekdaySelectionBySplit = {};
          }
          if (!state.weeklyOverrides || typeof state.weeklyOverrides !== 'object') {
            state.weeklyOverrides = {};
          }
          if (!state.exerciseSwaps || typeof state.exerciseSwaps !== 'object') {
            state.exerciseSwaps = {};
          }
          if (
            !state.splitChatMessagesBySplitId ||
            typeof state.splitChatMessagesBySplitId !== 'object'
          ) {
            state.splitChatMessagesBySplitId = {};
          }
          state.habits = state.habits.filter((h) => h.id !== 'pushups-camera');
          // Expire any pending Atlas confirmation cards when app reopens / reloads
          const hasPending = state.chatMessages.some(
            (m) => m?.proposal?.status === 'pending'
          );
          if (hasPending) {
            state.chatMessages = state.chatMessages.map((m) =>
              m?.proposal?.status === 'pending'
                ? { ...m, proposal: { ...m.proposal, status: 'expired' } }
                : m
            );
          }
          if (state.atlasChangeLog.length > 0) {
            state.atlasChangeLog = pruneChangeLog(state.atlasChangeLog);
          }
        }
      },
      partialize: (state) => ({
        profile: state.profile,
        habits: state.habits,
        completions: state.completions,
        workoutSessions: state.workoutSessions,
        workoutLogs: state.workoutLogs,
        xpEvents: state.xpEvents,
        chatMessages: state.chatMessages,
        allowAtlasEdits: state.allowAtlasEdits,
        customWorkouts: state.customWorkouts,
        atlasChangeLog: state.atlasChangeLog,
        hasShownAtlasUndoTip: state.hasShownAtlasUndoTip,
        activeSplitId: state.activeSplitId,
        customSplits: state.customSplits,
        splitStartDateKey: state.splitStartDateKey,
        weekdaySelectionBySplit: state.weekdaySelectionBySplit,
        weeklyOverrides: state.weeklyOverrides,
        exerciseSwaps: state.exerciseSwaps,
        soundEffectsEnabled: state.soundEffectsEnabled,
        reduceMotion: state.reduceMotion,
        badgeRotateHintSeen: state.badgeRotateHintSeen,
        weightHistory: state.weightHistory,
        dailyCheckIns: state.dailyCheckIns,
        goalPlan: state.goalPlan,
        weeklyReports: state.weeklyReports,
      }),
    }
  )
);
