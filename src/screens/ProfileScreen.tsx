import { useEffect, useState } from 'react';
import { ChevronRight, Settings } from 'lucide-react';
import { BadgeArtwork } from '../components/BadgeArtwork';
import { StreakCard } from '../components/StreakCard';
import { WeeklySummaryCard } from '../components/WeeklySummaryWidget';
import { useBraceStore } from '../store/useBraceStore';
import type { AchievementItem } from '../types/brace';
import {
  cmToFeetInches,
  formatHeightDisplay,
  formatWeightDisplay,
  kgToLbs,
  validateImperialHeightInput,
  validateMetricHeightInput,
  validateWeightInput,
} from '../utils/bodyStats';
import { computeHabitStreak, getLevelForXp, sumXpEvents } from '../utils/xp';

export function ProfileScreen() {
  const profile = useBraceStore((s) => s.profile);
  const habits = useBraceStore((s) => s.habits);
  const completions = useBraceStore((s) => s.completions);
  const workoutSessions = useBraceStore((s) => s.workoutSessions);
  const xpEvents = useBraceStore((s) => s.xpEvents);
  const reduceMotion = useBraceStore((s) => s.reduceMotion);
  const profileFocusTarget = useBraceStore((s) => s.profileFocusTarget);
  const clearProfileFocusTarget = useBraceStore((s) => s.clearProfileFocusTarget);
  const setActiveSubView = useBraceStore((s) => s.setActiveSubView);
  const openSettings = useBraceStore((s) => s.openSettings);
  const openXpHistory = useBraceStore((s) => s.openXpHistory);
  const updateProfilePatch = useBraceStore((s) => s.updateProfilePatch);
  const logWeightUpdate = useBraceStore((s) => s.logWeightUpdate);
  const weightHistory = useBraceStore((s) => s.weightHistory);

  const [showWeightHistory, setShowWeightHistory] = useState(false);
  const [statsFeedback, setStatsFeedback] = useState('');
  const [streakHighlighted, setStreakHighlighted] = useState(false);

  const [weightDraft, setWeightDraft] = useState<string>(() =>
    profile.units === 'metric'
      ? String(profile.bodyStats.weightKg)
      : String(kgToLbs(profile.bodyStats.weightKg))
  );
  const [heightCmDraft, setHeightCmDraft] = useState<string>(() =>
    String(Math.round(profile.bodyStats.heightCm))
  );
  const [heightFtDraft, setHeightFtDraft] = useState<string>(() =>
    String(cmToFeetInches(profile.bodyStats.heightCm).feet)
  );
  const [heightInDraft, setHeightInDraft] = useState<string>(() =>
    String(cmToFeetInches(profile.bodyStats.heightCm).inches)
  );

  useEffect(() => {
    setWeightDraft(
      profile.units === 'metric'
        ? String(profile.bodyStats.weightKg)
        : String(kgToLbs(profile.bodyStats.weightKg))
    );
  }, [profile.units, profile.bodyStats.weightKg]);

  useEffect(() => {
    setHeightCmDraft(String(Math.round(profile.bodyStats.heightCm)));
    const imp = cmToFeetInches(profile.bodyStats.heightCm);
    setHeightFtDraft(String(imp.feet));
    setHeightInDraft(String(imp.inches));
  }, [profile.units, profile.bodyStats.heightCm]);

  useEffect(() => {
    if (profileFocusTarget !== 'streak') return;
    setStreakHighlighted(true);
    const el = document.getElementById('streak-card');
    if (el) {
      el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    }
    const timer = window.setTimeout(() => {
      setStreakHighlighted(false);
      clearProfileFocusTarget();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [profileFocusTarget, clearProfileFocusTarget, reduceMotion]);

  const totalXp = sumXpEvents(xpEvents);
  const levelInfo = getLevelForXp(totalXp);
  const streak = computeHabitStreak(completions, habits);

  const initials = (profile.name || 'B')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const weightDisplay = formatWeightDisplay(profile.bodyStats.weightKg, profile.units);
  const heightDisplay = formatHeightDisplay(profile.bodyStats.heightCm, profile.units);

  const weightValidation = validateWeightInput(weightDraft, profile.units);
  const heightValidation =
    profile.units === 'metric'
      ? validateMetricHeightInput(heightCmDraft)
      : validateImperialHeightInput(heightFtDraft, heightInDraft);

  const handleSaveWeight = () => {
    if (!weightValidation.valid || weightValidation.weightKg === undefined) return;
    logWeightUpdate(weightValidation.weightKg);
    setStatsFeedback(
      `Saved weight (${formatWeightDisplay(weightValidation.weightKg, profile.units)}).`
    );
  };

  const handleSaveHeight = () => {
    if (!heightValidation.valid || heightValidation.heightCm === undefined) return;
    updateProfilePatch({
      bodyStats: { ...profile.bodyStats, heightCm: heightValidation.heightCm },
    });
    setStatsFeedback(
      `Saved height (${formatHeightDisplay(heightValidation.heightCm, profile.units)}).`
    );
  };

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

  return (
    <div className="space-y-6" data-testid="profile-screen">
      {/* 1. Header: Avatar, Name, Goal + clickable Total XP, Gear Settings button, Level badge row */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl bg-[#0B0B0B] border border-white/10 flex items-center justify-center text-xl font-bold text-white shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-white truncate">
                {profile.name || 'Athlete'}
              </h1>
              <p className="text-sm text-[#8A8886] capitalize mt-0.5">
                {profile.goal.replace(/_/g, ' ')}
              </p>
              <button
                type="button"
                data-testid="profile-total-xp-button"
                onClick={() => openXpHistory('profile')}
                className="text-sm text-white/90 hover:text-white underline-offset-4 hover:underline font-medium transition-colors tabular-nums mt-0.5 text-left"
              >
                {totalXp.toLocaleString()} Total XP
              </button>
            </div>
          </div>

          <button
            type="button"
            data-testid="profile-settings-button"
            onClick={() => openSettings()}
            aria-label="Settings"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#1C1B1A] border border-white/10 flex items-center justify-center text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <Settings className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setActiveSubView('levels')}
          className="w-full sm:w-auto min-h-[56px] px-4 py-2 rounded-2xl bg-[#0B0B0B] flex items-center justify-between sm:justify-start gap-3 hover:bg-white/5 transition-colors"
        >
          <div className="flex items-center gap-3">
            <BadgeArtwork level={levelInfo.current} size="xs" smokeIntensity="light" />
            <div className="text-left">
              <p className="text-xs text-[#8A8886]">Level {levelInfo.current.level}</p>
              <p className="text-sm font-semibold text-white">{levelInfo.current.name}</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
        </button>
      </section>

      {/* 2. Weekly Summary */}
      <WeeklySummaryCard />

      {/* 3. Current Streak */}
      <StreakCard highlighted={streakHighlighted} />

      {/* 4. Body Stats & Targets */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
        <h2 className="text-lg font-bold text-white">Body Stats &amp; Targets</h2>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="bg-[#0B0B0B] rounded-2xl p-3.5 sm:p-4" data-testid="profile-stat-weight">
            <p className="text-xs text-[#8A8886]">Weight</p>
            <p className="text-base sm:text-lg font-bold text-white tabular-nums whitespace-nowrap mt-1">
              {weightDisplay}
            </p>
          </div>
          <div className="bg-[#0B0B0B] rounded-2xl p-3.5 sm:p-4" data-testid="profile-stat-height">
            <p className="text-xs text-[#8A8886]">Height</p>
            <p className="text-base sm:text-lg font-bold text-white tabular-nums whitespace-nowrap mt-1">
              {heightDisplay}
            </p>
          </div>
          <div className="bg-[#0B0B0B] rounded-2xl p-3.5 sm:p-4">
            <p className="text-xs text-[#8A8886]">Weekly Goal</p>
            <p className="text-base sm:text-lg font-bold text-white tabular-nums whitespace-nowrap mt-1">
              {profile.daysPerWeek} days
            </p>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="weight-adjust" className="text-xs text-[#8A8886] w-32 shrink-0">
                Update weight ({profile.units === 'metric' ? 'kg' : 'lbs'})
              </label>
              <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                <div className="relative w-28">
                  <input
                    id="weight-adjust"
                    data-testid="profile-weight-input"
                    type="number"
                    inputMode="decimal"
                    step={profile.units === 'metric' ? '0.1' : '1'}
                    value={weightDraft}
                    onChange={(e) => {
                      setWeightDraft(e.target.value);
                      if (statsFeedback) setStatsFeedback('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveWeight();
                    }}
                    className="w-full min-h-[40px] pl-3 pr-10 rounded-xl bg-[#0B0B0B] text-white text-sm tabular-nums border border-white/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[#8A8886]">
                    {profile.units === 'metric' ? 'kg' : 'lbs'}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="profile-weight-save"
                  disabled={!weightValidation.valid}
                  onClick={handleSaveWeight}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Save
                </button>
              </div>
            </div>
            {weightValidation.error && (
              <p role="alert" className="text-xs text-amber-300">
                {weightValidation.error}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor={profile.units === 'metric' ? 'height-adjust-cm' : 'height-adjust-ft'}
                className="text-xs text-[#8A8886] w-32 shrink-0"
              >
                Update height ({profile.units === 'metric' ? 'cm' : 'ft, in'})
              </label>
              <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                {profile.units === 'metric' ? (
                  <div className="relative w-28">
                    <input
                      id="height-adjust-cm"
                      data-testid="profile-height-cm-input"
                      type="number"
                      inputMode="decimal"
                      step="1"
                      value={heightCmDraft}
                      onChange={(e) => {
                        setHeightCmDraft(e.target.value);
                        if (statsFeedback) setStatsFeedback('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveHeight();
                      }}
                      className="w-full min-h-[40px] pl-3 pr-9 rounded-xl bg-[#0B0B0B] text-white text-sm tabular-nums border border-white/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[#8A8886]">
                      cm
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="relative w-20">
                      <input
                        id="height-adjust-ft"
                        data-testid="profile-height-ft-input"
                        aria-label="Height feet"
                        type="number"
                        inputMode="numeric"
                        step="1"
                        value={heightFtDraft}
                        onChange={(e) => {
                          setHeightFtDraft(e.target.value);
                          if (statsFeedback) setStatsFeedback('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveHeight();
                        }}
                        className="w-full min-h-[40px] pl-3 pr-7 rounded-xl bg-[#0B0B0B] text-white text-sm tabular-nums border border-white/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-[#8A8886]">
                        ft
                      </span>
                    </div>
                    <div className="relative w-20">
                      <input
                        id="height-adjust-in"
                        data-testid="profile-height-in-input"
                        aria-label="Height inches"
                        type="number"
                        inputMode="numeric"
                        step="1"
                        value={heightInDraft}
                        onChange={(e) => {
                          setHeightInDraft(e.target.value);
                          if (statsFeedback) setStatsFeedback('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveHeight();
                        }}
                        className="w-full min-h-[40px] pl-3 pr-7 rounded-xl bg-[#0B0B0B] text-white text-sm tabular-nums border border-white/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-[#8A8886]">
                        in
                      </span>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  data-testid="profile-height-save"
                  disabled={!heightValidation.valid}
                  onClick={handleSaveHeight}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Save
                </button>
              </div>
            </div>
            {heightValidation.error && (
              <p role="alert" className="text-xs text-amber-300">
                {heightValidation.error}
              </p>
            )}
          </div>

          {statsFeedback && (
            <p className="text-xs text-[#3F8F77]" role="status">
              {statsFeedback}
            </p>
          )}

          <div className="pt-1 flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="weight-history-toggle"
              onClick={() => setShowWeightHistory((v) => !v)}
              className="text-xs text-[#8A8886] hover:text-white transition-colors tabular-nums"
            >
              Weight history ({weightHistory.length}{' '}
              {weightHistory.length === 1 ? 'entry' : 'entries'})
            </button>
          </div>

          {showWeightHistory && (
            <div
              data-testid="weight-history-list"
              className="bg-[#0B0B0B] rounded-2xl p-3 space-y-2 max-h-48 overflow-y-auto"
            >
              {weightHistory.length === 0 ? (
                <p className="text-xs text-[#8A8886]">No weight updates logged yet.</p>
              ) : (
                [...weightHistory]
                  .reverse()
                  .slice(0, 10)
                  .map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between text-xs tabular-nums"
                    >
                      <span className="text-[#8A8886]">{entry.dateKey}</span>
                      <span className="text-white font-semibold">
                        {formatWeightDisplay(entry.weightKg, profile.units)}
                      </span>
                    </div>
                  ))
              )}
            </div>
          )}
        </div>
      </section>

      {/* 5. Achievements */}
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
    </div>
  );
}
