import { useEffect, useState, type CSSProperties } from 'react';
import { getSmokeProfileForLevel } from './smokeConfig';

export type SmokeSizeToken = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type SmokeIntensity = 'full' | 'light';

interface BadgeSmokeProps {
  level: number;
  size?: SmokeSizeToken | number;
  intensity?: SmokeIntensity;
  burst?: boolean;
  disabled?: boolean;
  className?: string;
}

const SIZE_PX_MAP: Record<SmokeSizeToken, number> = {
  xs: 36,
  sm: 48,
  md: 80,
  lg: 128,
  xl: 176,
};

export function usePrefersReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReduced(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return prefersReduced;
}

export function BadgeSmoke({
  level,
  size = 'md',
  intensity = 'full',
  burst = false,
  disabled = false,
  className = '',
}: BadgeSmokeProps) {
  const systemReduced = usePrefersReducedMotion();
  if (disabled || systemReduced) {
    return null;
  }

  const profile = getSmokeProfileForLevel(level);
  const px = typeof size === 'number' ? size : SIZE_PX_MAP[size];
  const isCompact = px <= 56;
  const opacityScale = intensity === 'light' ? 0.52 : 1;
  const blurScale = Math.max(0.45, Math.min(1.15, px / 128));
  const emberVisible = intensity === 'full' && !isCompact;

  return (
    <div
      data-testid="badge-smoke"
      data-smoke-level={profile.level}
      data-smoke-intensity={intensity}
      data-smoke-layers={profile.layers.length}
      aria-hidden="true"
      className={`pointer-events-none absolute -inset-[26%] z-0 overflow-visible select-none ${className}`}
    >
      {/* Optional ambient / pulsing halo strictly behind the badge */}
      {profile.glowColor && (
        <div
          className={`absolute inset-[16%] rounded-full ${
            profile.pulseGlow && intensity === 'full' ? 'smoke-glow-pulse' : ''
          }`}
          style={{
            background: `radial-gradient(circle, ${profile.glowColor}55 0%, ${profile.glowColor}14 55%, transparent 75%)`,
            filter: `blur(${Math.round(14 * blurScale)}px)`,
            opacity: intensity === 'light' ? 0.35 : 0.72,
          }}
        />
      )}

      {/* Level-up initial smoke burst settling into the loop */}
      {burst && (
        <div
          data-testid="badge-smoke-burst"
          className="smoke-burst-wave absolute inset-[4%] rounded-full"
          style={{
            background: `radial-gradient(circle, ${profile.layers[0]?.color ?? '#FFFFFF'}88 0%, ${
              profile.layers[1]?.color ?? '#FFFFFF'
            }44 48%, transparent 74%)`,
            filter: `blur(${Math.round(18 * blurScale)}px)`,
          }}
        />
      )}

      {/* 3 to 5 blurred smoke wisp layers positioned behind the badge */}
      {profile.layers.map((layer, idx) => {
        const peakOpacity = Math.min(0.88, layer.opacity * opacityScale);
        const driftSign = idx % 2 === 0 ? 12 : -12;
        const style: CSSProperties & Record<string, string | number> = {
          width: `${layer.sizePercent}%`,
          height: `${layer.sizePercent}%`,
          left: `${50 - layer.sizePercent / 2 + layer.offsetXPercent}%`,
          top: `${50 - layer.sizePercent / 2 + layer.offsetYPercent}%`,
          background: `radial-gradient(ellipse at 50% 55%, ${layer.color} 0%, ${layer.color}66 44%, transparent 74%)`,
          filter: `blur(${Math.max(4, Math.round(layer.blurPx * blurScale))}px)`,
          animationDuration: `${layer.durationSec}s`,
          animationDelay: `${layer.delaySec}s`,
          '--smoke-peak': peakOpacity.toFixed(2),
          '--smoke-drift': `${driftSign}%`,
        };

        return (
          <div
            key={layer.id}
            className={`absolute rounded-full ${
              layer.variant === 'swirl' ? 'smoke-wisp-swirl' : 'smoke-wisp-rise'
            }`}
            style={style}
          />
        );
      })}

      {/* Outer-edge embers / light particles (never over badge center/eyes) */}
      {emberVisible &&
        profile.embers?.map((ember) => (
          <span
            key={ember.id}
            className="smoke-ember-dot absolute rounded-full"
            style={{
              width: `${ember.sizePx}px`,
              height: `${ember.sizePx}px`,
              left: `${ember.leftPercent}%`,
              top: `${ember.topPercent}%`,
              backgroundColor: ember.color,
              boxShadow: `0 0 ${ember.sizePx * 3}px ${ember.color}`,
              animationDuration: `${ember.durationSec}s`,
              animationDelay: `${ember.delaySec}s`,
            }}
          />
        ))}
    </div>
  );
}
