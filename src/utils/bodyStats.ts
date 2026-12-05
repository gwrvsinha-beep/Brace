import type { UnitSystem, WeightEntry } from '../types/brace';

export const HEIGHT_MIN_CM = 100;
export const HEIGHT_MAX_CM = 250;
export const HEIGHT_MIN_INCHES = 39; // 3 ft 3 in
export const HEIGHT_MAX_INCHES = 98; // 8 ft 2 in

export const WEIGHT_MIN_KG = 30;
export const WEIGHT_MAX_KG = 300;
export const WEIGHT_MIN_LBS = 66;
export const WEIGHT_MAX_LBS = 660;

export function cmToFeetInches(heightCm: number): { feet: number; inches: number } {
  const clampedCm = Math.min(HEIGHT_MAX_CM, Math.max(HEIGHT_MIN_CM, Math.round(heightCm)));
  const totalInches = Math.min(
    HEIGHT_MAX_INCHES,
    Math.max(HEIGHT_MIN_INCHES, Math.round(clampedCm / 2.54))
  );
  return {
    feet: Math.floor(totalInches / 12),
    inches: totalInches % 12,
  };
}

export function feetInchesToCm(feet: number, inches: number): number {
  const totalInches = feet * 12 + inches;
  return Math.min(HEIGHT_MAX_CM, Math.max(HEIGHT_MIN_CM, Math.round(totalInches * 2.54)));
}

export function kgToLbs(weightKg: number): number {
  return Math.min(WEIGHT_MAX_LBS, Math.max(WEIGHT_MIN_LBS, Math.round(weightKg * 2.20462)));
}

export function lbsToKg(weightLbs: number): number {
  const kg = Math.round((weightLbs / 2.20462) * 10) / 10;
  return Math.min(WEIGHT_MAX_KG, Math.max(WEIGHT_MIN_KG, kg));
}

export function formatHeightDisplay(heightCm: number, units: UnitSystem): string {
  if (units === 'metric') {
    return `${Math.round(heightCm)} cm`;
  }
  const { feet, inches } = cmToFeetInches(heightCm);
  return `${feet}'${inches}"`;
}

export function formatWeightDisplay(weightKg: number, units: UnitSystem): string {
  if (units === 'metric') {
    const rounded = Math.round(weightKg * 10) / 10;
    return `${rounded} kg`;
  }
  return `${kgToLbs(weightKg)} lbs`;
}

export interface HeightValidationResult {
  valid: boolean;
  empty: boolean;
  heightCm?: number;
  error?: string;
}

export function validateMetricHeightInput(raw: string): HeightValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, empty: true };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return {
      valid: false,
      empty: false,
      error: 'Enter a height between 100 and 250 cm.',
    };
  }
  if (parsed < HEIGHT_MIN_CM || parsed > HEIGHT_MAX_CM) {
    return {
      valid: false,
      empty: false,
      error: 'Enter a height between 100 and 250 cm.',
    };
  }
  return {
    valid: true,
    empty: false,
    heightCm: Math.round(parsed),
  };
}

export function validateImperialHeightInput(
  feetRaw: string,
  inchesRaw: string
): HeightValidationResult {
  const fTrim = feetRaw.trim();
  const iTrim = inchesRaw.trim();
  if (!fTrim && !iTrim) {
    return { valid: false, empty: true };
  }
  if (!fTrim || !iTrim) {
    return { valid: false, empty: true };
  }
  const feet = Number(fTrim);
  const inches = Number(iTrim);
  if (!Number.isFinite(feet) || !Number.isFinite(inches) || !Number.isInteger(feet) || !Number.isInteger(inches)) {
    return {
      valid: false,
      empty: false,
      error: 'Enter whole numbers for feet and inches (3 ft 3 in to 8 ft 2 in).',
    };
  }
  if (inches < 0 || inches > 11) {
    return {
      valid: false,
      empty: false,
      error: 'Inches must be between 0 and 11.',
    };
  }
  const totalInches = feet * 12 + inches;
  if (totalInches < HEIGHT_MIN_INCHES || totalInches > HEIGHT_MAX_INCHES) {
    return {
      valid: false,
      empty: false,
      error: 'Enter a height between 3 ft 3 in and 8 ft 2 in.',
    };
  }
  return {
    valid: true,
    empty: false,
    heightCm: feetInchesToCm(feet, inches),
  };
}

export interface WeightValidationResult {
  valid: boolean;
  empty: boolean;
  weightKg?: number;
  error?: string;
}

export function validateWeightInput(
  raw: string,
  units: UnitSystem
): WeightValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, empty: true };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return {
      valid: false,
      empty: false,
      error:
        units === 'metric'
          ? 'Enter a weight between 30 and 300 kg.'
          : 'Enter a weight between 66 and 660 lbs.',
    };
  }
  if (units === 'metric') {
    if (parsed < WEIGHT_MIN_KG || parsed > WEIGHT_MAX_KG) {
      return {
        valid: false,
        empty: false,
        error: 'Enter a weight between 30 and 300 kg.',
      };
    }
    return {
      valid: true,
      empty: false,
      weightKg: Math.round(parsed * 10) / 10,
    };
  }

  if (parsed < WEIGHT_MIN_LBS || parsed > WEIGHT_MAX_LBS) {
    return {
      valid: false,
      empty: false,
      error: 'Enter a weight between 66 and 660 lbs.',
    };
  }
  return {
    valid: true,
    empty: false,
    weightKg: lbsToKg(parsed),
  };
}

export function appendWeightHistory(
  history: WeightEntry[],
  entry: { weightKg: number; dateKey: string; recordedAt: string }
): WeightEntry[] {
  const nextEntry: WeightEntry = {
    id: `wt_${Date.now()}_${history.length + 1}`,
    dateKey: entry.dateKey,
    weightKg: Math.round(entry.weightKg * 10) / 10,
    recordedAt: entry.recordedAt,
  };
  return [...history, nextEntry];
}
