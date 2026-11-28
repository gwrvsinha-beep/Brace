import test from 'node:test';
import assert from 'node:assert/strict';
import { getSmokeProfileForLevel, SMOKE_LEVEL_CONFIGS } from './smokeConfig.ts';

test('smoke configs cover all 7 levels with 3 to 5 blurred layers each', () => {
  for (let lvl = 1; lvl <= 7; lvl += 1) {
    const cfg = SMOKE_LEVEL_CONFIGS[lvl];
    assert.ok(cfg, `Missing smoke config for level ${lvl}`);
    assert.equal(cfg.level, lvl);
    assert.ok(
      cfg.layers.length >= 3 && cfg.layers.length <= 5,
      `Level ${lvl} expected 3-5 layers, got ${cfg.layers.length}`
    );
    for (const layer of cfg.layers) {
      assert.ok(layer.blurPx >= 12, `Layer ${layer.id} should be blurred`);
      assert.ok(layer.durationSec > 0);
    }
  }
});

test('smoke intensity, baseOpacity, and speedMultiplier increase strictly from level 1 to 7', () => {
  for (let lvl = 2; lvl <= 7; lvl += 1) {
    const prev = getSmokeProfileForLevel(lvl - 1);
    const curr = getSmokeProfileForLevel(lvl);
    assert.ok(curr.intensityScore > prev.intensityScore, `Level ${lvl} intensity should exceed ${lvl - 1}`);
    assert.ok(curr.baseOpacity > prev.baseOpacity, `Level ${lvl} opacity should exceed ${lvl - 1}`);
    assert.ok(
      curr.speedMultiplier > prev.speedMultiplier,
      `Level ${lvl} speed should exceed ${lvl - 1}`
    );
  }
});

test('Warlord includes ember sparks and Immortal includes pulsing glow and light particles', () => {
  const warlord = getSmokeProfileForLevel(5);
  assert.ok((warlord.embers?.length ?? 0) >= 3, 'Warlord should have ember sparks');

  const immortal = getSmokeProfileForLevel(7);
  assert.equal(immortal.pulseGlow, true, 'Immortal should have slow pulsing glow');
  assert.ok((immortal.embers?.length ?? 0) >= 5, 'Immortal should have light particles');
});
