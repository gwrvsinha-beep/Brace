import { Lock } from 'lucide-react';
import level1Badge from '../assets/badges/level-1.png';
import level2Badge from '../assets/badges/level-2.png';
import level3Badge from '../assets/badges/level-3.png';
import level4Badge from '../assets/badges/level-4.png';
import level5Badge from '../assets/badges/level-5.png';
import level6Badge from '../assets/badges/level-6.png';
import level7Badge from '../assets/badges/level-7.png';
import { useBraceStore } from '../store/useBraceStore';
import type { LevelDefinition } from '../types/brace';
import { BadgeSmoke, type SmokeIntensity } from './BadgeSmoke';

export const BADGE_IMAGES: Record<number, string> = {
  1: level1Badge,
  2: level2Badge,
  3: level3Badge,
  4: level4Badge,
  5: level5Badge,
  6: level6Badge,
  7: level7Badge,
};

export function resolveBadgeImageSrc(levelNumber: number): string {
  return BADGE_IMAGES[levelNumber] ?? BADGE_IMAGES[1];
}

interface BadgeArtworkProps {
  level: LevelDefinition;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  locked?: boolean;
  smokeIntensity?: 'none' | SmokeIntensity;
  smokeBurst?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BadgeArtworkProps['size']>, string> = {
  xs: 'w-9 h-9',
  sm: 'w-12 h-12',
  md: 'w-20 h-20',
  lg: 'w-32 h-32',
  xl: 'w-44 h-44',
};

export function BadgeArtwork({
  level,
  size = 'md',
  locked = false,
  smokeIntensity = 'none',
  smokeBurst = false,
  className = '',
}: BadgeArtworkProps) {
  const reduceMotion = useBraceStore((s) => s.reduceMotion);
  const imageSrc = resolveBadgeImageSrc(level.level);
  const sizeClass = SIZE_CLASSES[size];
  const showSmoke = !locked && smokeIntensity !== 'none';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none overflow-visible ${sizeClass} ${className}`}
      aria-label={`${level.name} badge${locked ? ' (locked)' : ''}`}
    >
      {showSmoke && (
        <BadgeSmoke
          level={level.level}
          size={size}
          intensity={smokeIntensity}
          burst={smokeBurst}
          disabled={reduceMotion}
        />
      )}

      <div className="relative z-10 w-full h-full flex items-center justify-center">
        <img
          src={imageSrc}
          alt={`${level.name} rank emblem`}
          className={`w-full h-full object-contain ${
            locked ? 'grayscale brightness-[0.15] contrast-125' : ''
          }`}
        />

        {locked && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-8 h-8 rounded-full bg-[#1C1B1A]/90 flex items-center justify-center">
              <Lock className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
