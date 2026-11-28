import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { buildMilestoneCongratulation } from '../atlas/systemPrompt';
import { createSampleDataset } from '../data/seedData';
import { TRAINING_SPLITS } from '../data/splits';
import { atlasService } from '../services/atlasService';
import { habitService } from '../services/habitService';
import { notificationService } from '../services/notificationService';
import { soundService } from '../services/soundService';
import {
  computeTotalVolume,
  findSplitById,
  getCompletedSessionsThisWeek,
  getLocalWeekStartKey,
  recommendSplitForProfile,
  resolveActiveWeekDays,
  type WeeklyOverridesMap,
} from '../services/splitService';
import type {
  AtlasPersonality,
  ChatMessage,
  CustomSplit,
  ExerciseWorkoutLog,
  Habit,
  HabitCategory,
  HabitCompletionRecord,
  HabitDifficulty,
  LevelDefinition,
  ReminderSettings,
  Session,
  TabId,
  UnitSystem,
  UserProfile,
  WeekdayId,
  Workout,
  WorkoutLog,
  WorkoutSessionRecord,
  XpEvent,
} from '../types/brace';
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

export interface BraceState {
  activeTab: TabId;
  activeSubView: 'none' | 'habits' | 'levels';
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

  // Navigation
  setActiveTab: (tab: TabId) => void;
  setActiveSubView: (view: 'none' | 'habits' | 'levels') => void;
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
    >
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
  }) => void;
  updateHabit: (
    habitId: string,
    patch: Partial<Pick<Habit, 'title' | 'category' | 'difficulty' | 'trigger' | 'accepted'>>
  ) => void;
  deleteHabit: (habitId: string) => void;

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

  // Atlas Chat
  sendAtlasMessage: (content: string) => Promise<void>;
  retryAtlasMessage: (failedMessageId: string) => Promise<void>;
  clearChat: () => void;

  // Profile & Settings
  updateProfilePatch: (patch: Partial<UserProfile>) => void;
  setUnits: (units: UnitSystem) => void;
  setAtlasPersonality: (personality: AtlasPersonality) => void;
  updateReminders: (patch: Partial<ReminderSettings>) => void;
  setSoundEffectsEnabled: (enabled: boolean) => void;
  setReduceMotion: (enabled: boolean) => void;
  resetAllData: () => void;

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
> {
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
  };
}

const initialSeed = getInitialHydration();

