import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useBraceStore } from '../store/useBraceStore';
import type { AtlasPersonality, SettingsSectionId, UnitSystem } from '../types/brace';
import { sumXpEvents } from '../utils/xp';

const PERSONALITIES: AtlasPersonality[] = ['Balanced', 'Tough', 'Gentle'];

export function SettingsScreen() {
  const profile = useBraceStore((s) => s.profile);
  const xpEvents = useBraceStore((s) => s.xpEvents);
  const soundEffectsEnabled = useBraceStore((s) => s.soundEffectsEnabled);
  const reduceMotion = useBraceStore((s) => s.reduceMotion);
  const allowAtlasEdits = useBraceStore((s) => s.allowAtlasEdits);
  const atlasChangeLog = useBraceStore((s) => s.atlasChangeLog);
  const settingsFocusSection = useBraceStore((s) => s.settingsFocusSection);

  const goBackProfileSubView = useBraceStore((s) => s.goBackProfileSubView);
  const openXpHistory = useBraceStore((s) => s.openXpHistory);
  const clearSettingsFocusSection = useBraceStore((s) => s.clearSettingsFocusSection);
  const setUnits = useBraceStore((s) => s.setUnits);
  const setAtlasPersonality = useBraceStore((s) => s.setAtlasPersonality);
  const setAllowAtlasEdits = useBraceStore((s) => s.setAllowAtlasEdits);
  const updateProfilePatch = useBraceStore((s) => s.updateProfilePatch);
  const undoAtlasChange = useBraceStore((s) => s.undoAtlasChange);
  const setSoundEffectsEnabled = useBraceStore((s) => s.setSoundEffectsEnabled);
  const setReduceMotion = useBraceStore((s) => s.setReduceMotion);
  const startEditingOnboarding = useBraceStore((s) => s.startEditingOnboarding);
  const clearChat = useBraceStore((s) => s.clearChat);
  const resetAllData = useBraceStore((s) => s.resetAllData);

  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [confirmResetData, setConfirmResetData] = useState(false);
  const [showAtlasHistory, setShowAtlasHistory] = useState(false);
  const [highlightedSection, setHighlightedSection] = useState<SettingsSectionId | null>(null);

  const sectionRefs = useRef<Partial<Record<SettingsSectionId, HTMLElement | null>>>({});

  useEffect(() => {
    if (!settingsFocusSection) return;
    setHighlightedSection(settingsFocusSection);
    const el = sectionRefs.current[settingsFocusSection];
    if (el) {
      el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    }
    const timer = window.setTimeout(() => {
      setHighlightedSection(null);
      clearSettingsFocusSection();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [settingsFocusSection, clearSettingsFocusSection, reduceMotion]);

  const totalXp = sumXpEvents(xpEvents);

  const highlightClass = (sec: SettingsSectionId) =>
    highlightedSection === sec ? 'ring-2 ring-[#3F8F77]/80' : '';

  return (
    <div className="space-y-6" data-testid="settings-screen">
      {/* Top Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={goBackProfileSubView}
          aria-label="Back to Profile"
          className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#1C1B1A] border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5 text-white" aria-hidden="true" />
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Settings</h1>
      </div>

      {/* Prominent XP History Row */}
      <button
        type="button"
        data-testid="settings-xp-history-button"
        onClick={() => openXpHistory('settings')}
        className="w-full min-h-[60px] bg-[#1C1B1A] rounded-[24px] px-5 py-4 flex items-center justify-between gap-3 hover:bg-white/10 transition-colors border border-white/5"
      >
        <span className="text-base font-semibold text-white">XP history</span>
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#3F8F77] tabular-nums shrink-0">
          <span>{totalXp.toLocaleString()} XP</span>
          <ChevronRight className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
        </span>
      </button>

      {/* Group 1: General */}
      <section
        id="settings-section-general"
        ref={(el) => {
          sectionRefs.current.general = el;
        }}
        aria-labelledby="settings-heading-general"
        className="space-y-2.5"
      >
        <h2
          id="settings-heading-general"
          className="text-xs font-semibold uppercase tracking-wider text-[#8A8886] px-1"
        >
          General
        </h2>
        <div
          className={`bg-[#1C1B1A] rounded-[24px] p-5 space-y-2.5 transition-all duration-300 ${highlightClass(
            'general'
          )}`}
        >
          <span className="text-xs font-medium text-[#8A8886] block">Units</span>
          <div className="grid grid-cols-2 gap-2">
            {(['metric', 'imperial'] as UnitSystem[]).map((u) => {
              const active = profile.units === u;
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnits(u)}
                  aria-pressed={active}
                  className={`min-h-[44px] rounded-2xl text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-white text-[#0B0B0B]'
                      : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                  }`}
                >
                  {u === 'metric' ? 'Metric (kg / cm)' : 'Imperial (lbs / in)'}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Group 2: Atlas */}
      <section
        id="settings-section-atlas"
        ref={(el) => {
          sectionRefs.current.atlas = el;
        }}
        aria-labelledby="settings-heading-atlas"
        className="space-y-2.5"
      >
        <h2
          id="settings-heading-atlas"
          className="text-xs font-semibold uppercase tracking-wider text-[#8A8886] px-1"
        >
          Atlas
        </h2>
        <div
          className={`bg-[#1C1B1A] rounded-[24px] p-5 space-y-4 transition-all duration-300 ${highlightClass(
            'atlas'
          )}`}
        >
          <div className="space-y-2">
            <span className="text-xs font-medium text-[#8A8886] block">Tone</span>
            <div className="grid grid-cols-3 gap-2">
              {PERSONALITIES.map((p) => {
                const active = profile.atlasPersonality === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAtlasPersonality(p)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-2xl text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white text-[#0B0B0B]'
                        : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">Allow Atlas to edit my app</p>
              <p className="text-xs text-[#8A8886]">
                Propose habit, workout, and split edits with confirmation cards
              </p>
            </div>
            <button
              type="button"
              data-testid="toggle-allow-atlas-edits"
              onClick={() => setAllowAtlasEdits(!allowAtlasEdits)}
              aria-pressed={allowAtlasEdits}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors shrink-0 ${
                allowAtlasEdits ? 'bg-[#3F8F77] text-white' : 'bg-[#0B0B0B] text-[#8A8886]'
              }`}
            >
              {allowAtlasEdits ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">Health caution mode</p>
              <p className="text-xs text-[#8A8886]">
                Blocks fat-loss calorie targets, HIIT, and high-volume plans
              </p>
            </div>
            <button
              type="button"
              data-testid="toggle-health-caution"
              onClick={() => updateProfilePatch({ healthCaution: !profile.healthCaution })}
              aria-pressed={Boolean(profile.healthCaution)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors shrink-0 ${
                profile.healthCaution ? 'bg-[#3F8F77] text-white' : 'bg-[#0B0B0B] text-[#8A8886]'
              }`}
            >
              {profile.healthCaution ? 'On' : 'Off'}
            </button>
          </div>

          <button
            type="button"
            data-testid="atlas-changes-button"
            onClick={() => setShowAtlasHistory((v) => !v)}
            className="w-full min-h-[44px] px-4 rounded-2xl bg-[#0B0B0B] text-white text-xs font-medium flex items-center justify-between hover:bg-white/10 transition-colors"
          >
            <span>Atlas changes</span>
            <span className="text-[#8A8886] tabular-nums">
              {atlasChangeLog.length} {atlasChangeLog.length === 1 ? 'entry' : 'entries'}
            </span>
          </button>

          {showAtlasHistory && (
            <div
              data-testid="atlas-changes-list"
              className="bg-[#0B0B0B] rounded-2xl p-3 space-y-2 max-h-64 overflow-y-auto"
            >
              {atlasChangeLog.length === 0 ? (
                <p className="text-xs text-[#8A8886] py-1">
                  No Atlas changes applied in the last 30 days.
                </p>
              ) : (
                atlasChangeLog.map((entry) => {
                  const dateLabel = new Date(entry.timestamp).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  });
                  return (
                    <div
                      key={entry.id}
                      className="bg-[#1C1B1A] rounded-xl p-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white">{entry.title}</p>
                        <p className="text-[11px] text-[#8A8886] mt-0.5 leading-snug">
                          {dateLabel} · {entry.summary}
                        </p>
                        <p
                          className={`text-[11px] font-medium mt-1 ${
                            entry.status === 'undone' ? 'text-[#8A8886]' : 'text-[#3F8F77]'
                          }`}
                        >
                          {entry.status === 'undone'
                            ? 'Undone'
                            : entry.status === 'partial'
                            ? 'Partial'
                            : 'Applied'}
                        </p>
                      </div>
                      {entry.status !== 'undone' && (
                        <button
                          type="button"
                          onClick={() => undoAtlasChange(entry.id, false)}
                          className="min-h-[34px] px-3 rounded-xl bg-[#0B0B0B] text-white text-xs font-medium hover:bg-white/10 transition-colors shrink-0"
                        >
                          Undo
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </section>

      {/* Group 3: Reminders and sound */}
      <section
        id="settings-section-reminders_sound"
        ref={(el) => {
          sectionRefs.current.reminders_sound = el;
        }}
        aria-labelledby="settings-heading-reminders-sound"
        className="space-y-2.5"
      >
        <h2
          id="settings-heading-reminders-sound"
          className="text-xs font-semibold uppercase tracking-wider text-[#8A8886] px-1"
        >
          Reminders and sound
        </h2>
        <div
          className={`bg-[#1C1B1A] rounded-[24px] p-5 space-y-3 transition-all duration-300 ${highlightClass(
            'reminders_sound'
          )}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-white">Sound effects</span>
            <button
              type="button"
              data-testid="toggle-sound-effects"
              onClick={() => setSoundEffectsEnabled(!soundEffectsEnabled)}
              aria-pressed={soundEffectsEnabled}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                soundEffectsEnabled ? 'bg-[#3F8F77] text-white' : 'bg-[#0B0B0B] text-[#8A8886]'
              }`}
            >
              {soundEffectsEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <span className="text-sm font-medium text-white">Reduce motion</span>
            <button
              type="button"
              data-testid="toggle-reduce-motion"
              onClick={() => setReduceMotion(!reduceMotion)}
              aria-pressed={reduceMotion}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                reduceMotion ? 'bg-[#3F8F77] text-white' : 'bg-[#0B0B0B] text-[#8A8886]'
              }`}
            >
              {reduceMotion ? 'On' : 'Off'}
            </button>
          </div>

          <div className="bg-[#0B0B0B] rounded-2xl px-4 py-3.5 flex items-center justify-between">
            <span className="text-sm text-white">Appearance</span>
            <span className="text-xs text-[#8A8886] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dark mode locked on</span>
            </span>
          </div>
        </div>
      </section>

      {/* Group 4: Data */}
      <section
        id="settings-section-data"
        ref={(el) => {
          sectionRefs.current.data = el;
        }}
        aria-labelledby="settings-heading-data"
        className="space-y-2.5"
      >
        <h2
          id="settings-heading-data"
          className="text-xs font-semibold uppercase tracking-wider text-[#8A8886] px-1"
        >
          Data
        </h2>
        <div
          className={`bg-[#1C1B1A] rounded-[24px] p-5 space-y-2.5 transition-all duration-300 ${highlightClass(
            'data'
          )}`}
        >
          <button
            type="button"
            data-testid="edit-onboarding-button"
            onClick={startEditingOnboarding}
            className="w-full min-h-[44px] rounded-2xl bg-[#0B0B0B] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-white/10 transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
            <span>Edit onboarding answers</span>
          </button>

          {!confirmClearChat ? (
            <button
              type="button"
              onClick={() => setConfirmClearChat(true)}
              className="w-full min-h-[44px] rounded-2xl bg-[#0B0B0B] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-white/10 transition-colors"
            >
              <Trash2 className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
              <span>Clear chat</span>
            </button>
          ) : (
            <div className="bg-[#0B0B0B] rounded-2xl p-3.5 flex items-center justify-between gap-2">
              <span className="text-xs text-white">Erase Atlas history?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearChat(false)}
                  className="min-h-[36px] px-3 rounded-xl bg-[#1C1B1A] text-xs text-[#8A8886]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearChat();
                    setConfirmClearChat(false);
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold"
                >
                  Confirm
                </button>
              </div>
            </div>
          )}

          {!confirmResetData ? (
            <button
              type="button"
              onClick={() => setConfirmResetData(true)}
              className="w-full min-h-[44px] rounded-2xl bg-[#0B0B0B] text-[#8A8886] text-sm font-medium inline-flex items-center justify-center gap-2 hover:text-white hover:bg-white/10 transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reset data</span>
            </button>
          ) : (
            <div className="bg-[#0B0B0B] rounded-2xl p-3.5 flex items-center justify-between gap-2">
              <span className="text-xs text-white">Reset all local data?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetData(false)}
                  className="min-h-[36px] px-3 rounded-xl bg-[#1C1B1A] text-xs text-[#8A8886]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetAllData();
                    setConfirmResetData(false);
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold"
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
