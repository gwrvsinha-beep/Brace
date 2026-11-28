import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { EmptyStateCard } from '../components/ScreenStateBanner';
import { useBraceStore } from '../store/useBraceStore';

const QUICK_REPLIES = [
  'Plan my week',
  'Quick 15-min workout',
  'Meal ideas',
  "I'm low on motivation",
];

export function AtlasScreen() {
  const profile = useBraceStore((s) => s.profile);
  const chatMessages = useBraceStore((s) => s.chatMessages);
  const atlasTyping = useBraceStore((s) => s.atlasTyping);
  const streamingReply = useBraceStore((s) => s.streamingReply);
  const atlasDraftPrefill = useBraceStore((s) => s.atlasDraftPrefill);
  const sendAtlasMessage = useBraceStore((s) => s.sendAtlasMessage);
  const retryAtlasMessage = useBraceStore((s) => s.retryAtlasMessage);
  const setAtlasDraftPrefill = useBraceStore((s) => s.setAtlasDraftPrefill);

  const [draft, setDraft] = useState('');
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const realMessageCount = chatMessages.filter((m) => m.status !== 'failed').length;

  useEffect(() => {
    if (atlasDraftPrefill) {
      setDraft(atlasDraftPrefill);
      setAtlasDraftPrefill(null);
      inputRef.current?.focus();
    }
  }, [atlasDraftPrefill, setAtlasDraftPrefill]);

  useEffect(() => {
    const el = listContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
    scrollEndRef.current?.scrollIntoView({
      behavior: streamingReply ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [chatMessages.length, atlasTyping, streamingReply]);

  useEffect(() => {
    if (!atlasTyping) {
      inputRef.current?.focus();
    }
  }, [atlasTyping]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || atlasTyping) return;
    setDraft('');
    await sendAtlasMessage(text);
  };

  const handleChip = async (prompt: string) => {
    if (atlasTyping) return;
    await sendAtlasMessage(prompt);
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-6.25rem)] lg:h-[calc(100dvh-4rem)] max-w-3xl mx-auto overflow-hidden">
      {/* Header */}
      <div className="bg-[#1C1B1A] rounded-[24px] px-6 py-4 mb-3 flex items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Atlas</h1>
          <p className="text-xs text-[#8A8886] mt-0.5">
            {profile.atlasPersonality} tone · Context synced to your habits &amp; workouts
          </p>
        </div>
        <span className="text-xs text-[#8A8886] tabular-nums" data-testid="atlas-message-count">
          {realMessageCount} {realMessageCount === 1 ? 'message' : 'messages'}
        </span>
      </div>

      {/* Chat Transcript — fills remaining space cleanly above chips and input */}
      <div
        ref={listContainerRef}
        className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 pb-6"
        aria-live="polite"
      >
        {chatMessages.length === 0 && !atlasTyping ? (
          <EmptyStateCard
            title="Start a conversation with Atlas"
            description="Ask about your weekly training split, nutrition targets, habit triggers, or recovery."
            actionLabel="Plan my week"
            onAction={() => handleChip('Plan my week')}
          />
        ) : (
          chatMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const isFailed = msg.status === 'failed';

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
                  <p>{isFailed ? msg.errorMessage || 'Could not reach Atlas.' : msg.content}</p>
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

      {/* Quick Reply Chips + Input */}
      <div className="pt-3 border-t border-white/5 bg-[#0B0B0B] space-y-3 shrink-0">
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

        <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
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
