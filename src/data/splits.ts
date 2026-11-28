import type { MuscleGroup, RepSchemeStyle, Session, Split, SplitDay, WeekdayId } from '../types/brace';

export const WEEKDAYS_ORDERED: Array<{ id: WeekdayId; short: string; label: string }> = [
  { id: 'mon', short: 'Mon', label: 'Monday' },
  { id: 'tue', short: 'Tue', label: 'Tuesday' },
  { id: 'wed', short: 'Wed', label: 'Wednesday' },
  { id: 'thu', short: 'Thu', label: 'Thursday' },
  { id: 'fri', short: 'Fri', label: 'Friday' },
  { id: 'sat', short: 'Sat', label: 'Saturday' },
  { id: 'sun', short: 'Sun', label: 'Sunday' },
];

export const RECOVERY_TIPS = [
  'Aim for 7,000–9,000 easy steps and 5 minutes of hip/thoracic mobility.',
  'Keep protein steady today and prioritize 7.5+ hours of sleep.',
  'Light 15-minute walk and gentle stretching help clear soreness faster.',
  'Hydrate well and focus on light nasal breathing during an easy walk.',
];

function restDay(weekday: WeekdayId, tipIndex: number): SplitDay {
  return {
    weekday,
    isRest: true,
    session: null,
    recoveryTip: RECOVERY_TIPS[tipIndex % RECOVERY_TIPS.length],
  };
}

function trainDay(
  weekday: WeekdayId,
  id: string,
  name: string,
  style: RepSchemeStyle,
  muscleGroups: MuscleGroup[]
): SplitDay {
  const session: Session = {
    id,
    name,
    style,
    muscleGroups,
  };
  return {
    weekday,
    isRest: false,
    session,
  };
}

