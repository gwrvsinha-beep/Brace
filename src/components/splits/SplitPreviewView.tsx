import { useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Check, Users } from 'lucide-react';
import { REP_SCHEMES } from '../../config/repSchemes.config';
import { WEEKDAYS_ORDERED } from '../../data/splits';
import {
  applyCustomWeekdays,
  buildSessionExercises,
} from '../../services/splitService';
import type { Split, UserProfile, WeekdayId } from '../../types/brace';
import { formatEquipmentLabel, formatMuscleLabel } from './ExerciseSwapModal';

interface SplitPreviewViewProps {
  split: Split;
  profile: UserProfile;
  savedWeekdays?: WeekdayId[];
  isActiveSplit: boolean;
  onBack: () => void;
  onActivate: (splitId: string, chosenWeekdays: WeekdayId[]) => void;
}

export function SplitPreviewView({
  split,
  profile,
  savedWeekdays,
  isActiveSplit,
  onBack,
  onActivate,
}: SplitPreviewViewProps) {
  const defaultWeekdays = useMemo(() => {
    if (savedWeekdays && savedWeekdays.length === split.daysPerWeek) {
      return savedWeekdays;
    }
    return split.schedule.filter((d) => !d.isRest && d.session).map((d) => d.weekday);
  }, [savedWeekdays, split]);

  const [selectedWeekdays, setSelectedWeekdays] = useState<WeekdayId[]>(defaultWeekdays);
  const [selectedSampleDayIdx, setSelectedSampleDayIdx] = useState<number>(() => {
    const firstTrainIdx = split.schedule.findIndex((d) => !d.isRest && d.session);
    return firstTrainIdx >= 0 ? firstTrainIdx : 0;
  });

  const effectiveSchedule = useMemo(
    () =>
      selectedWeekdays.length === split.daysPerWeek
        ? applyCustomWeekdays(split, selectedWeekdays)
        : split.schedule,
    [split, selectedWeekdays]
  );

  const toggleWeekday = (wd: WeekdayId) => {
    setSelectedWeekdays((prev) => {
      if (prev.includes(wd)) {
        if (prev.length <= 1) return prev;
        return prev.filter((d) => d !== wd);
      }
      if (prev.length >= split.daysPerWeek) {
        // Replace oldest selected day to preserve target daysPerWeek seamlessly
        const next = [...prev.slice(1), wd];
        return WEEKDAYS_ORDERED.map((w) => w.id).filter((id) => next.includes(id));
      }
      const next = [...prev, wd];
      return WEEKDAYS_ORDERED.map((w) => w.id).filter((id) => next.includes(id));
    });
  };

  const weekdayCountValid = selectedWeekdays.length === split.daysPerWeek;
  const activePreviewDay = effectiveSchedule[selectedSampleDayIdx] ?? effectiveSchedule[0];

  const sampleExercises = useMemo(() => {
    if (!activePreviewDay?.session) return [];
    return buildSessionExercises({
      session: activePreviewDay.session,
      profile,
    });
  }, [activePreviewDay, profile]);

  const distinctStyles = useMemo(() => {
    const styles = new Set(
      split.schedule
        .filter((d) => !d.isRest && d.session)
        .map((d) => d.session!.style)
    );
    return Array.from(styles);
  }, [split]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to splits"
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#1C1B1A] flex items-center justify-center hover:bg-white/10 transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5 text-white" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#8A8886]">
              {split.daysPerWeek} days / week · {split.tag}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {split.name}
            </h1>
            <p className="text-sm text-[#8A8886] mt-1 leading-relaxed">{split.description}</p>
          </div>
        </div>
      </div>

      {/* Who it suits & Set/Rep Scheme */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[#8A8886]">
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>Who It Suits</span>
          </div>
          <p className="text-sm text-white leading-relaxed">{split.suits}</p>
        </div>

        <div className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-2">
          <p className="text-xs font-medium text-[#8A8886]">Set &amp; Rep Scheme</p>
          <div className="space-y-1.5">
            {distinctStyles.map((style) => (
              <div key={style} className="text-xs text-white space-y-0.5">
                <p className="font-semibold capitalize">{style.replace('_', ' ')} focus</p>
                <p className="text-[#8A8886]">
                  Compounds: {REP_SCHEMES[style].compound.label}
                </p>
                <p className="text-[#8A8886]">
                  Accessories: {REP_SCHEMES[style].isolation.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Choose Training Weekdays */}
      <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#8A8886]" aria-hidden="true" />
            <h2 className="text-base font-bold text-white">Pick Your Training Days</h2>
          </div>
          <span className="text-xs text-[#8A8886] tabular-nums">
            {selectedWeekdays.length} of {split.daysPerWeek} selected
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2">
          {WEEKDAYS_ORDERED.map((wd) => {
            const active = selectedWeekdays.includes(wd.id);
            return (
              <button
                key={wd.id}
                type="button"
                onClick={() => toggleWeekday(wd.id)}
                aria-pressed={active}
                className={`min-h-[44px] rounded-2xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-[#0B0B0B]'
                    : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                }`}
              >
                {wd.short}
              </button>
            );
          })}
        </div>

        {!weekdayCountValid && (
          <p className="text-xs text-white/80">
            Select {split.daysPerWeek} training days to match this split&apos;s recovery balance.
          </p>
        )}
      </div>

      {/* Full Mon–Sun Weekly Schedule */}
      <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
        <h2 className="text-base font-bold text-white">Weekly Schedule (Mon–Sun)</h2>
        <div className="space-y-2.5">
          {effectiveSchedule.map((day, idx) => {
            const wdMeta = WEEKDAYS_ORDERED.find((w) => w.id === day.weekday);
            const isSelectedSample = idx === selectedSampleDayIdx;
            return (
              <button
                key={day.weekday}
                type="button"
                onClick={() => !day.isRest && setSelectedSampleDayIdx(idx)}
                disabled={day.isRest}
                className={`w-full rounded-2xl p-4 text-left flex items-center justify-between gap-3 transition-colors ${
                  day.isRest
                    ? 'bg-[#0B0B0B]/70 cursor-default'
                    : isSelectedSample
                    ? 'bg-[#0B0B0B] border border-white/30'
                    : 'bg-[#0B0B0B] hover:bg-[#141312]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#8A8886] w-9">
                      {wdMeta?.short}
                    </span>
                    <span className="text-sm font-semibold text-white">
                      {day.isRest ? 'Rest day' : day.session?.name}
                    </span>
                  </div>
                  <p className="text-xs text-[#8A8886] mt-1 pl-11">
                    {day.isRest
                      ? day.recoveryTip || 'Active recovery walk & light mobility.'
                      : day.session?.muscleGroups.map(formatMuscleLabel).join(' · ')}
                  </p>
                </div>

                {!day.isRest && (
                  <span className="text-xs font-medium text-[#8A8886] shrink-0">
                    {isSelectedSample ? 'Viewing' : 'Exercises'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sample Exercises for Selected Day */}
      {activePreviewDay && !activePreviewDay.isRest && activePreviewDay.session && (
        <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
          <div>
            <p className="text-xs font-medium text-[#8A8886]">
              Tailored to your equipment ({profile.equipment.replace('_', ' ')})
            </p>
            <h2 className="text-base font-bold text-white mt-0.5">
              Sample Exercises · {activePreviewDay.session.name}
            </h2>
          </div>

          <div className="space-y-2.5">
            {sampleExercises.map((item, idx) => (
              <div
                key={`${item.exercise.id}_${idx}`}
                className="bg-[#0B0B0B] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">
                    {idx + 1}. {item.exercise.name}
                  </p>
                  <p className="text-xs text-[#8A8886] mt-0.5">
                    {formatMuscleLabel(item.exercise.primaryMuscle)} ·{' '}
                    {formatEquipmentLabel(item.exercise.equipment)} · {item.exercise.movementType}
                  </p>
                </div>
                <span className="text-xs font-medium text-white tabular-nums shrink-0">
                  {item.sets} sets × {item.reps} · {item.restSeconds}s rest
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Activate CTA */}
      <button
        type="button"
        disabled={!weekdayCountValid}
        onClick={() => onActivate(split.id, selectedWeekdays)}
        className="w-full min-h-[50px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-white/90 disabled:opacity-40 transition-colors"
      >
        {isActiveSplit && <Check className="w-4 h-4 text-[#3F8F77]" aria-hidden="true" />}
        <span>{isActiveSplit ? 'Update Schedule & Keep Active' : 'Start this split'}</span>
      </button>
    </div>
  );
}
