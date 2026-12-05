import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#1C1B1A] border border-amber-500/30 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg"
    >
      <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
      <span>Offline mode — local data cached</span>
    </div>
  );
}
