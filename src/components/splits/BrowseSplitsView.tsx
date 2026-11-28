import { useMemo, useState } from 'react';
import { MessageSquare, Plus } from 'lucide-react';
import { TRAINING_SPLITS } from '../../data/splits';
import { recommendSplitForProfile } from '../../services/splitService';
import type { Split, UserProfile } from '../../types/brace';

const DAY_PILLS = [3, 4, 5, 6] as const;

interface BrowseSplitsViewProps {
  profile: UserProfile;
  activeSplitId: string | null;
  onPreviewSplit: (split: Split) => void;
  onCreateSplit: () => void;
  onAskAtlasForSplit: () => void;
}

export function BrowseSplitsView({
  profile,
  activeSplitId,
  onPreviewSplit,
  onCreateSplit,
  onAskAtlasForSplit,
}: BrowseSplitsViewProps) {
  const defaultDayFilter = useMemo(() => {
    const clamped = Math.max(3, Math.min(6, profile.daysPerWeek || 4));
    return clamped as 3 | 4 | 5 | 6;
  }, [profile.daysPerWeek]);

  const [selectedDays, setSelectedDays] = useState<3 | 4 | 5 | 6>(defaultDayFilter);

  const recommendedSplit = useMemo(
    () => recommendSplitForProfile(profile, TRAINING_SPLITS),
    [profile]
  );

  const splitsForDays = useMemo(
    () => TRAINING_SPLITS.filter((s) => s.daysPerWeek === selectedDays),
    [selectedDays]
  );

  return (
    <div className="space-y-6">
      {/* Days per week pill selector */}
      <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-white">Days per week</p>
          <span className="text-xs text-[#8A8886]">
            Your profile: {profile.daysPerWeek} days · {profile.experience}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Days per week">
          {DAY_PILLS.map((days) => {
            const active = selectedDays === days;
            return (
              <button
                key={days}
                type="button"
                onClick={() => setSelectedDays(days)}
                aria-pressed={active}
                className={`min-h-[44px] px-5 rounded-full text-sm font-semibold transition-colors tabular-nums ${
                  active
                    ? 'bg-white text-[#0B0B0B]'
                    : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                }`}
              >
                {days} days
              </button>
            );
          })}
        </div>
      </div>

      {/* Split Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {splitsForDays.map((split) => {
          const isRecommended = split.id === recommendedSplit.id;
          const isActive = split.id === activeSplitId;
          const trainingSessions = split.schedule
            .filter((d) => !d.isRest && d.session)
            .map((d) => d.session!);

          return (
            <article
              key={split.id}
              className="bg-[#1C1B1A] rounded-[24px] p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-medium text-[#8A8886] tabular-nums">
                    {split.daysPerWeek} days · {split.tag}
                  </span>
                  <div className="flex items-center gap-2">
                    {isRecommended && (
                      <span className="px-2.5 py-1 rounded-lg bg-white/10 text-white text-[11px] font-semibold">
                        Recommended for you
                      </span>
                    )}
                    {isActive && (
                      <span className="text-[11px] font-semibold text-[#3F8F77]">Active</span>
                    )}
                  </div>
                </div>

                <div>
                  <h2 className="text-lg font-bold text-white">{split.name}</h2>
                  <p className="text-sm text-[#8A8886] mt-1 leading-relaxed">
                    {split.description}
                  </p>
                </div>

                {/* Day chips */}
                <div className="flex flex-wrap gap-1.5">
                  {trainingSessions.map((sess, i) => (
                    <span
                      key={`${sess.id}_${i}`}
                      className="px-2.5 py-1 rounded-xl bg-[#0B0B0B] text-white/90 text-xs font-medium"
                    >
                      {sess.name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-white/5 flex items-center justify-between">
                <span className="text-xs text-[#8A8886]">{split.tag}</span>
                <button
                  type="button"
                  onClick={() => onPreviewSplit(split)}
                  className="min-h-[44px] px-5 rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold hover:bg-white/90 transition-colors"
                >
                  Preview
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Create your own split + Not sure? Ask Atlas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#1C1B1A] rounded-[24px] p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-white">Want full control?</p>
            <p className="text-xs text-[#8A8886] mt-0.5">
              Design your own days, muscles, and rep schemes.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateSplit}
            className="min-h-[44px] px-4 rounded-2xl bg-white text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/90 shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Create your own split</span>
          </button>
        </div>

        <div className="bg-[#1C1B1A] rounded-[24px] p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-white">Not sure? Ask Atlas</p>
            <p className="text-xs text-[#8A8886] mt-0.5">
              Ask your coach to recommend the best split for your goals.
            </p>
          </div>
          <button
            type="button"
            onClick={onAskAtlasForSplit}
            className="min-h-[44px] px-4 rounded-2xl bg-[#0B0B0B] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/10 shrink-0"
          >
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            <span>Ask Atlas</span>
          </button>
        </div>
      </div>
    </div>
  );
}