export const TRAINING_SPLITS: Split[] = [
  // ==========================================
  // 3 DAYS A WEEK
  // ==========================================
  {
    id: 'split-3-full-body',
    name: 'Full-Body Split',
    daysPerWeek: 3,
    description: 'Every major muscle group trained 3x per week on alternating days.',
    tag: 'Beginner-friendly',
    suits: 'Beginners and busy schedules wanting balanced strength and skill practice.',
    schedule: [
      trainDay('mon', 'fb-a', 'Full Body A', 'full_body', ['quads', 'chest', 'back', 'shoulders', 'core']),
      restDay('tue', 0),
      trainDay('wed', 'fb-b', 'Full Body B', 'full_body', ['hamstrings', 'back', 'chest', 'glutes', 'core']),
      restDay('thu', 1),
      trainDay('fri', 'fb-c', 'Full Body C', 'full_body', ['quads', 'shoulders', 'back', 'biceps', 'triceps']),
      restDay('sat', 2),
      restDay('sun', 3),
    ],
  },
  {
    id: 'split-3-ppl-1x',
    name: 'Push / Pull / Legs (1x)',
    daysPerWeek: 3,
    description: 'Classic Push, Pull, and Legs rotation with a rest day between each session.',
    tag: 'Strength',
    suits: 'Lifters who enjoy focused movement patterns with full recovery between sessions.',
    schedule: [
      trainDay('mon', 'ppl3-push', 'Push', 'hypertrophy', ['chest', 'shoulders', 'triceps']),
      restDay('tue', 0),
      trainDay('wed', 'ppl3-pull', 'Pull', 'hypertrophy', ['back', 'biceps', 'forearms']),
      restDay('thu', 1),
      trainDay('fri', 'ppl3-legs', 'Legs', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'calves', 'core']),
      restDay('sat', 2),
      restDay('sun', 3),
    ],
  },

  // ==========================================
  // 4 DAYS A WEEK
  // ==========================================
  {
    id: 'split-4-upper-lower',
    name: 'Upper / Lower',
    daysPerWeek: 4,
    description: 'Upper and Lower sessions twice weekly with a mid-week recovery day.',
    tag: 'Hypertrophy',
    suits: 'Intermediate and beginner lifters chasing balanced muscle and strength.',
    schedule: [
      trainDay('mon', 'ul-upper-1', 'Upper A', 'hypertrophy', ['chest', 'back', 'shoulders', 'biceps', 'triceps']),
      trainDay('tue', 'ul-lower-1', 'Lower A', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'calves', 'core']),
      restDay('wed', 0),
      trainDay('thu', 'ul-upper-2', 'Upper B', 'hypertrophy', ['back', 'chest', 'shoulders', 'triceps', 'biceps']),
      trainDay('fri', 'ul-lower-2', 'Lower B', 'hypertrophy', ['hamstrings', 'quads', 'glutes', 'calves', 'core']),
      restDay('sat', 1),
      restDay('sun', 2),
    ],
  },
  {
    id: 'split-4-push-pull',
    name: 'Push / Pull',
    daysPerWeek: 4,
    description: 'Pushing muscles (chest, quads, delts, triceps) vs pulling (back, hamstrings, biceps).',
    tag: 'Hypertrophy',
    suits: 'Lifters who prefer hitting lower and upper together via push vs pull mechanics.',
    schedule: [
      trainDay('mon', 'pp-push-1', 'Push A', 'hypertrophy', ['chest', 'quads', 'shoulders', 'triceps']),
      trainDay('tue', 'pp-pull-1', 'Pull A', 'hypertrophy', ['back', 'hamstrings', 'glutes', 'biceps', 'core']),
      restDay('wed', 0),
      trainDay('thu', 'pp-push-2', 'Push B', 'hypertrophy', ['quads', 'chest', 'shoulders', 'triceps', 'calves']),
      trainDay('fri', 'pp-pull-2', 'Pull B', 'hypertrophy', ['hamstrings', 'back', 'glutes', 'biceps', 'forearms']),
      restDay('sat', 1),
      restDay('sun', 2),
    ],
  },
  {
    id: 'split-4-torso-limbs',
    name: 'Torso / Limbs',
    daysPerWeek: 4,
    description: 'Torso (chest, back, shoulders) paired against Limbs (legs, biceps, triceps).',
    tag: 'Hypertrophy',
    suits: 'Lifters wanting dedicated arm focus alongside lower-body strength.',
    schedule: [
      trainDay('mon', 'tl-torso-1', 'Torso A', 'hypertrophy', ['chest', 'back', 'shoulders', 'core']),
      trainDay('tue', 'tl-limbs-1', 'Limbs A', 'hypertrophy', ['quads', 'hamstrings', 'biceps', 'triceps', 'calves']),
      restDay('wed', 0),
      trainDay('thu', 'tl-torso-2', 'Torso B', 'hypertrophy', ['back', 'chest', 'shoulders', 'core']),
      trainDay('fri', 'tl-limbs-2', 'Limbs B', 'hypertrophy', ['hamstrings', 'glutes', 'quads', 'biceps', 'triceps']),
      restDay('sat', 1),
      restDay('sun', 2),
    ],
  },
  {
    id: 'split-4-phul',
    name: 'PHUL',
    daysPerWeek: 4,
    description: 'Power Hypertrophy Upper Lower: heavy 3–5 rep power days and 8–12 rep volume days.',
    tag: 'Strength',
    suits: 'Intermediate lifters building maximal strength and hypertrophy together.',
    schedule: [
      trainDay('mon', 'phul-up-pwr', 'Upper Power', 'power', ['chest', 'back', 'shoulders', 'biceps', 'triceps']),
      trainDay('tue', 'phul-lo-pwr', 'Lower Power', 'power', ['quads', 'hamstrings', 'glutes', 'calves']),
      restDay('wed', 0),
      trainDay('thu', 'phul-up-hyp', 'Upper Hypertrophy', 'hypertrophy', ['chest', 'back', 'shoulders', 'biceps', 'triceps']),
      trainDay('fri', 'phul-lo-hyp', 'Lower Hypertrophy', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'calves', 'core']),
      restDay('sat', 1),
      restDay('sun', 2),
    ],
  },

  // ==========================================
  // 5 DAYS A WEEK
  // ==========================================
  {
    id: 'split-5-bro-split',
    name: 'Body-Part Split ("Bro Split")',
    daysPerWeek: 5,
    description: 'Chest, Back, Shoulders, Legs, and Arms—one primary focus per training day.',
    tag: 'Hypertrophy',
    suits: 'Lifters who enjoy high single-session focus on one muscle group per day.',
    schedule: [
      trainDay('mon', 'bro-chest', 'Chest', 'hypertrophy', ['chest', 'core']),
      trainDay('tue', 'bro-back', 'Back', 'hypertrophy', ['back', 'forearms']),
      trainDay('wed', 'bro-shoulders', 'Shoulders', 'hypertrophy', ['shoulders', 'core']),
      trainDay('thu', 'bro-legs', 'Legs', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'calves']),
      trainDay('fri', 'bro-arms', 'Arms', 'accessory', ['biceps', 'triceps', 'forearms']),
      restDay('sat', 0),
      restDay('sun', 1),
    ],
  },
  {
    id: 'split-5-ppl-ul',
    name: 'PPL + Upper / Lower',
    daysPerWeek: 5,
    description: 'Push, Pull, Legs early in the week followed by Upper and Lower.',
    tag: 'Hypertrophy',
    suits: 'Intermediate athletes stepping up from 4 days to 2x weekly muscle frequency.',
    schedule: [
      trainDay('mon', 'pplul-push', 'Push', 'hypertrophy', ['chest', 'shoulders', 'triceps']),
      trainDay('tue', 'pplul-pull', 'Pull', 'hypertrophy', ['back', 'biceps', 'forearms']),
      trainDay('wed', 'pplul-legs', 'Legs', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'calves']),
      restDay('thu', 0),
      trainDay('fri', 'pplul-upper', 'Upper', 'hypertrophy', ['chest', 'back', 'shoulders', 'biceps', 'triceps']),
      trainDay('sat', 'pplul-lower', 'Lower', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'core']),
      restDay('sun', 1),
    ],
  },
  {
    id: 'split-5-ul-ppl',
    name: 'Upper / Lower / Push / Pull / Legs',
    daysPerWeek: 5,
    description: 'Upper and Lower Monday–Tuesday, mid-week rest, then Push, Pull, Legs.',
    tag: 'Strength',
    suits: 'Lifters who want heavier Upper/Lower work fresh on Mon–Tue before PPL.',
    schedule: [
      trainDay('mon', 'ulppl-upper', 'Upper', 'power', ['chest', 'back', 'shoulders', 'biceps', 'triceps']),
      trainDay('tue', 'ulppl-lower', 'Lower', 'power', ['quads', 'hamstrings', 'glutes', 'calves']),
      restDay('wed', 0),
      trainDay('thu', 'ulppl-push', 'Push', 'hypertrophy', ['chest', 'shoulders', 'triceps']),
      trainDay('fri', 'ulppl-pull', 'Pull', 'hypertrophy', ['back', 'biceps', 'forearms']),
      trainDay('sat', 'ulppl-legs', 'Legs', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'core']),
      restDay('sun', 1),
    ],
  },
  {
    id: 'split-5-phat',
    name: 'PHAT',
    daysPerWeek: 5,
    description: 'Upper/Lower Power days followed by three targeted Hypertrophy sessions.',
    tag: 'Advanced',
    suits: 'Experienced lifters able to recover from high weekly power + hypertrophy volume.',
    schedule: [
      trainDay('mon', 'phat-up-pwr', 'Upper Power', 'power', ['chest', 'back', 'shoulders', 'biceps', 'triceps']),
      trainDay('tue', 'phat-lo-pwr', 'Lower Power', 'power', ['quads', 'hamstrings', 'glutes', 'calves']),
      restDay('wed', 0),
      trainDay('thu', 'phat-bs-hyp', 'Back & Shoulders Hypertrophy', 'hypertrophy', ['back', 'shoulders', 'forearms']),
      trainDay('fri', 'phat-lo-hyp', 'Lower Hypertrophy', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'calves', 'core']),
      trainDay('sat', 'phat-ca-hyp', 'Chest & Arms Hypertrophy', 'hypertrophy', ['chest', 'biceps', 'triceps']),
      restDay('sun', 1),
    ],
  },

  // ==========================================
  // 6 DAYS A WEEK
  // ==========================================
  {
    id: 'split-6-ppl-2x',
    name: 'Push / Pull / Legs (2x)',
    daysPerWeek: 6,
    description: 'Push, Pull, Legs repeated twice weekly with Sunday dedicated to recovery.',
    tag: 'Hypertrophy',
    suits: 'Committed intermediate-to-advanced lifters maximizing 2x weekly frequency.',
    schedule: [
      trainDay('mon', 'ppl6-push-1', 'Push A', 'hypertrophy', ['chest', 'shoulders', 'triceps']),
      trainDay('tue', 'ppl6-pull-1', 'Pull A', 'hypertrophy', ['back', 'biceps', 'forearms']),
      trainDay('wed', 'ppl6-legs-1', 'Legs A', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'calves', 'core']),
      trainDay('thu', 'ppl6-push-2', 'Push B', 'hypertrophy', ['shoulders', 'chest', 'triceps']),
      trainDay('fri', 'ppl6-pull-2', 'Pull B', 'hypertrophy', ['back', 'biceps', 'core']),
      trainDay('sat', 'ppl6-legs-2', 'Legs B', 'hypertrophy', ['hamstrings', 'quads', 'glutes', 'calves']),
      restDay('sun', 0),
    ],
  },
  {
    id: 'split-6-arnold',
    name: 'Arnold Split',
    daysPerWeek: 6,
    description: 'Chest & Back, Shoulders & Arms, and Legs repeated twice with one rest day.',
    tag: 'Advanced',
    suits: 'High-volume physique lifters who thrive on antagonist chest/back supersets.',
    schedule: [
      trainDay('mon', 'arn-cb-1', 'Chest & Back A', 'hypertrophy', ['chest', 'back', 'core']),
      trainDay('tue', 'arn-sa-1', 'Shoulders & Arms A', 'hypertrophy', ['shoulders', 'biceps', 'triceps', 'forearms']),
      trainDay('wed', 'arn-lg-1', 'Legs A', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'calves']),
      trainDay('thu', 'arn-cb-2', 'Chest & Back B', 'hypertrophy', ['back', 'chest', 'core']),
      trainDay('fri', 'arn-sa-2', 'Shoulders & Arms B', 'hypertrophy', ['shoulders', 'triceps', 'biceps', 'forearms']),
      trainDay('sat', 'arn-lg-2', 'Legs B', 'hypertrophy', ['hamstrings', 'quads', 'glutes', 'calves']),
      restDay('sun', 1),
    ],
  },
  {
    id: 'split-6-arnold-ppl',
    name: 'Arnold + PPL Hybrid',
    daysPerWeek: 6,
    description: 'Push, Pull, Legs early in the week followed by Chest & Back, Shoulders & Arms, Legs.',
    tag: 'Advanced',
    suits: 'Advanced lifters wanting both synergy days and dedicated shoulder/arm work.',
    schedule: [
      trainDay('mon', 'ap-push', 'Push', 'hypertrophy', ['chest', 'shoulders', 'triceps']),
      trainDay('tue', 'ap-pull', 'Pull', 'hypertrophy', ['back', 'biceps', 'forearms']),
      trainDay('wed', 'ap-legs-1', 'Legs A', 'hypertrophy', ['quads', 'hamstrings', 'glutes', 'calves']),
      trainDay('thu', 'ap-cb', 'Chest & Back', 'hypertrophy', ['chest', 'back', 'core']),
      trainDay('fri', 'ap-sa', 'Shoulders & Arms', 'hypertrophy', ['shoulders', 'biceps', 'triceps']),
      trainDay('sat', 'ap-legs-2', 'Legs B', 'hypertrophy', ['hamstrings', 'quads', 'glutes', 'calves']),
      restDay('sun', 2),
    ],
  },
];
