import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useBraceStore } from '../store/useBraceStore';
import { getLocalDateKey, sumXpEvents } from '../utils/xp';
import {
  computeThisWeekXp,
  filterXpEvents,
  formatXpEventTypeLabel,
  getAvailableXpFilters,
  groupXpEventsByDay,
  paginateXpEvents,
  XP_HISTORY_PAGE_SIZE,
  type XpHistoryFilter,
} from '../utils/xpHistory';

export function XpHistoryScreen() {
  const xpEvents = useBraceStore((s) => s.xpEvents);
  const goBackProfileSubView = useBraceStore((s) => s.goBackProfileSubView);

  const [activeFilter, setActiveFilter] = useState<XpHistoryFilter>('all');
  const [visibleCount, setVisibleCount] = useState<number>(XP_HISTORY_PAGE_SIZE);

  const todayKey = getLocalDateKey();
  const totalXp = useMemo(() => sumXpEvents(xpEvents), [xpEvents]);
  const thisWeekXp = useMemo(
    () => computeThisWeekXp(xpEvents, todayKey),
    [xpEvents, todayKey]
  );
  const availableFilters = useMemo(() => getAvailableXpFilters(xpEvents), [xpEvents]);
  const effectiveFilter = availableFilters.some((f) => f.id === activeFilter)
    ? activeFilter
    : 'all';

  const filteredEvents = useMemo(
    () => filterXpEvents(xpEvents, effectiveFilter),
    [xpEvents, effectiveFilter]
  );

  const paged = useMemo(
    () => paginateXpEvents(filteredEvents, visibleCount, XP_HISTORY_PAGE_SIZE),
    [filteredEvents, visibleCount]
  );

  const dayGroups = useMemo(
    () => groupXpEventsByDay(paged.items, todayKey),
    [paged.items, todayKey]
  );

  return (
    <div className="space-y-6" data-testid="xp-history-screen">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={goBackProfileSubView}
          aria-label="Back"
          className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#1C1B1A] border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5 text-white" aria-hidden="true" />
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">XP history</h1>
      </div>

      {/* Top Summary: Total XP & This Week's XP */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-5 grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-[#8A8886]">Total XP</p>
          <p
            data-testid="xp-history-total"
            className="text-2xl sm:text-3xl font-bold text-white tabular-nums mt-1"
          >
            {totalXp.toLocaleString()} XP
          </p>
        </div>
        <div>
          <p className="text-xs text-[#8A8886]">This Week&apos;s XP</p>
          <p
            data-testid="xp-history-week"
            className="text-2xl sm:text-3xl font-bold text-[#3F8F77] tabular-nums mt-1"
          >
            +{thisWeekXp.toLocaleString()} XP
          </p>
        </div>
      </section>

      {/* Filter Chips (only categories present in user data) */}
      {availableFilters.length > 0 && (
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="Filter XP history"
        >
          {availableFilters.map((f) => {
            const active = effectiveFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setActiveFilter(f.id);
                  setVisibleCount(XP_HISTORY_PAGE_SIZE);
                }}
                aria-pressed={active}
                className={`min-h-[40px] px-4 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white text-[#0B0B0B]'
                    : 'bg-[#1C1B1A] text-[#8A8886] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Day-grouped XP list or Empty State */}
      {xpEvents.length === 0 ? (
        <section className="bg-[#1C1B1A] rounded-[24px] p-6 text-center space-y-2">
          <p className="text-sm font-medium text-white">
            No XP yet. Complete a habit to earn your first XP.
          </p>
        </section>
      ) : dayGroups.length === 0 ? (
        <section className="bg-[#1C1B1A] rounded-[24px] p-6 text-center space-y-2">
          <p className="text-sm font-medium text-white">No XP events in this category yet.</p>
        </section>
      ) : (
        <div className="space-y-5">
          {dayGroups.map((group) => (
            <section key={group.dateKey} className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8A8886] px-1">
                {group.heading}
              </h2>
              <div className="bg-[#1C1B1A] rounded-[24px] p-3 space-y-2">
                {group.events.map((evt) => (
                  <div
                    key={evt.id}
                    className="bg-[#0B0B0B] rounded-2xl px-4 py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white leading-snug line-clamp-2">
                        {evt.label}
                      </p>
                      <p className="text-xs text-[#8A8886] mt-0.5">
                        {formatXpEventTypeLabel(evt.type)}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-[#3F8F77] tabular-nums shrink-0 pt-0.5">
                      +{evt.amount} XP
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}

          {paged.hasMore && (
            <button
              type="button"
              onClick={() => setVisibleCount(paged.nextCount)}
              className="w-full min-h-[46px] rounded-2xl bg-[#1C1B1A] text-white text-sm font-semibold hover:bg-white/10 transition-colors"
            >
              Show more ({paged.remaining} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
