import type { UserProfile } from '../types/brace';
import { clearAllSplitEditorDrafts } from './splitMetadata';

export const BRACE_STORAGE_KEY = 'brace-app-storage-v1';
export const BRACE_STORE_VERSION = 10;

type StorageLike = Pick<Storage, 'length' | 'key' | 'removeItem'>;

export function isTargetResetUser(name: unknown): boolean {
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  return /gowrav|gwrv/i.test(trimmed);
}

export function buildFreshPersistedResetState(
  defaultEmptyProfile: UserProfile
): Record<string, unknown> {
  return {
    profile: {
      ...defaultEmptyProfile,
      reminders: { ...defaultEmptyProfile.reminders },
      bodyStats: { ...defaultEmptyProfile.bodyStats },
      createdAt: new Date().toISOString(),
    },
    habits: [],
    completions: [],
    workoutSessions: [],
    workoutLogs: [],
    xpEvents: [],
    chatMessages: [],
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
    soundEffectsEnabled: true,
    reduceMotion: false,
    badgeRotateHintSeen: false,
    weightHistory: [],
    dailyCheckIns: [],
    goalPlan: null,
    weeklyReports: [],
  };
}

export function migratePersistedBraceState(
  persistedState: unknown,
  version: number,
  defaultEmptyProfile: UserProfile,
  storage: StorageLike | null | undefined =
    typeof window !== 'undefined' ? window.localStorage : null
): unknown {
  if (!persistedState || typeof persistedState !== 'object') {
    return persistedState;
  }

  const raw = { ...(persistedState as Record<string, unknown>) };
  const rawProfile =
    raw.profile && typeof raw.profile === 'object'
      ? (raw.profile as Record<string, unknown>)
      : null;

  if (version < BRACE_STORE_VERSION && isTargetResetUser(rawProfile?.name)) {
    clearAllSplitEditorDrafts(storage);
    return buildFreshPersistedResetState(defaultEmptyProfile);
  }

  delete raw.pushupChallenge;
  delete raw.pushupDays;
  delete raw.pushupSessions;
  delete raw.activePushupSession;
  delete raw.lastPushupReport;
  if (Array.isArray(raw.habits)) {
    raw.habits = raw.habits.filter(
      (h) => !(h && typeof h === 'object' && (h as { id?: unknown }).id === 'pushups-camera')
    );
  }
  return raw;
}

export function consumeUrlResetFlag(
  win: Pick<Window, 'location' | 'history' | 'localStorage'> | undefined =
    typeof window !== 'undefined' ? window : undefined
): boolean {
  if (!win) return false;
  try {
    const url = new URL(win.location.href);
    if (url.searchParams.get('reset') !== '1') {
      return false;
    }

    try {
      win.localStorage?.removeItem(BRACE_STORAGE_KEY);
      clearAllSplitEditorDrafts(win.localStorage);
    } catch {
      // Ignore storage errors
    }

    url.searchParams.delete('reset');
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    win.history?.replaceState?.(null, '', nextUrl);
    return true;
  } catch {
    return false;
  }
}
