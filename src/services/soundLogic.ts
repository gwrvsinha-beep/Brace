export type SoundEffectKind = 'habit' | 'workout' | 'levelUp' | 'whoosh';

export const SOUND_ASSET_URLS: Partial<Record<SoundEffectKind, string>> = {
  habit: '/src/assets/sounds/habit-complete.mp3',
  workout: '/src/assets/sounds/workout-complete.mp3',
  levelUp: '/src/assets/sounds/level-up.mp3',
};

export const RAPID_TAP_COOLDOWN_MS = 300;
export const DEFAULT_SOUND_VOLUME = 0.45;

export interface SoundGateState {
  enabled: boolean;
  lastPlayedAt: Partial<Record<SoundEffectKind, number>>;
}

export function shouldAllowSoundPlayback(
  state: SoundGateState,
  kind: SoundEffectKind,
  nowMs: number,
  cooldownMs: number = RAPID_TAP_COOLDOWN_MS
): boolean {
  if (!state.enabled) {
    return false;
  }
  const prev = state.lastPlayedAt[kind];
  if (typeof prev === 'number' && nowMs - prev < cooldownMs) {
    return false;
  }
  return true;
}
