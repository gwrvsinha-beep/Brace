import { TRAINING_SPLITS, WEEKDAYS_ORDERED } from '../data/splits.ts';
import {
  buildSessionExercises,
  validateCustomSplit,
} from '../services/splitService.ts';
import type {
  CustomSplit,
  MuscleGroup,
  Session,
  SessionExerciseSpec,
  Split,
  SplitDay,
  SplitSource,
  UserProfile,
  WeekdayId,
} from '../types/brace';

export const SPLIT_IMAGE_MAP: Record<string, string> = {
  'split-3-full-body':
    '/assets/aistudio/Meta_AI_AQMAnIf8sasssmYYBerlOTrfUiOgwkAcT8CEn-D-NpBllvPhZe7tbQodWW3z426lj0ZUggx7sRudVAjFjhj98_jSXbhA_20261204_151146_6d86769a.jpg',
  'split-3-ppl-1x':
    '/assets/aistudio/Meta_AI_AQMEoV8rqE-IWJmQb9HaqryG87zxYG_oZhsykbPk59S0HFdfrMorrxEeOISnOJ3HpJwKsLLvQFyRuVkMxKGrryapbI8i_20261204_152857_c1b2104a.jpg',
  'split-4-upper-lower':
    '/assets/aistudio/Meta_AI_526563970_1564302948168382_7438931926628815292_n_20261204_151154_d8689544.jpg',
  'split-4-push-pull':
    '/assets/aistudio/Meta_AI_AQOIO2-BPCB3BXUv0NvKpFx_5VgSRvvC4s4C_2zD-neUaXUiLcwzClGbTtlp14HaHKhkKjxA_uxdP5hi-Vw5hYqbRTaq_20261204_151213_eb5030b3.jpg',
  'split-4-torso-limbs':
    '/assets/aistudio/Meta_AI_AQNIF7Y5_HbsnEBjGmZ_J9lLPB0JUYx8QTMgYGljYGARyWVy0QwCZXRVw1PZTTiX2lhsC3SMOr7VL8XNJBElJLX8ZJ5A_20261204_151241_8b24e275.jpg',
  'split-4-phul':
    '/assets/aistudio/Meta_AI_AQM3Naexdy1oWd0KFsnPrN98P8J4sGiP7IUl2mxzSBc4EPXfLm3gH0iJa6wyR2bHKx48nFqnTPA6bao8b6BqnYnRiZrt_20261204_151252_005fdc91.jpg',
  'split-5-bro-split':
    '/assets/aistudio/Meta_AI_AQNh3JceaQFIeL1Eny0ktLcZESkbDB4a8dmQqNMV2os93eLaI5t5tx0urel2_pf4YODk2L_ro8bi-P3tdemkE3l0Uoqt_20261204_151258_f181443c.jpg',
  'split-5-ppl-ul':
    '/assets/aistudio/Meta_AI_AQOEEtN2xKZYy-QzvJuOnPgjRyE_ChzZ3Y5DMllK0x210dhcEr8O6W9S14vZfJSbaWiKnJ_CKY4X3QAmbjaRMKXfk0jb_20261204_151316_36794cd2.jpg',
  'split-5-ul-ppl':
    '/assets/aistudio/Meta_AI_AQPruyHja7e8EuJlM78fopnq3Ihv-te2FY3vpGtSFZXcMp5iUqVr3DqWM_vuM2ecnrklXkSUMfCIJnmggpbO2UsHB3Vq_20261204_151324_82dd1d09.jpg',
  'split-5-phat':
    '/assets/aistudio/Meta_AI_AQN0m3rhLly55d8qVolHw_yHKCy9l4-GnXculPs9AS3ut---OQJrKZf60_WRmdf7IEb8kReXtj9ktyovjJSUQeH95Sh3_20261204_151333_c5c29515.jpg',
  'split-6-ppl-2x':
    '/assets/aistudio/Meta_AI_AQN7NbzTOnpPNQKTJn8tmPKZgNSOcHzHPoiZ27YRSdhj6-wjTeueHN_o6A1VC_P8Esi8LjKAMeG3GUiEsm-mQpS6kcgK_20261204_151749_e921ad98.jpg',
  'split-6-arnold':
    '/src/assets/images/arnold_lateral_raise_1796379315777.jpg',
  'split-6-arnold-ppl':
    '/assets/aistudio/Meta_AI_AQPaQeynOB0X2RudT3mWBr9GyydYNAZ2S-toBMAClvr2H_xp2mCyUuFY1hcI7pTW0ylZ_9RuEzeVCCijTMugTBPXfBJc_20261204_151351_939e2ab0.jpg',
};

