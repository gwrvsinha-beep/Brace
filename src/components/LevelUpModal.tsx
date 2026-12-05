import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { soundService } from '../services/soundService';
import { useBraceStore } from '../store/useBraceStore';
import { RotatableBadge } from './RotatableBadge';
import { usePrefersReducedMotion } from './BadgeSmoke';

export function LevelUpModal() {
  const pendingLevelUp = useBraceStore((s) => s.pendingLevelUp);
  const reduceMotion = useBraceStore((s) => s.reduceMotion);
  const dismissLevelUp = useBraceStore((s) => s.dismissLevelUp);
  const systemReduced = usePrefersReducedMotion();
  const disableMotion = reduceMotion || systemReduced;

  const newLevelNum = pendingLevelUp?.newLevel.level ?? null;

  useEffect(() => {
    if (newLevelNum !== null) {
      soundService.play('levelUp');
    }
  }, [newLevelNum]);

  return (
    <AnimatePresence>
      {pendingLevelUp && (
        <motion.div
          initial={disableMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: disableMotion ? 0 : 0.25 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="level-up-title"
          className="fixed inset-0 z-[95] bg-[#0B0B0B]/95 backdrop-blur-md flex items-center justify-center p-6"
        >
          <motion.div
            initial={disableMotion ? false : { opacity: 0, scale: 0.88, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ duration: disableMotion ? 0 : 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md bg-[#1C1B1A] rounded-[24px] p-8 text-center flex flex-col items-center"
          >
            <p className="text-xs font-medium tracking-wider uppercase text-[#3F8F77] mb-4">
              Level {pendingLevelUp.newLevel.level} Unlocked
            </p>

            <motion.div
              initial={disableMotion ? false : { scale: 0.72, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{
                delay: disableMotion ? 0 : 0.08,
                duration: disableMotion ? 0 : 0.45,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="relative mb-6"
            >
              <RotatableBadge
                level={pendingLevelUp.newLevel}
                size="xl"
                smokeIntensity="full"
                smokeBurst
                spinOnAppear
                className="relative"
              />
            </motion.div>

            <h2
              id="level-up-title"
              className="text-3xl font-bold tracking-tight text-white mb-2"
            >
              {pendingLevelUp.newLevel.name}
            </h2>
            <p className="text-sm text-[#8A8886] mb-6">
              {pendingLevelUp.newLevel.description}
            </p>

            <div className="w-full bg-[#0B0B0B] rounded-2xl p-4 text-left mb-7">
              <p className="text-xs font-medium text-[#8A8886] mb-1">Atlas</p>
              <p className="text-sm text-white leading-relaxed">
                {pendingLevelUp.atlasMessage}
              </p>
            </div>

            <button
              type="button"
              onClick={dismissLevelUp}
              className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 active:scale-[0.98] transition-all"
            >
              Continue
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
