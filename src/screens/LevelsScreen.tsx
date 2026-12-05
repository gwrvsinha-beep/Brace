import { useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { RotatableBadge } from '../components/RotatableBadge';
import { useBraceStore } from '../store/useBraceStore';
import { LEVEL_DEFINITIONS, getLevelForXp, sumXpEvents } from '../utils/xp';

export function LevelsScreen() {
  const xpEvents = useBraceStore((s) => s.xpEvents);
  const setActiveSubView = useBraceStore((s) => s.setActiveSubView);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const totalXp = sumXpEvents(xpEvents);
  const levelInfo = getLevelForXp(totalXp);
  const [selectedCarouselLevel, setSelectedCarouselLevel] = useState<number>(
    levelInfo.current.level
  );

  const scrollCarousel = (direction: 'left' | 'right') => {
    if (!carouselRef.current) return;
    const offset = direction === 'left' ? -320 : 320;
    carouselRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setActiveSubView('none')}
          aria-label="Back"
          className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#1C1B1A] flex items-center justify-center hover:bg-white/10 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-white" aria-hidden="true" />
        </button>
        <h1 className="text-2xl font-bold tracking-tight text-white">Levels &amp; Ranks</h1>
      </div>

      {/* Large Centered Current Badge */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-8 flex flex-col items-center text-center">
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="mb-5"
        >
          <RotatableBadge
            level={levelInfo.current}
            size="xl"
            smokeIntensity="full"
            showIdleHint
          />
        </motion.div>

        <p className="text-xs font-medium text-[#8A8886]">
          Level {levelInfo.current.level} of 7
        </p>
        <h2 className="text-3xl font-bold tracking-tight text-white mt-1">
          {levelInfo.current.name}
        </h2>
        <p className="text-sm text-[#8A8886] max-w-md mt-2">
          {levelInfo.current.description}
        </p>

        <div className="w-full max-w-md mt-7 space-y-2.5">
          <div className="flex items-center justify-between text-sm tabular-nums">
            <span className="font-semibold text-white">
              {levelInfo.isMaxLevel
                ? 'MAX LEVEL'
                : `${levelInfo.xpIntoLevel} / ${levelInfo.xpRequiredForNext} XP`}
            </span>
            <span className="text-[#8A8886]">
              {totalXp.toLocaleString()} Total XP
            </span>
          </div>
          <div className="w-full h-3 bg-[#0B0B0B] rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-[#3F8F77] rounded-full"
              initial={false}
              animate={{ width: `${Math.round(levelInfo.progressRatio * 100)}%` }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
          {!levelInfo.isMaxLevel && levelInfo.next && (
            <p className="text-xs text-[#8A8886] tabular-nums">
              {levelInfo.next.minXp - totalXp} XP remaining to unlock {levelInfo.next.name}
            </p>
          )}
        </div>
      </section>

      {/* Horizontal Carousel of All 7 Badges */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-white">All 7 Emblems</h3>
            <span className="text-xs text-[#8A8886] tabular-nums">
              {LEVEL_DEFINITIONS.filter((l) => totalXp >= l.minXp).length} / 7 unlocked
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollCarousel('left')}
              aria-label="Scroll emblems left"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0B0B0B] text-white flex items-center justify-center hover:bg-white/10 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollCarousel('right')}
              aria-label="Scroll emblems right"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0B0B0B] text-white flex items-center justify-center hover:bg-white/10 transition-colors"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          ref={carouselRef}
          className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth"
          role="region"
          aria-label="Level emblems carousel"
        >
          {LEVEL_DEFINITIONS.map((lvl) => {
            const unlocked = totalXp >= lvl.minXp;
            const isCurrent = levelInfo.current.level === lvl.level;
            const isSelected = unlocked && selectedCarouselLevel === lvl.level;

            return (
              <button
                key={lvl.level}
                type="button"
                onClick={() => {
                  if (unlocked) setSelectedCarouselLevel(lvl.level);
                }}
                aria-pressed={isSelected}
                className={`snap-start shrink-0 w-44 rounded-2xl p-4 flex flex-col items-center text-center transition-colors ${
                  isSelected
                    ? 'bg-[#0B0B0B] border border-[#3F8F77]/60'
                    : 'bg-[#0B0B0B] border border-white/5'
                } ${unlocked ? 'cursor-pointer hover:border-white/20' : 'cursor-default'}`}
              >
                <BadgeArtwork
                  level={lvl}
                  size="lg"
                  locked={!unlocked}
                  smokeIntensity={isSelected ? 'full' : 'none'}
                  className="mb-3"
                />
                <p className="text-xs text-[#8A8886]">Level {lvl.level}</p>
                <p className="text-base font-bold text-white mt-0.5">{lvl.name}</p>
                <p className="text-xs tabular-nums mt-1 text-[#8A8886]">
                  {unlocked
                    ? isCurrent
                      ? 'Current Rank'
                      : 'Unlocked'
                    : `${lvl.minXp.toLocaleString()} XP required`}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
