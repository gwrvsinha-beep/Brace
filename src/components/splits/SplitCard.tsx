import { useEffect, useRef, useState } from 'react';
import { Activity, Dumbbell, Flame, Shield } from 'lucide-react';
import type { CustomSplit, Split } from '../../types/brace';
import {
  getSplitAccessibleLabel,
  getSplitImageObjectClass,
  getSplitImageSrc,
  getSplitShortLine,
  isSplitImageLoaded,
  markSplitImageLoaded,
} from '../../utils/splitMetadata';

interface SplitVisualProps {
  split: Split | CustomSplit;
  heightClassName?: string;
  priority?: boolean;
}

export function SplitVisualMedia({
  split,
  heightClassName = 'aspect-[16/10]',
}: SplitVisualProps) {
  const imageSrc = getSplitImageSrc(split);
  const objectClass = getSplitImageObjectClass(split);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const cachedOnRender = isSplitImageLoaded(imageSrc);
  const [loaded, setLoaded] = useState(cachedOnRender);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!imageSrc) {
      setLoaded(false);
      return;
    }
    if (isSplitImageLoaded(imageSrc)) {
      setLoaded(true);
      return;
    }
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      markSplitImageLoaded(imageSrc);
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [imageSrc]);

  const showFallback = !imageSrc || failed;
  const isVisible = loaded || cachedOnRender;

  return (
    <div
      className={`relative w-full overflow-hidden bg-[#141312] ${heightClassName}`}
    >
      {/* Subtle loading placeholder while uncached image fetches */}
      {!showFallback && !isVisible && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#181716]"
        />
      )}

      {!showFallback && imageSrc ? (
        <img
          ref={imgRef}
          src={imageSrc}
          alt=""
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => {
            markSplitImageLoaded(imageSrc);
            setLoaded(true);
          }}
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover ${objectClass} ${
            cachedOnRender
              ? 'opacity-100'
              : `transition-opacity duration-150 ${isVisible ? 'opacity-100' : 'opacity-0'}`
          }`}
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#232220] via-[#171615] to-[#0E0E0E] flex items-center justify-center"
        >
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'radial-gradient(circle at 22% 28%, rgba(63,143,119,0.35), transparent 52%), radial-gradient(circle at 80% 70%, rgba(255,255,255,0.12), transparent 45%)',
            }}
          />
          <div className="relative flex items-center gap-4 text-white/25">
            <Dumbbell className="w-8 h-8 -rotate-12" />
            {split.tag === 'Strength' ? (
              <Shield className="w-10 h-10 text-white/30" />
            ) : split.tag === 'Hypertrophy' ? (
              <Flame className="w-10 h-10 text-[#3F8F77]/50" />
            ) : (
              <Activity className="w-10 h-10 text-white/30" />
            )}
          </div>
        </div>
      )}

      {/* Dark gradient scrim for crisp badge & title legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#1C1B1A] via-[#1C1B1A]/45 to-black/35"
      />
    </div>
  );
}

interface SplitCardProps {
  split: Split | CustomSplit;
  isActive?: boolean;
  isRecommended?: boolean;
  isCustomized?: boolean;
  featured?: boolean;
  todayLabel?: string;
  onOpen: (split: Split | CustomSplit) => void;
}

export function SplitCard({
  split,
  isActive = false,
  isRecommended = false,
  isCustomized = false,
  featured = false,
  todayLabel,
  onOpen,
}: SplitCardProps) {
  const shortLine = getSplitShortLine(split);
  const accessibleLabel = getSplitAccessibleLabel(split);

  return (
    <button
      type="button"
      onClick={() => onOpen(split)}
      aria-label={accessibleLabel}
      data-testid={`split-card-${split.id}`}
      className={`w-full text-left bg-[#1C1B1A] rounded-[24px] overflow-hidden transition-transform active:scale-[0.99] hover:bg-[#22211F] ${
        isActive ? 'ring-2 ring-[#3F8F77]' : 'border border-white/5'
      }`}
    >
      <div className="relative">
        <SplitVisualMedia
          split={split}
          priority={featured}
          heightClassName={featured ? 'aspect-[16/10] max-h-[220px]' : 'aspect-[16/10] max-h-[190px]'}
        />

        {/* Top-right status badges */}
        <div className="absolute top-3.5 right-3.5 flex items-center gap-1.5">
          {isCustomized && (
            <span className="px-2.5 py-1 rounded-xl bg-[#0B0B0B]/85 border border-white/10 text-white text-[11px] font-semibold">
              Customized
            </span>
          )}
          {isActive && (
            <span className="px-2.5 py-1 rounded-xl bg-[#3F8F77] text-white text-[11px] font-semibold">
              Active
            </span>
          )}
        </div>

        {todayLabel && (
          <div className="absolute top-3.5 left-3.5">
            <span className="px-3 py-1 rounded-xl bg-[#0B0B0B]/85 border border-white/10 text-white text-xs font-medium">
              Today: {todayLabel}
            </span>
          </div>
        )}
      </div>

      <div className="p-5 pt-3 space-y-3">
        <div>
          <h3 className="text-[22px] font-bold tracking-tight text-white leading-snug">
            {split.name}
          </h3>
          <p className="text-sm text-[#8A8886] mt-1 leading-snug">{shortLine}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="px-2.5 py-1 rounded-xl bg-[#0B0B0B] text-white/90 text-xs font-medium tabular-nums">
            {split.daysPerWeek} days
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-[#0B0B0B] text-[#8A8886] text-xs font-medium">
            {split.tag}
          </span>
          {isRecommended && (
            <span className="px-2.5 py-1 rounded-xl bg-white/10 text-white text-xs font-medium">
              Recommended for you
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
