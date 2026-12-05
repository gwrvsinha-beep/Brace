import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { notificationService } from '../services/notificationService';
import { soundService } from '../services/soundService';
import { useBraceStore } from '../store/useBraceStore';
import type { LevelDefinition } from '../types/brace';
import { LEVEL_DEFINITIONS } from '../utils/xp';
import { resolveBadgeImageSrc } from './BadgeArtwork';
import { BadgeSmoke, usePrefersReducedMotion, type SmokeIntensity } from './BadgeSmoke';
import {
  AUTO_SETTLE_DELAY_MS,
  buildThicknessLayers,
  clampTiltX,
  computeShadowMetrics,
  computeSpecularMetrics,
  didCrossFrontFacing,
  DOUBLE_TAP_WINDOW_MS,
  nearestFrontTargetDeg,
  normalizeSignedDeg,
  REDUCE_MOTION_STEP_DEG,
  stepEaseToTarget,
  stepMomentumFrame,
  WHOOSH_SPEED_THRESHOLD_DEG_PER_SEC,
} from './rotatableBadgeLogic';

interface RotatableBadgeProps {
  level: LevelDefinition | number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  locked?: boolean;
  smokeIntensity?: 'none' | SmokeIntensity;
  smokeBurst?: boolean;
  spinOnAppear?: boolean;
  showIdleHint?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<RotatableBadgeProps['size']>, string> = {
  xs: 'w-9 h-9',
  sm: 'w-12 h-12',
  md: 'w-20 h-20',
  lg: 'w-32 h-32',
  xl: 'w-44 h-44',
};

const THICKNESS_LAYERS = buildThicknessLayers(12, 0.55); // 10 inner + front + back = 12 layers
const FRONT_Z_PX = 3.05;
const BACK_Z_PX = -3.05;

function resolveLevelDef(level: LevelDefinition | number): LevelDefinition {
  if (typeof level !== 'number') return level;
  return LEVEL_DEFINITIONS.find((l) => l.level === level) ?? LEVEL_DEFINITIONS[0];
}

export function RotatableBadge({
  level,
  size = 'xl',
  locked = false,
  smokeIntensity = 'full',
  smokeBurst = false,
  spinOnAppear = false,
  showIdleHint = false,
  className = '',
}: RotatableBadgeProps) {
  const levelDef = resolveLevelDef(level);
  const reduceMotionStore = useBraceStore((s) => s.reduceMotion);
  const badgeRotateHintSeen = useBraceStore((s) => s.badgeRotateHintSeen);
  const markBadgeRotateHintSeen = useBraceStore((s) => s.markBadgeRotateHintSeen);
  const systemReduced = usePrefersReducedMotion();
  const reduceMotion = reduceMotionStore || systemReduced;

  const imageSrc = resolveBadgeImageSrc(levelDef.level);
  const sizeClass = SIZE_CLASSES[size];
  const showSmoke = !locked && smokeIntensity !== 'none';
  const canInteractiveRotate = !locked && !reduceMotion;

  const [yaw, setYaw] = useState(0);
  const [tiltX, setTiltX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const yawRef = useRef(0);
  const tiltRef = useRef(0);
  const velocityRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const lastTapTimeRef = useRef(0);
  const lastWhooshAtRef = useRef(0);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    axisLocked: 'none' | 'horizontal' | 'vertical';
    movedDistance: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    axisLocked: 'none',
    movedDistance: 0,
  });

  const cancelLoops = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const applyRotation = useCallback((nextYaw: number, nextTilt: number) => {
    yawRef.current = nextYaw;
    tiltRef.current = nextTilt;
    setYaw(nextYaw);
    setTiltX(nextTilt);
  }, []);

  const maybePlayWhoosh = useCallback((speedDegPerSec: number) => {
    if (Math.abs(speedDegPerSec) < WHOOSH_SPEED_THRESHOLD_DEG_PER_SEC) return;
    const now = performance.now();
    if (now - lastWhooshAtRef.current < 420) return;
    lastWhooshAtRef.current = now;
    soundService.play('whoosh');
  }, []);

