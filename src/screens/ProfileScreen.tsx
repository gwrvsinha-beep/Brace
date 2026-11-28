import { useState } from 'react';
import { Bell, ChevronRight, Lock, RotateCcw, Trash2 } from 'lucide-react';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { EmptyStateCard } from '../components/ScreenStateBanner';
import { notificationService } from '../services/notificationService';
import { useBraceStore } from '../store/useBraceStore';
import type { AchievementItem, AtlasPersonality, UnitSystem } from '../types/brace';
import {
  computeHabitStreak,
  getLevelForXp,
  sumXpEvents,
} from '../utils/xp';

const PERSONALITIES: AtlasPersonality[] = ['Balanced', 'Tough', 'Gentle'];

export function ProfileScreen() {
  const profile = useBraceStore((s) => s.profile);
  const habits = useBraceStore((s) => s.habits);
  const completions = useBraceStore((s) => s.completions);
  const workoutSessions = useBraceStore((s) => s.workoutSessions);
  const xpEvents = useBraceStore((s) => s.xpEvents);
  const setActiveSubView = useBraceStore((s) => s.setActiveSubView);
  const updateProfilePatch = useBraceStore((s) => s.updateProfilePatch);
  const setUnits = useBraceStore((s) => s.setUnits);
  const setAtlasPersonality = useBraceStore((s) => s.setAtlasPersonality);
  const updateReminders = useBraceStore((s) => s.updateReminders);
  const soundEffectsEnabled = useBraceStore((s) => s.soundEffectsEnabled);
  const reduceMotion = useBraceStore((s) => s.reduceMotion);
  const setSoundEffectsEnabled = useBraceStore((s) => s.setSoundEffectsEnabled);
  const setReduceMotion = useBraceStore((s) => s.setReduceMotion);
  const clearChat = useBraceStore((s) => s.clearChat);
  const resetAllData = useBraceStore((s) => s.resetAllData);

  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [confirmResetData, setConfirmResetData] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState('');

  const totalXp = sumXpEvents(xpEvents);
  const levelInfo = getLevelForXp(totalXp);
  const streak = computeHabitStreak(completions, habits);

  const initials = (profile.name || 'B')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const weightDisplay =
    profile.units === 'metric'
      ? `${profile.bodyStats.weightKg} kg`
      : `${Math.round(profile.bodyStats.weightKg * 2.20462)} lbs`;

  const heightDisplay =
    profile.units === 'metric'
      ? `${profile.bodyStats.heightCm} cm`
      : `${Math.floor(profile.bodyStats.heightCm / 30.48)}'${Math.round(
          (profile.bodyStats.heightCm % 30.48) / 2.54
        )}"`;

  const achievements: AchievementItem[] = [
    {
      id: 'ach_streak_7',
      title: '7-Day Momentum',
      description: 'Reach a 7-day habit streak',
      unlocked: streak >= 7,
      progressLabel: `${Math.min(streak, 7)}/7 days`,
    },
    {
      id: 'ach_streak_15',
      title: 'Fortnight Standard',
      description: 'Hold a 15-day habit streak',
      unlocked: streak >= 15,
      progressLabel: `${Math.min(streak, 15)}/15 days`,
    },
    {
      id: 'ach_workouts_3',
      title: 'Iron Rhythm',
      description: 'Log at least 3 completed workouts',
      unlocked: workoutSessions.length >= 3,
      progressLabel: `${Math.min(workoutSessions.length, 3)}/3 workouts`,
    },
    {
      id: 'ach_guardian',
      title: 'Guardian Rank',
      description: 'Reach 500 Total XP',
      unlocked: totalXp >= 500,
      progressLabel: `${Math.min(totalXp, 500)}/500 XP`,
    },
  ];

  const handleEnableNotifications = async () => {
    const perm = await notificationService.requestPermission();
    updateReminders({ enabled: true });
    if (perm === 'granted') {
      notificationService.sendLocalNotification(
        'Brace Reminders Active',
        notificationService.getNextReminderSummary(profile.reminders)
      );
      setNotifFeedback('Local reminders enabled.');
    } else if (perm === 'unsupported') {
      setNotifFeedback('Browser notifications unavailable; in-app schedule saved.');
    } else {
      setNotifFeedback('Permission not granted; reminder times saved locally.');
    }
  };

  const recentXp = [...xpEvents].reverse().slice(0, 12);

  return (
    <div className="space-y-6">
      {/* Header Profile Card */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#0B0B0B] border border-white/10 flex items-center justify-center text-xl font-bold text-white shrink-0">
            {initials}
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {profile.name || 'Athlete'}
            </h1>
            <p className="text-sm text-[#8A8886] mt-0.5 tabular-nums">
              {profile.goal.replace(/_/g, ' ')} · {totalXp.toLocaleString()} Total XP
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setActiveSubView('levels')}
          className="min-h-[56px] px-4 py-2 rounded-2xl bg-[#0B0B0B] flex items-center gap-3 hover:bg-white/5 transition-colors self-start sm:self-auto"
        >
          <BadgeArtwork level={levelInfo.current} size="xs" smokeIntensity="light" />
          <div className="text-left">
            <p className="text-xs text-[#8A8886]">Level {levelInfo.current.level}</p>
            <p className="text-sm font-semibold text-white">{levelInfo.current.name}</p>
          </div>
          <ChevronRight className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Body Stats, Achievements, XP Log */}
        <div className="lg:col-span-7 space-y-6">
          {/* Body Stats & Goals */}
          <section className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Body Stats &amp; Targets</h2>
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-[#0B0B0B] rounded-2xl p-4">
                <p className="text-xs text-[#8A8886]">Weight</p>
                <p className="text-lg font-bold text-white tabular-nums mt-1">
                  {weightDisplay}
                </p>
              </div>
              <div className="bg-[#0B0B0B] rounded-2xl p-4">
                <p className="text-xs text-[#8A8886]">Height</p>
                <p className="text-lg font-bold text-white tabular-nums mt-1">
                  {heightDisplay}
                </p>
              </div>
              <div className="bg-[#0B0B0B] rounded-2xl p-4">
                <p className="text-xs text-[#8A8886]">Weekly Goal</p>
                <p className="text-lg font-bold text-white tabular-nums mt-1">
                  {profile.daysPerWeek} days
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <label htmlFor="weight-adjust" className="text-xs text-[#8A8886] shrink-0">
                Update weight (kg)
              </label>
              <input
                id="weight-adjust"
                type="number"
                min={35}
                max={250}
                value={profile.bodyStats.weightKg}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    updateProfilePatch({
                      bodyStats: { ...profile.bodyStats, weightKg: val },
                    });
                  }
                }}
                className="w-24 min-h-[40px] px-3 rounded-xl bg-[#0B0B0B] text-white text-sm tabular-nums border border-white/10"
              />
            </div>
          </section>

          {/* Achievements */}
          <section className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Achievements</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {achievements.map((ach) => (
                <div
                  key={ach.id}
                  className="bg-[#0B0B0B] rounded-2xl p-4 flex flex-col justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{ach.title}</p>
                    <p className="text-xs text-[#8A8886] mt-0.5">{ach.description}</p>
                  </div>
                  <p
                    className={`text-xs font-medium tabular-nums ${
                      ach.unlocked ? 'text-[#3F8F77]' : 'text-[#8A8886]'
                    }`}
                  >
                    {ach.unlocked ? 'Unlocked' : ach.progressLabel}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* XP History Log */}
          <section className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">XP History Log</h2>
              <span className="text-xs text-[#8A8886] tabular-nums">
                {xpEvents.length} events
              </span>
            </div>

            {recentXp.length === 0 ? (
              <EmptyStateCard
                title="No XP logged yet"
                description="Complete a daily habit or workout to record your first XP event."
              />
            ) : (
              <div className="space-y-2">
                {recentXp.map((evt) => (
                  <div
                    key={evt.id}
                    className="bg-[#0B0B0B] rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {evt.label}
                      </p>
                      <p className="text-xs text-[#8A8886] tabular-nums mt-0.5">
                        {evt.dateKey} · {evt.type.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-[#3F8F77] tabular-nums shrink-0">
                      +{evt.amount} XP
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Settings */}
        <section className="lg:col-span-5 bg-[#1C1B1A] rounded-[24px] p-6 space-y-6 h-fit">
          <h2 className="text-lg font-bold text-white">Settings</h2>

          {/* Units */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[#8A8886]">Units</span>
            <div className="grid grid-cols-2 gap-2">
              {(['metric', 'imperial'] as UnitSystem[]).map((u) => {
                const active = profile.units === u;
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnits(u)}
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

          {/* Atlas Personality */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[#8A8886]">Atlas Personality</span>
            <div className="grid grid-cols-3 gap-2">
              {PERSONALITIES.map((p) => {
                const active = profile.atlasPersonality === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAtlasPersonality(p)}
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

          {/* Reminders & Notifications */}
          <div className="space-y-3 pt-2 border-t border-white/5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white">Local Reminders</span>
              <button
                type="button"
                onClick={
                  profile.reminders.enabled
                    ? () => updateReminders({ enabled: false })
                    : handleEnableNotifications
                }
                aria-pressed={profile.reminders.enabled}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                  profile.reminders.enabled
                    ? 'bg-[#3F8F77] text-white'
                    : 'bg-[#0B0B0B] text-[#8A8886]'
                }`}
              >
                {profile.reminders.enabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="habit-time" className="text-xs text-[#8A8886]">
                  Habit time
                </label>
                <input
                  id="habit-time"
                  type="time"
                  value={profile.reminders.habitReminderTime}
                  onChange={(e) => updateReminders({ habitReminderTime: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0B0B] text-white text-sm tabular-nums border border-white/10"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="streak-time" className="text-xs text-[#8A8886]">
                  Streak alert
                </label>
                <input
                  id="streak-time"
                  type="time"
                  value={profile.reminders.streakAtRiskTime}
                  onChange={(e) => updateReminders({ streakAtRiskTime: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0B0B] text-white text-sm tabular-nums border border-white/10"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleEnableNotifications}
              className="w-full min-h-[44px] rounded-2xl bg-[#0B0B0B] text-white text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-white/10 transition-colors"
            >
              <Bell className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
              <span>Test Reminder Notification</span>
            </button>
            {notifFeedback && (
              <p className="text-xs text-[#3F8F77]">{notifFeedback}</p>
            )}
          </div>

          {/* Sound effects & Reduce motion */}
          <div className="space-y-3 pt-2 border-t border-white/5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white">Sound effects</span>
              <button
                type="button"
                data-testid="toggle-sound-effects"
                onClick={() => setSoundEffectsEnabled(!soundEffectsEnabled)}
                aria-pressed={soundEffectsEnabled}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                  soundEffectsEnabled
                    ? 'bg-[#3F8F77] text-white'
                    : 'bg-[#0B0B0B] text-[#8A8886]'
                }`}
              >
                {soundEffectsEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white">Reduce motion</span>
              <button
                type="button"
                data-testid="toggle-reduce-motion"
                onClick={() => setReduceMotion(!reduceMotion)}
                aria-pressed={reduceMotion}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                  reduceMotion
                    ? 'bg-[#3F8F77] text-white'
                    : 'bg-[#0B0B0B] text-[#8A8886]'
                }`}
              >
                {reduceMotion ? 'On' : 'Off'}
              </button>
            </div>
          </div>

          {/* Dark Mode Locked On */}
          <div className="bg-[#0B0B0B] rounded-2xl px-4 py-3.5 flex items-center justify-between">
            <span className="text-sm text-white">Appearance</span>
            <span className="text-xs text-[#8A8886] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dark mode locked on</span>
            </span>
          </div>

          {/* Clear Chat & Reset Data */}
          <div className="space-y-2.5 pt-2 border-t border-white/5">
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
    </div>
  );
}
