import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { TRAINING_SPLITS } from '../data/splits.ts';
import type { CustomSplit, UserProfile } from '../types/brace';
import {
  SPLIT_IMAGE_MAP,
  buildEditedCustomSplitFromAtlas,
  cloneSplitForEditing,
  getSplitImageObjectClass,
  getSplitImageSrc,
  getSplitShortLine,
  getSplitWhyItWorks,
  isSplitImageLoaded,
  markSplitImageLoaded,
  preloadSplitImages,
  resolveEffectiveSplitList,
  validateEditableSplit,
} from './splitMetadata.ts';

const TEST_PROFILE: UserProfile = {
  name: 'Jordan',
  goal: 'build_muscle',
  experience: 'intermediate',
  daysPerWeek: 4,
  equipment: 'dumbbells',
  injuriesOrLimits: '',
  ageRange: '30_44',
  bodyStats: { heightCm: 178, weightKg: 76 },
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
  createdAt: '2026-11-01T00:00:00.000Z',
};

test('all 13 built-in splits have taglines/explanations and all 13 mapped exercise images exist on disk', () => {
  assert.equal(TRAINING_SPLITS.length, 13);
  assert.equal(Object.keys(SPLIT_IMAGE_MAP).length, 13);
  assert.ok(SPLIT_IMAGE_MAP['split-3-ppl-1x']);
  assert.ok(SPLIT_IMAGE_MAP['split-6-arnold']);

  for (const split of TRAINING_SPLITS) {
    const imgSrc = getSplitImageSrc(split);
    assert.ok(imgSrc, `Expected image path for ${split.id}`);
    assert.equal(imgSrc, SPLIT_IMAGE_MAP[split.id]);
    const relPath = imgSrc.replace(/^\//, '');
    const diskPath = relPath.startsWith('src/')
      ? path.join(process.cwd(), relPath)
      : path.join(process.cwd(), 'public', relPath);
    assert.ok(fs.existsSync(diskPath), `Missing image asset on disk: ${diskPath}`);
    assert.ok(getSplitImageObjectClass(split).length > 0);
    assert.ok(getSplitShortLine(split).length > 5);
    assert.ok(getSplitWhyItWorks(split).length > 30);
  }
});

test('preloadSplitImages is safe in Node and loaded-state cache tracks image URLs', () => {
  assert.doesNotThrow(() => preloadSplitImages());
  const pplUrl = SPLIT_IMAGE_MAP['split-3-ppl-1x'];
  assert.equal(isSplitImageLoaded(pplUrl), false);
  markSplitImageLoaded(pplUrl);
  assert.equal(isSplitImageLoaded(pplUrl), true);
});

test('cloneSplitForEditing deep-clones built-in split without mutating template and preserves baseSplitId', () => {
  const builtin = TRAINING_SPLITS.find((s) => s.id === 'split-4-upper-lower')!;
  const cloned = cloneSplitForEditing({ split: builtin, profile: TEST_PROFILE });

  assert.equal(cloned.isCustom, true);
  assert.equal(cloned.baseSplitId, builtin.id);
  assert.equal(cloned.id, builtin.id);

  // Mutating clone leaves read-only built-in untouched
  cloned.name = 'Modified Upper Lower';
  const trainDay = cloned.schedule.find((d) => !d.isRest && d.session)!;
  assert.ok((trainDay.session!.customExercises?.length ?? 0) >= 4);
  trainDay.session!.customExercises = [];
  assert.equal(builtin.name, 'Upper / Lower');
  assert.equal(builtin.schedule[0].session?.customExercises, undefined);
});

test('validateEditableSplit blocks saving if any session has 0 exercises', () => {
  const builtin = TRAINING_SPLITS.find((s) => s.id === 'split-3-full-body')!;
  const draft: CustomSplit = cloneSplitForEditing({ split: builtin, profile: TEST_PROFILE });
  assert.equal(validateEditableSplit(draft).isValid, true);

  const firstSessionDay = draft.schedule.find((d) => !d.isRest && d.session)!;
  firstSessionDay.session!.customExercises = [];
  const res = validateEditableSplit(draft);
  assert.equal(res.isValid, false);
  assert.ok(res.errors.some((e) => e.includes('0 exercises')));
});

test('resolveEffectiveSplitList overlays customized built-in splits and lists user splits cleanly', () => {
  const builtin = TRAINING_SPLITS.find((s) => s.id === 'split-4-phul')!;
  const customized = cloneSplitForEditing({ split: builtin, profile: TEST_PROFILE });
  customized.name = 'PHUL Dumbbell';

  const { effectiveBuiltins, userSplits } = resolveEffectiveSplitList([customized]);
  assert.equal(effectiveBuiltins.length, 13);
  assert.equal(
    effectiveBuiltins.find((s) => s.id === 'split-4-phul')?.name,
    'PHUL Dumbbell'
  );
  assert.equal(userSplits.length, 1);
  assert.equal(userSplits[0].baseSplitId, 'split-4-phul');
});

test('buildEditedCustomSplitFromAtlas preserves baseSplitId, marks edited sessions/exercises, and handles rest days', () => {
  const builtin = TRAINING_SPLITS.find((s) => s.id === 'split-4-upper-lower')!;
  const trainingDays = builtin.schedule.filter((d) => !d.isRest && d.session);
  const firstDay = trainingDays[0];
  const lastDay = trainingDays[trainingDays.length - 1];

  const edited = buildEditedCustomSplitFromAtlas({
    sourceSplit: builtin,
    profile: TEST_PROFILE,
    args: {
      splitId: builtin.id,
      newSplitName: 'Shoulder-Friendly Upper/Lower',
      editedSessions: [
        {
          weekday: firstDay.weekday,
          sessionName: 'Upper A (Joint Safe)',
          customExercises: [
            { exerciseId: 'ex-db-bench', sets: 3, reps: '8-10', restSeconds: 90 },
            { exerciseId: 'ex-db-row', sets: 4, reps: '10-12', restSeconds: 90 },
          ],
        },
        {
          weekday: lastDay.weekday,
          isRest: true,
        },
      ],
    },
  });

  assert.equal(edited.isCustom, true);
  assert.equal(edited.baseSplitId, builtin.id);
  assert.equal(edited.source, 'atlas');
  assert.equal(edited.editedByAtlas, true);
  assert.equal(edited.name, 'Shoulder-Friendly Upper/Lower');
  assert.equal(edited.daysPerWeek, trainingDays.length - 1);

  const patchedFirst = edited.schedule.find((d) => d.weekday === firstDay.weekday)!;
  assert.equal(patchedFirst.isRest, false);
  assert.equal(patchedFirst.session?.name, 'Upper A (Joint Safe)');
  assert.equal(patchedFirst.session?.editedByAtlas, true);
  assert.equal(patchedFirst.session?.customExercises?.length, 2);
  assert.equal(patchedFirst.session?.customExercises?.[0].editedByAtlas, true);

  const untouchedSecond = edited.schedule.find((d) => d.weekday === trainingDays[1].weekday)!;
  assert.equal(untouchedSecond.session?.editedByAtlas, undefined);

  const turnedRest = edited.schedule.find((d) => d.weekday === lastDay.weekday)!;
  assert.equal(turnedRest.isRest, true);
  assert.equal(turnedRest.session, null);
});