export const useBraceStore = create<BraceState>()(
  persist(
    (set, get) => ({
      activeTab: 'home',
      activeSubView: 'none',
      activeWorkoutId: null,
      activeSplitSession: null,
      lastCompletedSummary: null,
      atlasTyping: false,
      streamingReply: '',
      atlasDraftPrefill: null,
      customSplits: [],
      splitStartDateKey: null,
      weekdaySelectionBySplit: {},
      weeklyOverrides: {},
      exerciseSwaps: {},
      floatingXpQueue: [],
      pendingLevelUp: null,
      soundEffectsEnabled: true,
      reduceMotion: false,

      ...initialSeed,

      setActiveTab: (tab) => set({ activeTab: tab, activeSubView: 'none' }),
      setActiveSubView: (view) => set({ activeSubView: view }),
      startWorkout: (workoutId) =>
        set({ activeWorkoutId: workoutId, activeSplitSession: null, lastCompletedSummary: null }),
      startSplitSession: (splitId, weekday, session) =>
        set({
          activeWorkoutId: null,
          activeSplitSession: { splitId, weekday, session },
          lastCompletedSummary: null,
        }),
      exitWorkout: () => set({ activeWorkoutId: null, activeSplitSession: null }),
      clearWorkoutSummary: () => set({ lastCompletedSummary: null }),
      setAtlasDraftPrefill: (text) => set({ atlasDraftPrefill: text }),

      completeOnboarding: (input) => {
        const nowIso = new Date().toISOString();
        const profile: UserProfile = {
          ...DEFAULT_EMPTY_PROFILE,
          ...input,
          weeklyWorkoutTarget: input.daysPerWeek,
          onboardingCompleted: true,
          createdAt: nowIso,
        };
        const generatedHabits = habitService.generateInitialHabits(profile);
        const introMessage: ChatMessage = {
          id: `atlas_intro_${Date.now()}`,
          role: 'atlas',
          content: `Good to meet you, ${profile.name}. I set up ${generatedHabits.length} daily habits tailored to your ${profile.goal.replace(/_/g, ' ')} goal. How are you feeling about training today?`,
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
          splitStartDateKey: getLocalDateKey(),
          activeTab: 'home',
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
          if (state.profile.reminders.enabled && state.profile.reminders.levelUpAlerts) {
            notificationService.sendLocalNotification(
              `Level ${leveledUp.level}: ${leveledUp.name} Unlocked`,
              atlasCongrats
            );
          }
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
        const exists = state.customSplits.some((s) => s.id === customSplit.id);
        const updatedList = exists
          ? state.customSplits.map((s) => (s.id === customSplit.id ? customSplit : s))
          : [...state.customSplits, customSplit];

        set({
          customSplits: updatedList,
          ...(activateNow
            ? {
                activeSplitId: customSplit.id,
                splitStartDateKey: getLocalDateKey(),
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

        // Append user message and begin streaming without persisting incomplete Atlas text
        const nextHistory = [...historyBeforeUser, userMsg];
        set({ chatMessages: nextHistory, atlasTyping: true, streamingReply: '' });

        const todayKey = getLocalDateKey();
        const totalXp = sumXpEvents(state.xpEvents);
        const streak = computeHabitStreak(state.completions, state.habits);
        const activeSplitObj = findSplitById(state.activeSplitId, state.customSplits);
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
            name: activeSplitObj.name,
            todaySession:
              todayDay && !todayDay.isRest && todayDay.session
                ? todayDay.session.name
                : 'Rest day',
            sessionsCompletedThisWeek: getCompletedSessionsThisWeek(state.workoutLogs, todayKey),
            weeklyTarget: activeSplitObj.daysPerWeek,
          };
        }

        const contextBlock = atlasService.buildContextBlock({
          profile: state.profile,
          totalXp,
          currentStreak: streak,
          habits: state.habits,
          completions: state.completions,
          workoutSessions: state.workoutSessions,
          fullHistory: historyBeforeUser,
          activeSplit: activeSplitSummary,
          todayKey,
        });

        try {
          const response = await atlasService.sendMessageStream({
            userMessage: content,
            historyBeforeUser,
            contextBlock,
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

        // Remove the failed error card and find history up to (but excluding) the last matching user message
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

        const todayKey = getLocalDateKey();
        const totalXp = sumXpEvents(state.xpEvents);
        const streak = computeHabitStreak(state.completions, state.habits);
        const activeSplitObj = findSplitById(state.activeSplitId, state.customSplits);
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
            name: activeSplitObj.name,
            todaySession:
              todayDay && !todayDay.isRest && todayDay.session
                ? todayDay.session.name
                : 'Rest day',
            sessionsCompletedThisWeek: getCompletedSessionsThisWeek(state.workoutLogs, todayKey),
            weeklyTarget: activeSplitObj.daysPerWeek,
          };
        }

        const contextBlock = atlasService.buildContextBlock({
          profile: state.profile,
          totalXp,
          currentStreak: streak,
          habits: state.habits,
          completions: state.completions,
          workoutSessions: state.workoutSessions,
          fullHistory: historyBeforeUser,
          activeSplit: activeSplitSummary,
          todayKey,
        });

        try {
          const response = await atlasService.sendMessageStream({
            userMessage: target.retryPrompt,
            historyBeforeUser,
            contextBlock,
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

      updateProfilePatch: (patch) =>
        set((s) => ({ profile: { ...s.profile, ...patch } })),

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

      resetAllData: () => {
        soundService.setEnabled(true);
        set({
          activeTab: 'home',
          activeSubView: 'none',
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
        });
      },

      dismissFloatingXp: (id) =>
        set((s) => ({
          floatingXpQueue: s.floatingXpQueue.filter((item) => item.id !== id),
        })),

      dismissLevelUp: () => set({ pendingLevelUp: null }),
    }),
    {
      name: 'brace-app-storage-v1',
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (state) => {
        if (state) {
          soundService.setEnabled(state.soundEffectsEnabled);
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
        activeSplitId: state.activeSplitId,
        customSplits: state.customSplits,
        splitStartDateKey: state.splitStartDateKey,
        weekdaySelectionBySplit: state.weekdaySelectionBySplit,
        weeklyOverrides: state.weeklyOverrides,
        exerciseSwaps: state.exerciseSwaps,
        soundEffectsEnabled: state.soundEffectsEnabled,
        reduceMotion: state.reduceMotion,
      }),
    }
  )
);