  const startEaseToFront = useCallback(
    (explicitTarget?: number) => {
      cancelLoops();
      const targetYaw = explicitTarget ?? nearestFrontTargetDeg(yawRef.current);
      let lastTs = performance.now();

      const tick = (now: number) => {
        const dt = (now - lastTs) / 1000;
        lastTs = now;
        const prev = yawRef.current;
        const res = stepEaseToTarget(prev, tiltRef.current, targetYaw, dt);
        applyRotation(res.yaw, res.tiltX);
        if (didCrossFrontFacing(prev, res.yaw)) {
          notificationService.triggerHaptic('light');
        }
        if (!res.done) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
        }
      };

      rafRef.current = window.requestAnimationFrame(tick);
    },
    [applyRotation, cancelLoops]
  );

  const scheduleAutoSettle = useCallback(() => {
    if (reduceMotion || locked) return;
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      startEaseToFront();
    }, AUTO_SETTLE_DELAY_MS);
  }, [locked, reduceMotion, startEaseToFront]);

  const startMomentumLoop = useCallback(() => {
    cancelLoops();
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      const res = stepMomentumFrame(
        {
          yaw: yawRef.current,
          tiltX: tiltRef.current,
          velocityYaw: velocityRef.current,
        },
        dt
      );
      velocityRef.current = res.next.velocityYaw;
      applyRotation(res.next.yaw, res.next.tiltX);
      maybePlayWhoosh(res.next.velocityYaw);

      if (res.crossedFront) {
        notificationService.triggerHaptic('light');
      }

      if (!res.settled) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        scheduleAutoSettle();
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [applyRotation, cancelLoops, maybePlayWhoosh, scheduleAutoSettle]);

  // Level-up slow full 360° intro spin
  useEffect(() => {
    if (!spinOnAppear || locked || reduceMotion) return;
    cancelLoops();
    const durationMs = 1350;
    const startTs = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      applyRotation(360 * eased, Math.sin(t * Math.PI) * 6);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        applyRotation(360, 0);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return cancelLoops;
  }, [spinOnAppear, locked, reduceMotion, applyRotation, cancelLoops]);

  // First-open idle 30° wiggle on Level screen
  useEffect(() => {
    if (!showIdleHint || badgeRotateHintSeen || spinOnAppear || locked || reduceMotion) return;
    cancelLoops();
    const durationMs = 1300;
    const startTs = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / durationMs);
      // Gentle 30° wiggle (+30 -> -18 -> 0)
      const angle = Math.sin(t * Math.PI * 2) * 30 * (1 - t);
      applyRotation(angle, 0);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        applyRotation(0, 0);
        rafRef.current = null;
      }
    };

    const delayId = window.setTimeout(() => {
      rafRef.current = window.requestAnimationFrame(tick);
    }, 320);

    return () => {
      window.clearTimeout(delayId);
      cancelLoops();
    };
  }, [showIdleHint, badgeRotateHintSeen, spinOnAppear, locked, reduceMotion, applyRotation, cancelLoops]);

  useEffect(() => cancelLoops, [cancelLoops]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteractiveRotate) return;
    cancelLoops();
    velocityRef.current = 0;

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: performance.now(),
      axisLocked: 'none',
      movedDistance: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!canInteractiveRotate || !d.active || d.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - d.startX;
    const totalDy = e.clientY - d.startY;
    d.movedDistance = Math.hypot(totalDx, totalDy);

    if (d.axisLocked === 'none' && d.movedDistance >= 5) {
      if (Math.abs(totalDy) > Math.abs(totalDx) * 1.15) {
        // Vertical gesture — abort rotation capture so page scrolls normally
        d.axisLocked = 'vertical';
        d.active = false;
        setIsDragging(false);
        return;
      }
      d.axisLocked = 'horizontal';
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture unavailable
      }
      if (showIdleHint && !badgeRotateHintSeen) {
        markBadgeRotateHintSeen();
      }
    }

    if (d.axisLocked !== 'horizontal') return;

    const now = performance.now();
    const dt = Math.max(0.004, (now - d.lastTime) / 1000);
    const dx = e.clientX - d.lastX;
    const dy = e.clientY - d.lastY;

    const prevYaw = yawRef.current;
    const deltaYaw = dx * 0.85;
    const nextYaw = prevYaw + deltaYaw;
    const nextTilt = clampTiltX(tiltRef.current - dy * 0.22);

    const instVel = deltaYaw / dt;
    velocityRef.current = velocityRef.current * 0.45 + instVel * 0.55;
    maybePlayWhoosh(velocityRef.current);

    if (didCrossFrontFacing(prevYaw, nextYaw)) {
      notificationService.triggerHaptic('light');
    }

    applyRotation(nextYaw, nextTilt);
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.lastTime = now;
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) {
      d.active = false;
      setIsDragging(false);
      return;
    }

    const wasHorizontal = d.axisLocked === 'horizontal';
    const moved = d.movedDistance;
    d.active = false;
    setIsDragging(false);

    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }

    if (!wasHorizontal && moved < 8) {
      const now = performance.now();
      if (now - lastTapTimeRef.current <= DOUBLE_TAP_WINDOW_MS) {
        lastTapTimeRef.current = 0;
        velocityRef.current = 0;
        startEaseToFront();
        return;
      }
      lastTapTimeRef.current = now;
      scheduleAutoSettle();
      return;
    }

    if (wasHorizontal) {
      const idleBeforeReleaseMs = performance.now() - d.lastTime;
      if (idleBeforeReleaseMs > 90) {
        velocityRef.current = 0;
      }
      if (Math.abs(velocityRef.current) > 35) {
        startMomentumLoop();
      } else {
        scheduleAutoSettle();
      }
    }
  };

  const shadow = useMemo(() => computeShadowMetrics(yaw), [yaw]);
  const specular = useMemo(() => computeSpecularMetrics(yaw), [yaw]);
  const backSheenPos = useMemo(() => {
    const norm = normalizeSignedDeg(yaw + 180);
    return Number((50 + (norm / 90) * 55).toFixed(1));
  }, [yaw]);

  const maskStyles = useMemo(
    () => ({
      maskImage: `url(${imageSrc})`,
      WebkitMaskImage: `url(${imageSrc})`,
      maskSize: 'contain',
      WebkitMaskSize: 'contain',
      maskRepeat: 'no-repeat',
      WebkitMaskRepeat: 'no-repeat',
      maskPosition: 'center',
      WebkitMaskPosition: 'center',
    }),
    [imageSrc]
  );

  const rotateByStep = (deltaDeg: number) => {
    if (locked) return;
    const next = yawRef.current + deltaDeg;
    applyRotation(next, 0);
    if (didCrossFrontFacing(yawRef.current - deltaDeg, next)) {
      notificationService.triggerHaptic('light');
    }
  };

  return (
    <div className={`inline-flex flex-col items-center select-none ${className}`}>
      <div
        data-testid="rotatable-badge"
        data-yaw={Math.round(yaw)}
        data-locked={locked ? 'true' : 'false'}
        data-reduce-motion={reduceMotion ? 'true' : 'false'}
        role="img"
        aria-label={`${levelDef.name} badge${locked ? ' (locked)' : ' (rotatable 3D emblem)'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        style={{
          perspective: '800px',
          touchAction: canInteractiveRotate ? 'pan-y' : 'auto',
        }}
        className={`relative inline-flex items-center justify-center shrink-0 overflow-visible ${sizeClass} ${
          canInteractiveRotate ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
        {/* Static background smoke — strictly behind medallion and never rotates with it */}
        {showSmoke && (
          <BadgeSmoke
            level={levelDef.level}
            size={size}
            intensity={smokeIntensity}
            burst={smokeBurst}
            disabled={reduceMotion}
          />
        )}

        {/* Dynamic ground shadow that shifts and narrows as the medallion rotates */}
        <div
          aria-hidden="true"
          data-testid="rotatable-badge-shadow"
          className="pointer-events-none absolute -bottom-2.5 left-1/2 w-[68%] h-3.5 rounded-full bg-black/80 blur-md z-0"
          style={{
            opacity: shadow.opacity,
            transform: `translateX(calc(-50% + ${shadow.translateX}px)) scaleX(${shadow.scaleX})`,
          }}
        />

        {/* Solid 3D Medallion Stack */}
        <div
          data-testid="rotatable-badge-3d"
          className="relative z-10 w-full h-full"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${tiltX.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg)`,
          }}
        >
          {/* Interior thickness layers (1px apart, progressively darkened toward the back) */}
          {!locked &&
            THICKNESS_LAYERS.map((layer, idx) => (
              <img
                key={idx}
                src={imageSrc}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                style={{
                  transform: `translateZ(${layer.zOffsetPx}px)`,
                  filter: `brightness(${layer.brightness})`,
                }}
              />
            ))}

          {/* Back face: mirrored, darkened (brightness 0.35) with subtle masked metallic sheen */}
          {!locked && (
            <div
              aria-hidden="true"
              data-testid="rotatable-badge-back"
              className="pointer-events-none absolute inset-0 w-full h-full"
              style={{
                transform: `translateZ(${BACK_Z_PX}px) rotateY(180deg)`,
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
            >
              <img
                src={imageSrc}
                alt=""
                draggable={false}
                className="w-full h-full object-contain"
                style={{
                  transform: 'scaleX(-1)',
                  filter: 'brightness(0.35) contrast(1.15)',
                }}
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  ...maskStyles,
                  transform: 'scaleX(-1)',
                  mixBlendMode: 'soft-light',
                  background: `linear-gradient(115deg, transparent 22%, rgba(255,255,255,0.28) ${backSheenPos}%, transparent 82%)`,
                }}
              />
            </div>
          )}

          {/* Front face: exact original artwork + moving masked specular highlight */}
          <div
            data-testid="rotatable-badge-front"
            className="pointer-events-none absolute inset-0 w-full h-full flex items-center justify-center"
            style={{
              transform: `translateZ(${locked ? 0 : FRONT_Z_PX}px)`,
              backfaceVisibility: locked ? 'visible' : 'hidden',
              WebkitBackfaceVisibility: locked ? 'visible' : 'hidden',
            }}
          >
            <img
              src={imageSrc}
              alt={`${levelDef.name} rank emblem`}
              draggable={false}
              className={`w-full h-full object-contain ${
                locked ? 'grayscale brightness-[0.15] contrast-125' : ''
              }`}
            />

            {/* Moving specular highlight masked strictly to the badge silhouette */}
            {!locked && (
              <div
                aria-hidden="true"
                data-testid="rotatable-badge-specular"
                className="absolute inset-0 pointer-events-none"
                style={{
                  ...maskStyles,
                  mixBlendMode: 'soft-light',
                  opacity: specular.opacity,
                  background: `linear-gradient(112deg, transparent ${Math.max(
                    0,
                    specular.offsetPercent - 26
                  )}%, rgba(255,255,255,0.75) ${specular.offsetPercent}%, transparent ${Math.min(
                    100,
                    specular.offsetPercent + 26
                  )}%)`,
                }}
              />
            )}

            {locked && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-8 h-8 rounded-full bg-[#1C1B1A]/90 flex items-center justify-center">
                  <Lock className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* One-time "Drag to rotate" hint on first Level screen open */}
      {showIdleHint && !badgeRotateHintSeen && !locked && !reduceMotion && (
        <p className="mt-3 text-xs font-medium text-[#8A8886]" data-testid="drag-to-rotate-hint">
          Drag to rotate
        </p>
      )}

      {/* Reduce Motion accessibility controls: 45° step buttons */}
      {reduceMotion && !locked && (
        <div
          className="mt-3 flex items-center gap-2"
          data-testid="reduce-motion-rotate-controls"
        >
          <button
            type="button"
            onClick={() => rotateByStep(-REDUCE_MOTION_STEP_DEG)}
            aria-label="Rotate badge left 45 degrees"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0B0B0B] text-white flex items-center justify-center hover:bg-white/10 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="text-xs text-[#8A8886] tabular-nums min-w-[44px] text-center">
            {Math.round(((yaw % 360) + 360) % 360)}°
          </span>
          <button
            type="button"
            onClick={() => rotateByStep(REDUCE_MOTION_STEP_DEG)}
            aria-label="Rotate badge right 45 degrees"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0B0B0B] text-white flex items-center justify-center hover:bg-white/10 transition-colors"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
