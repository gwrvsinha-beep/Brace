import test from 'node:test';
import assert from 'node:assert/strict';
import type { UserProfile } from '../types/brace';
import { SPLIT_EDITOR_DRAFT_PREFIX } from './splitMetadata';
import {
  BRACE_STORAGE_KEY,
  BRACE_STORE_VERSION,
  consumeUrlResetFlag,
  isTargetResetUser,
  migratePersistedBraceState,
} from './storeMigration';

const EMPTY_PROFILE: UserProfile = {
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
  createdAt: '2026-01-01T00:00:00.000Z',
  healthCaution: false,
};

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    has(key: string) {
      return map.has(key);
    },
  };
}

test('isTargetResetUser matches gowrav variants case-insensitively and rejects others', () => {
  assert.equal(isTargetResetUser('gowrav'), true);
  assert.equal(isTargetResetUser('Gowrav Sinha'), true);
  assert.equal(isTargetResetUser('GWRV'), true);
  assert.equal(isTargetResetUser('Jordan'), false);
  assert.equal(isTargetResetUser(''), false);
  assert.equal(isTargetResetUser(undefined), false);
});

test('migratePersistedBraceState wipes legacy v9 gowrav data and draft splits cleanly', () => {
  const storage = createMemoryStorage({
    [`${SPLIT_EDITOR_DRAFT_PREFIX}ppl`]: '{"id":"ppl"}',
    other_unrelated_key: 'keep-me',
  });

  const migrated = migratePersistedBraceState(
    {
      profile: {
        ...EMPTY_PROFILE,
        name: 'Gowrav',
        onboardingCompleted: true,
      },
      habits: [{ id: 'h1', title: 'Creatine' }],
      xpEvents: [{ id: 'xp1', amount: 150 }],
      workoutLogs: [{ id: 'wl1' }],
      chatMessages: [{ id: 'm1', role: 'user', content: 'hi' }],
      activeSplitId: 'ppl',
      goalPlan: { id: 'gp1' },
      dailyCheckIns: [{ id: 'ci1' }],
      weeklyReports: [{ id: 'wr1' }],
    },
    9,
    EMPTY_PROFILE,
    storage
  ) as Record<string, unknown>;

  const profile = migrated.profile as UserProfile;
  assert.equal(profile.onboardingCompleted, false);
  assert.equal(profile.name, '');
  assert.deepEqual(migrated.habits, []);
  assert.deepEqual(migrated.xpEvents, []);
  assert.deepEqual(migrated.workoutLogs, []);
  assert.deepEqual(migrated.chatMessages, []);
  assert.equal(migrated.activeSplitId, null);
  assert.equal(migrated.goalPlan, null);
  assert.deepEqual(migrated.dailyCheckIns, []);
  assert.deepEqual(migrated.weeklyReports, []);
  assert.equal(storage.has(`${SPLIT_EDITOR_DRAFT_PREFIX}ppl`), false);
  assert.equal(storage.has('other_unrelated_key'), true);
});

test('migratePersistedBraceState preserves non-gowrav v9 users and v10 gowrav sessions', () => {
  const jordanState = migratePersistedBraceState(
    {
      profile: { ...EMPTY_PROFILE, name: 'Jordan', onboardingCompleted: true },
      habits: [
        { id: 'h1', title: 'Hydrate' },
        { id: 'pushups-camera', title: 'Legacy' },
      ],
      pushupChallenge: { active: true },
    },
    9,
    EMPTY_PROFILE,
    null
  ) as Record<string, unknown>;

  assert.equal((jordanState.profile as UserProfile).name, 'Jordan');
  assert.equal((jordanState.habits as Array<{ id: string }>).length, 1);
  assert.equal('pushupChallenge' in jordanState, false);

  const v10Gowrav = migratePersistedBraceState(
    {
      profile: { ...EMPTY_PROFILE, name: 'Gowrav', onboardingCompleted: true },
      xpEvents: [{ id: 'xp_new', amount: 50 }],
    },
    BRACE_STORE_VERSION,
    EMPTY_PROFILE,
    null
  ) as Record<string, unknown>;

  assert.equal((v10Gowrav.profile as UserProfile).name, 'Gowrav');
  assert.equal((v10Gowrav.xpEvents as Array<{ id: string }>).length, 1);
});

test('consumeUrlResetFlag clears persisted storage, split drafts, and strips reset query param', () => {
  const storage = createMemoryStorage({
    [BRACE_STORAGE_KEY]: '{"state":{"profile":{"name":"Gowrav"}}}',
    [`${SPLIT_EDITOR_DRAFT_PREFIX}arnold`]: '{"id":"arnold"}',
  });
  let replacedUrl = '';
  const fakeWindow = {
    location: { href: 'https://example.com/?reset=1&screen=atlas#top' } as unknown as Location,
    history: {
      replaceState: (_data: unknown, _unused: string, url?: string | URL | null) => {
        replacedUrl = String(url ?? '');
      },
    } as unknown as History,
    localStorage: storage as unknown as Storage,
  };

  const didReset = consumeUrlResetFlag(fakeWindow);
  assert.equal(didReset, true);
  assert.equal(storage.has(BRACE_STORAGE_KEY), false);
  assert.equal(storage.has(`${SPLIT_EDITOR_DRAFT_PREFIX}arnold`), false);
  assert.equal(replacedUrl, '/?screen=atlas#top');
});
