export const MAX_TILT_X_DEG = 20;
export const AUTO_SETTLE_DELAY_MS = 3000;
export const DOUBLE_TAP_WINDOW_MS = 280;
export const REDUCE_MOTION_STEP_DEG = 45;
export const WHOOSH_SPEED_THRESHOLD_DEG_PER_SEC = 240;

export interface RotationPhysicsState {
  yaw: number;
  tiltX: number;
  velocityYaw: number; // deg/sec
}

export interface ThicknessLayerSpec {
  zOffsetPx: number;
  brightness: number;
}

export function clampTiltX(tiltDeg: number): number {
  return Math.max(-MAX_TILT_X_DEG, Math.min(MAX_TILT_X_DEG, tiltDeg));
}

export function nearestFrontTargetDeg(yawDeg: number): number {
  return Math.round(yawDeg / 360) * 360;
}

export function normalizeSignedDeg(yawDeg: number): number {
  let a = yawDeg % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return a;
}

export function didCrossFrontFacing(prevYaw: number, nextYaw: number): boolean {
  if (prevYaw === nextYaw) return false;
  const prevNorm = normalizeSignedDeg(prevYaw);
  const nextNorm = normalizeSignedDeg(nextYaw);
  if (prevNorm === 0) return false;
  return (
    Math.abs(prevNorm) < 90 &&
    Math.abs(nextNorm) < 90 &&
    ((prevNorm < 0 && nextNorm >= 0) || (prevNorm > 0 && nextNorm <= 0))
  );
}

export function stepMomentumFrame(
  state: RotationPhysicsState,
  dtSeconds: number
): { next: RotationPhysicsState; crossedFront: boolean; settled: boolean } {
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSeconds));
  const frictionPer60FpsFrame = 0.955;
  const decay = Math.pow(frictionPer60FpsFrame, clampedDt * 60);

  const nextVelocity = state.velocityYaw * decay;
  const nextYaw = state.yaw + nextVelocity * clampedDt;
  // Tilt gently returns toward 0 during momentum coast
  const nextTilt = state.tiltX * Math.pow(0.9, clampedDt * 60);

  const crossedFront = didCrossFrontFacing(state.yaw, nextYaw);
  const settled = Math.abs(nextVelocity) < 8 && Math.abs(nextTilt) < 0.25;

  return {
    next: {
      yaw: nextYaw,
      tiltX: settled ? 0 : nextTilt,
      velocityYaw: settled ? 0 : nextVelocity,
    },
    crossedFront,
    settled,
  };
}

export function stepEaseToTarget(
  currentYaw: number,
  currentTiltX: number,
  targetYaw: number,
  dtSeconds: number,
  speed: number = 8.0
): { yaw: number; tiltX: number; done: boolean } {
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSeconds));
  const factor = 1 - Math.exp(-speed * clampedDt);
  const dy = targetYaw - currentYaw;
  const dt = 0 - currentTiltX;

  if (Math.abs(dy) < 0.35 && Math.abs(dt) < 0.2) {
    return { yaw: targetYaw, tiltX: 0, done: true };
  }

  return {
    yaw: currentYaw + dy * factor,
    tiltX: currentTiltX + dt * factor,
    done: false,
  };
}

export function buildThicknessLayers(
  count: number = 12,
  stepPx: number = 0.55
): ThicknessLayerSpec[] {
  const clampedCount = Math.max(8, Math.min(14, count));
  const layers: ThicknessLayerSpec[] = [];
  const half = ((clampedCount - 1) / 2) * stepPx;

  // Inner metallic layers packed at sub-pixel spacing for a seamless solid coin edge
  for (let i = 1; i < clampedCount - 1; i++) {
    const progressFromFront = i / (clampedCount - 1);
    const zOffsetPx = Number((half - i * stepPx).toFixed(2));
    const brightness = Number((0.84 - progressFromFront * 0.5).toFixed(2));
    layers.push({ zOffsetPx, brightness });
  }
  return layers;
}

export function computeShadowMetrics(yawDeg: number): {
  scaleX: number;
  translateX: number;
  opacity: number;
} {
  const rad = (yawDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.sin(rad);
  return {
    scaleX: Number((0.42 + 0.58 * cos).toFixed(3)),
    translateX: Number((sin * 8).toFixed(2)),
    opacity: Number((0.32 + 0.28 * cos).toFixed(3)),
  };
}

export function computeSpecularMetrics(yawDeg: number): {
  offsetPercent: number;
  opacity: number;
} {
  const norm = normalizeSignedDeg(yawDeg);
  // Sweeps left-to-right across the medallion as it rotates around Y
  const offsetPercent = Number((50 + (norm / 90) * 65).toFixed(1));
  const facing = Math.max(0, Math.cos((norm * Math.PI) / 180));
  const opacity = Number((0.18 + facing * 0.42).toFixed(3));
  return { offsetPercent, opacity };
}
