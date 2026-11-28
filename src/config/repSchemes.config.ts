import type { ExperienceLevel, MovementType, RepSchemeStyle } from '../types/brace';

export interface RepSchemeRule {
  sets: number;
  reps: string;
  restSeconds: number;
  label: string;
}

export const REP_SCHEMES: Record<RepSchemeStyle, { compound: RepSchemeRule; isolation: RepSchemeRule }> = {
  power: {
    compound: {
      sets: 4,
      reps: '3–5',
      restSeconds: 150,
      label: '3–5 sets of 3–5 reps · 2–3 min rest',
    },
    isolation: {
      sets: 3,
      reps: '8–10',
      restSeconds: 90,
      label: '3 sets of 8–10 reps · 90 s rest',
    },
  },
  hypertrophy: {
    compound: {
      sets: 4,
      reps: '8–12',
      restSeconds: 90,
      label: '3–4 sets of 8–12 reps · 60–90 s rest',
    },
    isolation: {
      sets: 3,
      reps: '10–15',
      restSeconds: 60,
      label: '2–3 sets of 10–15 reps · 60 s rest',
    },
  },
  full_body: {
    compound: {
      sets: 3,
      reps: '8–12',
      restSeconds: 75,
      label: '2–3 sets of 8–12 reps · 75 s rest',
    },
    isolation: {
      sets: 2,
      reps: '10–15',
      restSeconds: 60,
      label: '2–3 sets of 10–15 reps · 60 s rest',
    },
  },
  accessory: {
    compound: {
      sets: 3,
      reps: '10–12',
      restSeconds: 75,
      label: '3 sets of 10–12 reps · 75 s rest',
    },
    isolation: {
      sets: 2,
      reps: '10–15',
      restSeconds: 60,
      label: '2–3 sets of 10–15 reps · 60 s rest',
    },
  },
};

export function resolveRepScheme(
  style: RepSchemeStyle,
  movementType: MovementType,
  experience: ExperienceLevel
): RepSchemeRule {
  if (experience === 'beginner' && style !== 'power') {
    const base = REP_SCHEMES.full_body[movementType];
    return {
      ...base,
      sets: movementType === 'compound' ? 3 : 2,
      reps: movementType === 'compound' ? '8–12' : '10–15',
    };
  }
  return REP_SCHEMES[style][movementType];
}

export const PROGRESSIVE_OVERLOAD_CONFIG = {
  weightIncreaseRangeLabel: '2.5–5%',
  minWeightStepKg: 1.25,
  minWeightStepLbs: 2.5,
  increaseFactor: 0.035,
} as const;