const SPLIT_IMAGE_POSITION: Record<string, string> = {
  'split-3-full-body': 'object-[center_32%]',
  'split-3-ppl-1x': 'object-center',
  'split-4-upper-lower': 'object-[center_18%]',
  'split-4-push-pull': 'object-[center_28%]',
  'split-4-torso-limbs': 'object-[center_20%]',
  'split-4-phul': 'object-[center_35%]',
  'split-5-bro-split': 'object-[center_45%]',
  'split-5-ppl-ul': 'object-[center_18%] brightness-[0.82] contrast-[1.06]',
  'split-5-ul-ppl': 'object-[center_22%]',
  'split-5-phat': 'object-[center_35%]',
  'split-6-ppl-2x': 'object-center',
  'split-6-arnold': 'object-[center_22%]',
  'split-6-arnold-ppl': 'object-[center_18%]',
};

export const SPLIT_SHORT_LINES: Record<string, string> = {
  'split-3-full-body': 'Whole body, 3 days. Simple and effective.',
  'split-3-ppl-1x': 'Push, pull, legs. Rest between.',
  'split-4-upper-lower': 'Upper, lower, twice a week.',
  'split-4-push-pull': 'Pushing muscles vs pulling muscles.',
  'split-4-torso-limbs': 'Torso days, then arms and legs.',
  'split-4-phul': 'Heavy power days, then size days.',
  'split-5-bro-split': 'One muscle group a day.',
  'split-5-ppl-ul': 'Push, pull, legs, then upper and lower.',
  'split-5-ul-ppl': 'Same mix, smarter rest.',
  'split-5-phat': 'Power first, then size.',
  'split-6-ppl-2x': 'PPL twice a week.',
  'split-6-arnold': 'Chest and back, shoulders and arms, legs.',
  'split-6-arnold-ppl': 'PPL, then the Arnold split.',
};

export const SPLIT_WHY_IT_WORKS: Record<string, string> = {
  'split-3-full-body':
    'Hitting each major movement pattern three times a week builds strength and technique quickly without crowding your calendar. Built-in rest days between sessions give joints and muscles plenty of time to recover.',
  'split-3-ppl-1x':
    'Grouping pushing, pulling, and lower-body lifts keeps every session focused while minimizing overlapping fatigue. Spacing three weekly workouts gives you predictable recovery between hard efforts.',
  'split-4-upper-lower':
    'Training each muscle twice weekly hits a proven sweet spot for hypertrophy and strength gains. A mid-week rest day keeps pressing and lower-body volume high without burning out your lower back.',
  'split-4-push-pull':
    'Pairing pushing and pulling patterns across four days lets you train quads and hamstrings fresh on separate sessions. Alternating emphasis keeps daily workload steady and easy to recover from.',
  'split-4-torso-limbs':
    'Grouping chest, back, and shoulders together frees up dedicated energy for arms and legs on limb days. Four focused sessions distribute systemic fatigue cleanly across the week.',
  'split-4-phul':
    'Starting the week with heavy lower-rep compound lifts drives maximal strength adaptation. Following up with moderate-rep hypertrophy sessions adds muscle volume without stalling recovery.',
  'split-5-bro-split':
    'Dedicating each training day to a single primary region lets you bring fresh intensity to every exercise. Weekend rest days wrap up high-focus work with ample recovery.',
  'split-5-ppl-ul':
    'Running Push, Pull, and Legs early pairs heavy movement focus with an upper-lower finisher to hit muscles twice a week. The Thursday rest day resets fatigue before Friday and Saturday.',
  'split-5-ul-ppl':
    'Front-loading Upper and Lower sessions puts your heaviest full-region work at peak energy early in the week. Wednesday rest bridges smoothly into three targeted Push, Pull, and Legs days.',
  'split-5-phat':
    'Combining two heavy power days with three high-volume hypertrophy days develops both strength and size. Placing rest on Wednesday and Sunday helps handle the demanding five-day workload.',
  'split-6-ppl-2x':
    'Rotating Push, Pull, and Legs twice per week doubles weekly stimulus while keeping individual workouts concise. Each muscle gets 48 to 72 hours to recover before its next turn.',
  'split-6-arnold':
    'Pairing chest with back and shoulders with arms creates natural antagonist balance and crisp pump-focused sessions. High weekly frequency rewards consistent lifters who recover well.',
  'split-6-arnold-ppl':
    'Blending Push, Pull, Legs with the classic Arnold layout changes angles and pairings mid-week to prevent staleness. Six structured sessions hit every muscle twice before Sunday recovery.',
};

