import { useEffect, useRef, useState } from 'react';
import { Lock, Pencil, RefreshCw, Send, Sparkles, X } from 'lucide-react';
import { useBraceStore } from '../../store/useBraceStore';
import type { AtlasProposalItem, CustomSplit, Split } from '../../types/brace';
import {
  buildEditedCustomSplitFromAtlas,
  cloneSplitForEditing,
} from '../../utils/splitMetadata';
import { AtlasProposalCard } from '../atlas/AtlasProposalCard';

const SPLIT_QUICK_CHIPS = [
  'Make it shorter',
  'Fewer training days',
  'Only dumbbells',
  'Home version',
  'Add more arms',
  'Easier',
  'Harder',
  'My shoulder hurts',
  "Swap exercises I can't do",
] as const;

interface EditSplitWithAtlasSheetProps {
  split: Split | CustomSplit;
  onClose: () => void;
  onOpenManualEditor: (
    editableCopy: CustomSplit,
    fromProposal?: { messageId: string; splitId: string }
  ) => void;
}

export function EditSplitWithAtlasSheet({
  split,
  onClose,
  onOpenManualEditor,
}: EditSplitWithAtlasSheetProps) {
  const profile = useBraceStore((s) => s.profile);
  const exerciseSwaps = useBraceStore((s) => s.exerciseSwaps);
  const allowAtlasEdits = useBraceStore((s) => s.allowAtlasEdits);
  const atlasChangeLog = useBraceStore((s) => s.atlasChangeLog);
  const splitChatMessagesBySplitId = useBraceStore((s) => s.splitChatMessagesBySplitId);
  const splitAtlasTyping = useBraceStore((s) => s.splitAtlasTyping);
  const splitStreamingReply = useBraceStore((s) => s.splitStreamingReply);

  const sendSplitAtlasMessage = useBraceStore((s) => s.sendSplitAtlasMessage);
  const retrySplitAtlasMessage = useBraceStore((s) => s.retrySplitAtlasMessage);
  const toggleSplitProposalItemSelection = useBraceStore(
    (s) => s.toggleSplitProposalItemSelection
  );
  const applySplitAtlasProposal = useBraceStore((s) => s.applySplitAtlasProposal);
  const cancelSplitAtlasProposal = useBraceStore((s) => s.cancelSplitAtlasProposal);
  const undoAtlasChange = useBraceStore((s) => s.undoAtlasChange);
  const openSettings = useBraceStore((s) => s.openSettings);

  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const messages = splitChatMessagesBySplitId[split.id] ?? [];

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages.length, splitStreamingReply, splitAtlasTyping]);

  const handleSend = (text?: string) => {
    const prompt = (text ?? input).trim();
    if (!prompt || splitAtlasTyping) return;
    if (!text) setInput('');
    void sendSplitAtlasMessage(split.id, prompt);
  };

  const handleEditProposalSplit = (messageId: string, item: AtlasProposalItem) => {
    const proposed = buildEditedCustomSplitFromAtlas({
      sourceSplit: split,
      args: item.args,
      profile,
      exerciseSwaps,
    });
    onOpenManualEditor(proposed, { messageId, splitId: split.id });
  };

  const handleManualFallback = () => {
    const editable = cloneSplitForEditing({
      split,
      profile,
      exerciseSwaps,
      source: 'manual',
      asNewCopy: false,
    });
    onOpenManualEditor(editable);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-split-atlas-title"
      data-testid="edit-split-with-atlas-sheet"
    >
      <div className="w-full max-w-2xl h-[92dvh] bg-[#141312] rounded-t-[28px] border-t border-white/10 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#3F8F77]" aria-hidden="true" />
              <h2 id="edit-split-atlas-title" className="text-base font-bold text-white">
                Edit with Atlas
              </h2>
            </div>
            <p className="text-xs text-[#8A8886] truncate mt-0.5">{split.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Edit with Atlas"
            className="min-h-[40px] min-w-[40px] rounded-2xl bg-[#1C1B1A] text-[#8A8886] hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Allow Atlas Edits Off Notice */}
        {!allowAtlasEdits && (
          <div
            data-testid="atlas-edits-off-notice"
            className="mx-5 mt-4 bg-[#1C1B1A] border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0"
          >
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#8A8886] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-white">
                  Atlas split edits are turned off
                </p>
                <p className="text-xs text-[#8A8886] mt-0.5">
                  Turn on &ldquo;Allow Atlas to edit my app&rdquo; in Settings to preview and apply changes here.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="open-atlas-settings-link"
              onClick={() => openSettings('atlas')}
              className="min-h-[38px] px-3.5 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold hover:bg-white/90 shrink-0"
            >
              Open Atlas settings
            </button>
          </div>
        )}

        {/* Quick Action Chips */}
        <div className="px-5 py-3 border-b border-white/5 flex items-center gap-2 overflow-x-auto shrink-0">
          {SPLIT_QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={splitAtlasTyping}
              onClick={() => handleSend(chip)}
              className="min-h-[36px] px-3.5 rounded-2xl bg-[#1C1B1A] text-white/90 text-xs font-medium whitespace-nowrap shrink-0 hover:bg-white/10 disabled:opacity-50 transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Chat History */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {messages.length === 0 && !splitAtlasTyping && (
            <div className="bg-[#1C1B1A] rounded-2xl p-4 space-y-1.5">
              <p className="text-sm font-semibold text-white">
                Tell Atlas how to adjust {split.name}
              </p>
              <p className="text-xs text-[#8A8886] leading-relaxed">
                Pick a quick adjustment above or describe your constraint (equipment, time, soreness, or exercises to swap). Every edit shows a confirmation preview before applying.
              </p>
            </div>
          )}

          {messages.map((msg) => {
            if (msg.status === 'failed') {
              return (
                <div
                  key={msg.id}
                  className="bg-[#1C1B1A] border border-white/10 rounded-2xl p-4 space-y-3"
                >
                  <p className="text-xs text-red-300">
                    {msg.errorMessage || 'Could not reach Atlas right now.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => retrySplitAtlasMessage(split.id, msg.id)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleManualFallback}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit manually instead</span>
                    </button>
                  </div>
                </div>
              );
            }

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl bg-white text-[#0B0B0B] px-4 py-2.5 text-sm font-medium">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const linkedLog = msg.proposal?.appliedChangeLogId
              ? atlasChangeLog.find((c) => c.id === msg.proposal?.appliedChangeLogId)
              : undefined;
            const isUndone = linkedLog?.status === 'undone';

            return (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[92%] w-full rounded-2xl bg-[#1C1B1A] px-4 py-3 text-sm text-white leading-relaxed">
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  {msg.proposal && (
                    <AtlasProposalCard
                      messageId={msg.id}
                      proposal={msg.proposal}
                      isUndone={isUndone}
                      onToggleItem={(mId, itemId) =>
                        toggleSplitProposalItemSelection(split.id, mId, itemId)
                      }
                      onUpdateItemArgs={() => {}}
                      onApply={(mId) => applySplitAtlasProposal(split.id, mId)}
                      onCancel={(mId) => cancelSplitAtlasProposal(split.id, mId)}
                      onUndo={(chgId) => undoAtlasChange(chgId, false)}
                      onEditSplitProposal={handleEditProposalSplit}
                    />
                  )}
                </div>
              </div>
            );
          })}

          {splitAtlasTyping && (
            <div className="flex justify-start">
              <div className="max-w-[90%] rounded-2xl bg-[#1C1B1A] px-4 py-3 text-sm text-white">
                {splitStreamingReply ? (
                  <p className="whitespace-pre-wrap">{splitStreamingReply}</p>
                ) : (
                  <p className="text-xs text-[#8A8886]">Atlas is reviewing {split.name}…</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="px-4 py-3 border-t border-white/10 bg-[#0B0B0B] flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask Atlas to tweak ${split.name}…`}
            aria-label="Message Atlas about this split"
            className="flex-1 min-h-[44px] px-4 rounded-2xl bg-[#1C1B1A] text-white placeholder-[#8A8886] text-sm border border-white/10 focus:outline-none focus:border-white/30"
          />
          <button
            type="submit"
            disabled={!input.trim() || splitAtlasTyping}
            aria-label="Send message to Atlas"
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-white text-[#0B0B0B] flex items-center justify-center hover:bg-white/90 disabled:opacity-40 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
