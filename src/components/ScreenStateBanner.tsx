import { AlertCircle, RefreshCw } from 'lucide-react';

export function LoadingCard({ label = 'Loading...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#1C1B1A] rounded-[24px] p-6 animate-pulse space-y-3"
    >
      <div className="h-4 w-32 bg-white/10 rounded" />
      <div className="h-3 w-48 bg-white/5 rounded" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function EmptyStateCard({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-[#1C1B1A] rounded-[24px] p-6 text-center space-y-3">
      <p className="text-base font-semibold text-white">{title}</p>
      <p className="text-sm text-[#8A8886] max-w-sm mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-[44px] px-5 rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold hover:bg-white/90 transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorStateCard({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-[#1C1B1A] rounded-[24px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-white/10"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-white shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-white">Something went wrong</p>
          <p className="text-sm text-[#8A8886] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] px-4 rounded-2xl bg-[#2A2927] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#353330] transition-colors shrink-0"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
