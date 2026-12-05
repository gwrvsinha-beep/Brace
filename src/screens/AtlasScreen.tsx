import { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, RefreshCw, Send } from 'lucide-react';
import { AtlasProposalCard } from '../components/atlas/AtlasProposalCard';
import { EmptyStateCard } from '../components/ScreenStateBanner';
import { useBraceStore } from '../store/useBraceStore';
import type { SleepQuality, SorenessLevel } from '../types/brace';
import { getLocalDateKey } from '../utils/xp';

const QUICK_REPLIES = [
  'Morning check-in',
  '12-week goal plan',
  'Weekly report',
  'Plan my week',
];

const SLEEP_SHORT: Array<{ id: SleepQuality; label: string }> = [
  { id: 'poor', label: 'Poor' },
  { id: 'fair', label: 'Fair' },
  { id: 'good', label: 'Good' },
  { id: 'great', label: 'Great' },
];

const SORENESS_SHORT: Array<{ id: SorenessLevel; label: string }> = [
  { id: 'none', label: 'Fresh' },
  { id: 'mild', label: 'Mild' },
  { id: 'moderate', label: 'Mod' },
  { id: 'high', label: 'High' },
];

export function AtlasScreen() {
  const profile = useBraceStore((s) => s.profile);
  const chatMessages = useBraceStore((s) => s.chatMessages);
  const atlasTyping = useBraceStore((s) => s.atlasTyping);
  const streamingReply = useBraceStore((s) => s.streamingReply);
  const atlasDraftPrefill = useBraceStore((s) => s.atlasDraftPrefill);
  const atlasChangeLog = useBraceStore((s) => s.atlasChangeLog);
  const dailyCheckIns = useBraceStore((s) => s.dailyCheckIns);
  const submitDailyCheckIn = useBraceStore((s) => s.submitDailyCheckIn);
  const sendAtlasMessage = useBraceStore((s) => s.sendAtlasMessage);
  const retryAtlasMessage = useBraceStore((s) => s.retryAtlasMessage);
  const setAtlasDraftPrefill = useBraceStore((s) => s.setAtlasDraftPrefill);
  const toggleProposalItemSelection = useBraceStore((s) => s.toggleProposalItemSelection);
  const updateProposalItemArgs = useBraceStore((s) => s.updateProposalItemArgs);
  const applyAtlasProposal = useBraceStore((s) => s.applyAtlasProposal);
  const cancelAtlasProposal = useBraceStore((s) => s.cancelAtlasProposal);
  const undoAtlasChange = useBraceStore((s) => s.undoAtlasChange);

  const [draft, setDraft] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [viewportShrunk, setViewportShrunk] = useState(false);
  const [compactViewport, setCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [visualHeightPx, setVisualHeightPx] = useState<number | null>(null);
  const [stripSleep, setStripSleep] = useState<SleepQuality>('good');
  const [stripSoreness, setStripSoreness] = useState<SorenessLevel>('none');

  const todayKey = getLocalDateKey();
  const todayCheckIn = dailyCheckIns.find((c) => c.dateKey === todayKey) ?? null;
  const isRestrictedHealth = profile.ageRange === 'under_18' || Boolean(profile.healthCaution);

  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isKeyboardOpen = viewportShrunk || (inputFocused && compactViewport);

  const scrollToLatest = useCallback((instant = false) => {
    const el = listContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
    scrollEndRef.current?.scrollIntoView({
      behavior: instant ? 'auto' : 'smooth',
      block: 'end',
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const baselineHeightRef = { current: window.innerHeight };

    const updateViewportState = () => {
      const isNarrow = window.innerWidth < 1024;
      setCompactViewport(isNarrow);

      const vv = window.visualViewport;
      if (vv) {
        const diff = baselineHeightRef.current - vv.height;
        const shrunk = diff > 120;
        setViewportShrunk(shrunk);
        setVisualHeightPx(shrunk ? Math.max(240, vv.height - 96) : null);
      }
    };

    const handleWindowResize = () => {
      if (window.innerHeight > baselineHeightRef.current) {
        baselineHeightRef.current = window.innerHeight;
      }
      updateViewportState();
    };

    updateViewportState();
    window.addEventListener('resize', handleWindowResize);
    window.visualViewport?.addEventListener('resize', updateViewportState);
    return () => {
      window.removeEventListener('resize', handleWindowResize);
      window.visualViewport?.removeEventListener('resize', updateViewportState);
    };
  }, []);

  useEffect(() => {
    if (atlasDraftPrefill) {
      setDraft(atlasDraftPrefill);
      setAtlasDraftPrefill(null);
      inputRef.current?.focus();
    }
  }, [atlasDraftPrefill, setAtlasDraftPrefill]);

  useEffect(() => {
    scrollToLatest(Boolean(streamingReply));
  }, [chatMessages.length, atlasTyping, streamingReply, scrollToLatest]);

  useEffect(() => {
    if (isKeyboardOpen) {
      const id = window.requestAnimationFrame(() => scrollToLatest(true));
      return () => window.cancelAnimationFrame(id);
    }
  }, [isKeyboardOpen, scrollToLatest]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || atlasTyping) return;
    setDraft('');
    await sendAtlasMessage(text);
    inputRef.current?.focus();
  };

  const handleChip = async (chip: string) => {
    if (atlasTyping) return;
    if (chip === '12-week goal plan') {
      await sendAtlasMessage(
        isRestrictedHealth
          ? 'Help me build a 12-week strength and consistency goal plan'
          : 'Help me set a 12-week goal plan'
      );
      return;
    }
    if (chip === 'Weekly report') {
      await sendAtlasMessage(
        "Give me my weekly report, spot plateaus, and set next week's focus"
      );
      return;
    }
    await sendAtlasMessage(chip);
  };

  return (
    <div
      style={visualHeightPx ? { height: `${visualHeightPx}px` } : undefined}
      className="flex flex-col h-[calc(100dvh-6.25rem)] lg:h-[calc(100dvh-4rem)] max-w-3xl mx-auto overflow-hidden"
    >
      {/* Header — shrinks to compact single line when keyboard is visible */}
      <div
        data-testid="atlas-header"
        data-keyboard-open={isKeyboardOpen ? 'true' : 'false'}
        className={`bg-[#1C1B1A] rounded-[24px] shrink-0 transition-all ${
          isKeyboardOpen ? 'px-5 py-2.5 mb-2' : 'px-6 py-4 mb-3'
        }`}
      >
        <h1
          className={`font-bold tracking-tight text-white ${
            isKeyboardOpen ? 'text-base leading-tight' : 'text-xl'
          }`}
        >
          Atlas
        </h1>
        {!isKeyboardOpen && (
          <p className="w-full text-xs text-[#8A8886] mt-0.5">
            {profile.atlasPersonality} tone · Context synced to your habits &amp; workouts
          </p>
        )}
      </div>

      {/* Compact Morning Check-in Strip when today isn't logged yet */}
      {!todayCheckIn && !isKeyboardOpen && (
        <div
          data-testid="atlas-checkin-strip"
          className="bg-[#1C1B1A] rounded-2xl px-4 py-3 mb-2.5 shrink-0 space-y-2 border border-white/5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-[#3F8F77]" aria-hidden="true" />
              <span className="text-xs font-semibold text-white">
                Morning check-in · Adjust today
              </span>
            </div>
            <button
              type="button"
              onClick={() => submitDailyCheckIn({ sleepQuality: stripSleep, soreness: stripSoreness })}
              className="min-h-[30px] px-3 rounded-xl bg-[#3F8F77] text-white text-[11px] font-semibold hover:bg-[#357a65] transition-colors"
            >
              Save check-in
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-[#8A8886] mr-0.5">Sleep:</span>
              {SLEEP_SHORT.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={stripSleep === opt.id}
                  onClick={() => setStripSleep(opt.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                    stripSleep === opt.id
                      ? 'bg-white text-[#0B0B0B]'
                      : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-[#8A8886] mr-0.5">Sore:</span>
              {SORENESS_SHORT.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={stripSoreness === opt.id}
                  onClick={() => setStripSoreness(opt.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                    stripSoreness === opt.id
                      ? 'bg-white text-[#0B0B0B]'
                      : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Chat Transcript — fills remaining space cleanly above composer */}
      <div
        ref={listContainerRef}
        className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 pb-4"
        aria-live="polite"
      >
        {chatMessages.length === 0 && !atlasTyping ? (
          <EmptyStateCard
            title="Start a conversation with Atlas"
            description="Ask about your weekly training split, morning check-in, 12-week goals, or weekly report."
            actionLabel="Plan my week"
            onAction={() => handleChip('Plan my week')}
          />
        ) : (
          chatMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const isFailed = msg.status === 'failed';
            const changeEntry = msg.proposal?.appliedChangeLogId
              ? atlasChangeLog.find((c) => c.id === msg.proposal?.appliedChangeLogId)
              : undefined;
            const isUndone = changeEntry?.status === 'undone';

            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-[24px] px-5 py-3.5 text-sm leading-relaxed whitespace-pre-line ${
                    isUser
                      ? 'bg-white text-[#0B0B0B] font-medium'
                      : 'bg-[#1C1B1A] text-white'
                  }`}
                >
                  {!isUser && (
                    <p className="text-[11px] font-medium text-[#8A8886] mb-1">
                      Atlas
                    </p>
                  )}
                  {(isFailed || msg.content) && (
                    <p>{isFailed ? msg.errorMessage || 'Could not reach Atlas.' : msg.content}</p>
                  )}
                  {msg.proposal && (
                    <AtlasProposalCard
                      messageId={msg.id}
                      proposal={msg.proposal}
                      isUndone={isUndone}
                      onToggleItem={toggleProposalItemSelection}
                      onUpdateItemArgs={updateProposalItemArgs}
                      onApply={applyAtlasProposal}
                      onCancel={cancelAtlasProposal}
                      onUndo={(changeId) => undoAtlasChange(changeId, true)}
                    />
                  )}
                  {isFailed && (
                    <button
                      type="button"
                      onClick={() => retryAtlasMessage(msg.id)}
                      className="mt-3 min-h-[40px] px-3.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/10 transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}

        {atlasTyping && (
          <div className="flex justify-start">
            <div className="max-w-[85%] bg-[#1C1B1A] rounded-[24px] px-5 py-3.5 text-sm leading-relaxed whitespace-pre-line text-white">
              <p className="text-[11px] font-medium text-[#8A8886] mb-1">Atlas</p>
              {streamingReply ? (
                <p>{streamingReply}</p>
              ) : (
                <p className="text-xs text-[#8A8886]">Atlas is typing...</p>
              )}
            </div>
          </div>
        )}
        <div ref={scrollEndRef} className="h-2 shrink-0" />
      </div>

      {/* Quick Reply Chips (hidden when keyboard is open) + Input */}
      <div className="pt-3 border-t border-white/5 bg-[#0B0B0B] space-y-3 shrink-0">
        {!isKeyboardOpen && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {QUICK_REPLIES.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={atlasTyping}
                onClick={() => handleChip(chip)}
                className="min-h-[40px] px-4 rounded-2xl bg-[#1C1B1A] text-white text-xs font-medium whitespace-nowrap shrink-0 hover:bg-[#2A2927] disabled:opacity-50 transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            disabled={atlasTyping}
            placeholder="Message Atlas..."
            aria-label="Message Atlas"
            className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#1C1B1A] text-white placeholder-[#8A8886] text-sm border border-white/10 focus:outline-none focus:border-white/35 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={atlasTyping || !draft.trim()}
            aria-label="Send message"
            className="min-h-[48px] min-w-[48px] rounded-2xl bg-white text-[#0B0B0B] flex items-center justify-center hover:bg-white/90 disabled:opacity-40 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
