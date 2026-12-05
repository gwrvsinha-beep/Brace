import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useBraceStore } from '../store/useBraceStore';

export function FloatingXpToast() {
  const floatingXpQueue = useBraceStore((s) => s.floatingXpQueue);
  const dismissFloatingXp = useBraceStore((s) => s.dismissFloatingXp);

  useEffect(() => {
    if (floatingXpQueue.length === 0) return;
    const timers = floatingXpQueue.map((item) =>
      window.setTimeout(() => dismissFloatingXp(item.id), 1900)
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [floatingXpQueue, dismissFloatingXp]);

  return (
    <div
      className="pointer-events-none fixed z-[90] flex flex-col items-end gap-2"
      style={{
        top: 'calc(env(safe-area-inset-top, 0px) + 16px)',
        right: 'calc(env(safe-area-inset-right, 0px) + 16px)',
      }}
      aria-live="polite"
    >
      <AnimatePresence>
        {floatingXpQueue.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 14, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="px-4 py-2 rounded-2xl bg-[#1C1B1A] border border-[#3F8F77]/40 shadow-lg"
          >
            <span className="text-sm font-semibold text-[#3F8F77] tabular-nums">
              {item.label}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