export function getSplitBaseId(split: Split | CustomSplit): string {
  const cs = split as Partial<CustomSplit>;
  if (cs.baseSplitId) return cs.baseSplitId;
  return split.id;
}

export function isCustomizedBuiltinSplit(split: Split | CustomSplit): boolean {
  const cs = split as Partial<CustomSplit>;
  return Boolean(cs.baseSplitId) || TRAINING_SPLITS.some((b) => b.id === split.id && Boolean(cs.isCustom));
}

export function getSplitShortLine(split: Split | CustomSplit): string {
  const baseId = getSplitBaseId(split);
  if (SPLIT_SHORT_LINES[baseId]) return SPLIT_SHORT_LINES[baseId];
  return split.description || `${split.daysPerWeek} training days per week.`;
}

export function getSplitWhyItWorks(split: Split | CustomSplit): string {
  const cs = split as Partial<CustomSplit>;
  if (cs.whyItWorks?.trim()) return cs.whyItWorks.trim();
  const baseId = getSplitBaseId(split);
  if (SPLIT_WHY_IT_WORKS[baseId]) return SPLIT_WHY_IT_WORKS[baseId];
  return `This ${split.daysPerWeek}-day custom schedule organizes your key muscle groups around your chosen recovery days. Consistent weekly progression across these exercises drives steady strength and physique results.`;
}

const LOADED_SPLIT_IMAGES = new Set<string>();
let preloadedStarted = false;

export function isSplitImageLoaded(src: string | null | undefined): boolean {
  return Boolean(src && LOADED_SPLIT_IMAGES.has(src));
}

export function markSplitImageLoaded(src: string | null | undefined): void {
  if (src) {
    LOADED_SPLIT_IMAGES.add(src);
  }
}

export function preloadSplitImages(): void {
  if (preloadedStarted || typeof window === 'undefined' || typeof Image === 'undefined') {
    return;
  }
  preloadedStarted = true;
  const urls = Array.from(new Set(Object.values(SPLIT_IMAGE_MAP)));
  for (const url of urls) {
    if (LOADED_SPLIT_IMAGES.has(url)) continue;
    const img = new Image();
    img.decoding = 'async';
    const done = () => {
      LOADED_SPLIT_IMAGES.add(url);
    };
    img.onload = done;
    img.src = url;
    if (img.complete && img.naturalWidth > 0) {
      LOADED_SPLIT_IMAGES.add(url);
    } else if (typeof img.decode === 'function') {
      img.decode().then(done).catch(() => {});
    }
  }
}

export function getSplitImageSrc(split: Split | CustomSplit): string | null {
  const baseId = getSplitBaseId(split);
  return SPLIT_IMAGE_MAP[baseId] ?? null;
}

export function getSplitImageObjectClass(split: Split | CustomSplit): string {
  const baseId = getSplitBaseId(split);
  return SPLIT_IMAGE_POSITION[baseId] ?? 'object-center';
}

export function getSplitUniqueMuscles(split: Split): MuscleGroup[] {
  const seen = new Set<MuscleGroup>();
  for (const day of split.schedule) {
    if (!day.isRest && day.session) {
      for (const m of day.session.muscleGroups) {
        seen.add(m);
      }
    }
  }
  return Array.from(seen);
}

export function getSplitAccessibleLabel(split: Split | CustomSplit): string {
  const muscles = getSplitUniqueMuscles(split)
    .map((m) => m.charAt(0).toUpperCase() + m.slice(1))
    .join(', ');
  return muscles ? `${split.name} (${split.daysPerWeek} days): ${muscles}` : split.name;
}

export function resolveEffectiveSplitList(customSplits: CustomSplit[]): {
  effectiveBuiltins: Split[];
  userSplits: CustomSplit[];
} {
  const overrideByBase = new Map<string, CustomSplit>();
  const standaloneCustom: CustomSplit[] = [];

  for (const cs of customSplits) {
    const baseId = cs.baseSplitId || (TRAINING_SPLITS.some((b) => b.id === cs.id) ? cs.id : undefined);
    if (baseId) {
      overrideByBase.set(baseId, cs);
    } else {
      standaloneCustom.push(cs);
    }
  }

  const effectiveBuiltins: Split[] = TRAINING_SPLITS.map((builtin) => {
    const override = overrideByBase.get(builtin.id);
    return override ?? builtin;
  });

  // Order userSplits newest-updated first
  const userSplits = [...customSplits].sort((a, b) =>
    a.updatedAt > b.updatedAt ? -1 : a.updatedAt < b.updatedAt ? 1 : 0
  );

  return { effectiveBuiltins, userSplits };
}

