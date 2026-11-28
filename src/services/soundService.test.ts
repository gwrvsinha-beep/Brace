import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RAPID_TAP_COOLDOWN_MS,
  SOUND_ASSET_URLS,
  shouldAllowSoundPlayback,
  type SoundGateState,
} from './soundLogic.ts';

test('shouldAllowSoundPlayback silences all sounds when disabled', () => {
  const state: SoundGateState = { enabled: false, lastPlayedAt: {} };
  assert.equal(shouldAllowSoundPlayback(state, 'habit', 1000), false);
  assert.equal(shouldAllowSoundPlayback(state, 'workout', 1000), false);
  assert.equal(shouldAllowSoundPlayback(state, 'levelUp', 1000), false);
});

test('shouldAllowSoundPlayback blocks rapid duplicate taps within 300ms and allows after 300ms', () => {
  const state: SoundGateState = {
    enabled: true,
    lastPlayedAt: { habit: 1000 },
  };
  assert.equal(
    shouldAllowSoundPlayback(state, 'habit', 1000 + RAPID_TAP_COOLDOWN_MS - 1),
    false
  );
  assert.equal(
    shouldAllowSoundPlayback(state, 'habit', 1000 + RAPID_TAP_COOLDOWN_MS),
    true
  );
});

test('different sound effects overlap safely without blocking one another', () => {
  const state: SoundGateState = {
    enabled: true,
    lastPlayedAt: { habit: 1000 },
  };
  assert.equal(shouldAllowSoundPlayback(state, 'levelUp', 1050), true);
  assert.equal(shouldAllowSoundPlayback(state, 'workout', 1050), true);
});

test('bundled audio files exist in src/assets/sounds/', () => {
  for (const [kind, url] of Object.entries(SOUND_ASSET_URLS)) {
    const relPath = url.replace(/^\//, '');
    const fullPath = path.resolve(process.cwd(), relPath);
    assert.ok(fs.existsSync(fullPath), `Missing audio asset for ${kind}: ${fullPath}`);
    assert.ok(fs.statSync(fullPath).size > 1000, `Audio asset ${fullPath} looks empty`);
  }
});