export function cloneSplitForEditing(params: {
  split: Split;
  profile: UserProfile;
  exerciseSwaps?: Record<string, string>;
  source?: SplitSource;
  asNewCopy?: boolean;
}): CustomSplit {
  const { split, profile, exerciseSwaps = {}, source = 'manual', asNewCopy = false } = params;
  const nowIso = new Date().toISOString();
  const isBuiltin = TRAINING_SPLITS.some((b) => b.id === split.id);
  const existingCustom = split as Partial<CustomSplit>;
  const baseSplitId = asNewCopy
    ? undefined
    : existingCustom.baseSplitId ?? (isBuiltin ? split.id : undefined);

  const schedule: SplitDay[] = WEEKDAYS_ORDERED.map((wd) => {
    const existingDay = split.schedule.find((d) => d.weekday === wd.id);
    if (!existingDay || existingDay.isRest || !existingDay.session) {
      return {
        weekday: wd.id,
        isRest: true,
        session: null,
        recoveryTip: existingDay?.recoveryTip ?? 'Light walk, hydration, and 7.5+ hours of sleep.',
      };
    }

    const resolvedExercises = buildSessionExercises({
      session: existingDay.session,
      profile,
      exerciseSwaps,
    });

    const specs = resolvedExercises.map((item, idx) => {
      const existingSpec = existingDay.session?.customExercises?.[idx];
      return {
        exerciseId: item.exercise.id,
        sets: item.sets,
        reps: item.reps,
        restSeconds: item.restSeconds,
        ...(existingSpec?.editedByAtlas ? { editedByAtlas: true } : {}),
      };
    });

    return {
      weekday: wd.id,
      isRest: false,
      session: {
        ...existingDay.session,
        id: asNewCopy ? `${existingDay.session.id}_copy_${Date.now()}` : existingDay.session.id,
        muscleGroups: [...existingDay.session.muscleGroups],
        customExercises: specs,
      },
    };
  });

  const trainingCount = schedule.filter((d) => !d.isRest && d.session).length;

  return {
    id: asNewCopy
      ? `custom_split_${Date.now()}`
      : isBuiltin
      ? split.id
      : split.id,
    name: asNewCopy ? `${split.name} (Copy)` : split.name,
    daysPerWeek: trainingCount || split.daysPerWeek,
    description: split.description,
    tag: split.tag,
    suits: split.suits,
    schedule,
    isCustom: true,
    baseSplitId,
    source: existingCustom.source ?? source,
    whyItWorks: existingCustom.whyItWorks ?? getSplitWhyItWorks(split),
    editedByAtlas: existingCustom.editedByAtlas,
    createdAt: existingCustom.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
}

export function validateEditableSplit(split: CustomSplit): {
  isValid: boolean;
  errors: string[];
  warnings: string[];
} {
  const trainingDays = split.schedule.filter((d) => !d.isRest && d.session);
  const baseCheck = validateCustomSplit({
    name: split.name,
    targetDaysCount: trainingDays.length,
    schedule: split.schedule,
  });

  const errors = [...baseCheck.errors];

  for (const td of trainingDays) {
    const count = td.session?.customExercises?.length ?? 0;
    if (count === 0) {
      errors.push(
        `${td.session?.name || td.weekday.toUpperCase()} has 0 exercises. Add at least 1 exercise before saving.`
      );
    }
  }

  return {
    isValid: errors.length === 0,
    errors: Array.from(new Set(errors)),
    warnings: baseCheck.warnings,
  };
}

export const SPLIT_EDITOR_DRAFT_PREFIX = 'brace_split_editor_draft_v1::';

export function saveSplitEditorDraft(splitId: string, draft: CustomSplit): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(`${SPLIT_EDITOR_DRAFT_PREFIX}${splitId}`, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSplitEditorDraft(splitId: string): CustomSplit | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${SPLIT_EDITOR_DRAFT_PREFIX}${splitId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CustomSplit;
    if (!parsed || !Array.isArray(parsed.schedule)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSplitEditorDraft(splitId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(`${SPLIT_EDITOR_DRAFT_PREFIX}${splitId}`);
  } catch {
    // Ignore storage errors
  }
}

export function clearAllSplitEditorDrafts(
  storage: Pick<Storage, 'length' | 'key' | 'removeItem'> | null | undefined =
    typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(SPLIT_EDITOR_DRAFT_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export interface AtlasEditedSessionArg {
  weekday: WeekdayId;
  sessionName?: string;
  muscleGroups?: MuscleGroup[];
  customExercises?: SessionExerciseSpec[];
  isRest?: boolean;
}

export function buildEditedCustomSplitFromAtlas(params: {
  sourceSplit: Split;
  args: Record<string, unknown>;
  profile: UserProfile;
  exerciseSwaps?: Record<string, string>;
}): CustomSplit {
  const { sourceSplit, args, profile, exerciseSwaps = {} } = params;
  const nowIso = new Date().toISOString();
  const isBuiltin = TRAINING_SPLITS.some((b) => b.id === sourceSplit.id);
  const existingCustom = sourceSplit as Partial<CustomSplit>;
  const baseSplitId = existingCustom.baseSplitId ?? (isBuiltin ? sourceSplit.id : undefined);

  const editedSessions = Array.isArray(args.editedSessions)
    ? (args.editedSessions as AtlasEditedSessionArg[])
    : [];
  const editedByWeekday = new Map<WeekdayId, AtlasEditedSessionArg>();
  for (const item of editedSessions) {
    if (item && item.weekday) {
      editedByWeekday.set(item.weekday, item);
    }
  }

  const schedule: SplitDay[] = WEEKDAYS_ORDERED.map((wd, idx) => {
    const existingDay = sourceSplit.schedule.find((d) => d.weekday === wd.id);
    const patch = editedByWeekday.get(wd.id);

    if (patch?.isRest) {
      return {
        weekday: wd.id,
        isRest: true,
        session: null,
        recoveryTip: existingDay?.recoveryTip ?? 'Light walk, hydration, and 7.5+ hours of sleep.',
      };
    }

    if (!patch && (!existingDay || existingDay.isRest || !existingDay.session)) {
      return {
        weekday: wd.id,
        isRest: true,
        session: null,
        recoveryTip: existingDay?.recoveryTip ?? 'Light walk, hydration, and 7.5+ hours of sleep.',
      };
    }

    const baseSession: Session = existingDay?.session ?? {
      id: `atlas_sess_${wd.id}_${Date.now()}_${idx}`,
      name: patch?.sessionName || `Day ${idx + 1}`,
      style: 'hypertrophy',
      muscleGroups: patch?.muscleGroups && patch.muscleGroups.length > 0 ? patch.muscleGroups : ['chest', 'back'],
    };

    const previousResolved = existingDay?.session
      ? buildSessionExercises({ session: existingDay.session, profile, exerciseSwaps })
      : [];

    const rawSpecs: SessionExerciseSpec[] =
      patch?.customExercises && patch.customExercises.length > 0
        ? patch.customExercises
        : previousResolved.map((item, eIdx) => ({
            exerciseId: item.exercise.id,
            sets: item.sets,
            reps: item.reps,
            restSeconds: item.restSeconds,
            ...(existingDay?.session?.customExercises?.[eIdx]?.editedByAtlas
              ? { editedByAtlas: true }
              : {}),
          }));

    const annotatedSpecs: SessionExerciseSpec[] = rawSpecs.map((spec, eIdx) => {
      const prev = previousResolved[eIdx];
      const changed =
        !prev ||
        prev.exercise.id !== spec.exerciseId ||
        prev.sets !== spec.sets ||
        prev.reps !== spec.reps ||
        prev.restSeconds !== spec.restSeconds;
      return {
        ...spec,
        ...(spec.editedByAtlas || changed ? { editedByAtlas: true } : {}),
      };
    });

    const nextName = patch?.sessionName?.trim() || baseSession.name;
    const nextMuscles =
      patch?.muscleGroups && patch.muscleGroups.length > 0
        ? patch.muscleGroups
        : baseSession.muscleGroups;
    const sessionEdited = Boolean(patch);

    return {
      weekday: wd.id,
      isRest: false,
      session: {
        ...baseSession,
        name: nextName,
        muscleGroups: [...nextMuscles],
        customExercises: annotatedSpecs,
        ...(baseSession.editedByAtlas || sessionEdited ? { editedByAtlas: true } : {}),
      },
    };
  });

  const trainingCount = schedule.filter((d) => !d.isRest && d.session).length;
  const newName =
    typeof args.newSplitName === 'string' && args.newSplitName.trim()
      ? args.newSplitName.trim()
      : sourceSplit.name;

  return {
    id: isBuiltin ? sourceSplit.id : sourceSplit.id,
    name: newName,
    daysPerWeek: trainingCount || sourceSplit.daysPerWeek,
    description: sourceSplit.description,
    tag: sourceSplit.tag,
    suits: sourceSplit.suits,
    schedule,
    isCustom: true,
    baseSplitId,
    source: 'atlas',
    whyItWorks: existingCustom.whyItWorks ?? getSplitWhyItWorks(sourceSplit),
    editedByAtlas: true,
    createdAt: existingCustom.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
}

