import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarOff,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { WEEKDAYS_ORDERED } from '../../data/splits';
import {
  applyDailyAdjustmentToSession,
  buildSessionExercises,
  getCompletedSessionsThisWeek,
  resolveActiveWeekDays,
  type WeeklyOverridesMap,
} from '../../services/splitService';
import type {
  CustomSplit,
  DailyWorkoutAdjustment,
  Session,
  Split,
  UserProfile,
  WeekdayId,
  WorkoutLog,
} from '../../types/brace';
import {
  cloneSplitForEditing,
  getSplitShortLine,
  getSplitWhyItWorks,
  isCustomizedBuiltinSplit,
} from '../../utils/splitMetadata';
import { formatMuscleLabel } from './ExerciseSwapModal';
import { SplitVisualMedia } from './SplitCard';

interface SplitDetailScreenProps {
  split: Split | CustomSplit;
  profile: UserProfile;
  isActiveSplit: boolean;
  isRecommended: boolean;
  todayKey: string;
  chosenWeekdays?: WeekdayId[];
  weeklyOverrides: WeeklyOverridesMap;
  workoutLogs: WorkoutLog[];
  splitStartDateKey: string | null;
  exerciseSwaps: Record<string, string>;
  todayAdjustment?: DailyWorkoutAdjustment | null;
  onBack: () => void;
  onActivateSplit: (splitId: string) => void;
  onStartSession: (splitId: string, weekday: WeekdayId, session: Session) => void;
  onSkipDay: (weekday: WeekdayId) => void;
  onSwapDay: (fromWeekday: WeekdayId, toWeekday: WeekdayId, session: Session) => void;
  onOpenEditor: (editableCopy: CustomSplit) => void;
  onOpenAtlasEdit: () => void;
}

export function SplitDetailScreen({
  split,
  profile,
  isActiveSplit,
  isRecommended,
  todayKey,
  chosenWeekdays,
  weeklyOverrides,
  workoutLogs,
  splitStartDateKey,
  exerciseSwaps,
  todayAdjustment,
  onBack,
  onActivateSplit,
  onStartSession,
  onSkipDay,
  onSwapDay,
  onOpenEditor,
  onOpenAtlasEdit,
}: SplitDetailScreenProps) {
  const [showSkipSwapModal, setShowSkipSwapModal] = useState(false);

  const resolvedWeek = useMemo(
    () =>
      resolveActiveWeekDays({
        split,
        todayKey,
        chosenWeekdays,
        weeklyOverrides,
        workoutLogs,
        splitStartDateKey,
      }),
    [split, todayKey, chosenWeekdays, weeklyOverrides, workoutLogs, splitStartDateKey]
  );

  const todayDay = resolvedWeek.find((d) => d.isToday);
  const trainingDays = useMemo(
    () => resolvedWeek.filter((d) => !d.isRest && d.session),
    [resolvedWeek]
  );

  const defaultExpandedWeekday = useMemo<WeekdayId | null>(() => {
    if (isActiveSplit && todayDay && !todayDay.isRest && todayDay.session) {
      return todayDay.weekday;
    }
    return trainingDays[0]?.weekday ?? null;
  }, [isActiveSplit, todayDay, trainingDays]);

  const [expandedWeekdays, setExpandedWeekdays] = useState<Record<string, boolean>>(() =>
    defaultExpandedWeekday ? { [defaultExpandedWeekday]: true } : {}
  );

  const toggleExpand = (wd: WeekdayId) => {
    setExpandedWeekdays((prev) => ({ ...prev, [wd]: !prev[wd] }));
  };

  const completedThisWeek = getCompletedSessionsThisWeek(workoutLogs, todayKey);
  const weeklyTarget = split.daysPerWeek;
  const isCustomized = isCustomizedBuiltinSplit(split) || Boolean(split.isCustom);

  const laterRestDays = useMemo(
    () => resolvedWeek.filter((d) => d.dateKey > todayKey && d.isRest && !d.isCompleted),
    [resolvedWeek, todayKey]
  );

  const movableDay = useMemo(() => {
    if (todayDay && !todayDay.isRest && todayDay.session && !todayDay.isCompleted) {
      return todayDay;
    }
    return (
      resolvedWeek.find((d) => !d.isRest && d.session && !d.isCompleted && d.dateKey <= todayKey) ??
      resolvedWeek.find((d) => !d.isRest && d.session && !d.isCompleted) ??
      null
    );
  }, [todayDay, resolvedWeek, todayKey]);

  const handleOpenEditor = () => {
    const editable = cloneSplitForEditing({
      split,
      profile,
      exerciseSwaps,
      source: 'manual',
      asNewCopy: false,
    });
    onOpenEditor(editable);
  };

  return (
    <div className="space-y-6 pb-24" data-testid="split-detail-screen">
      {/* Hero Header Card (~40vh) */}
      <section className="relative rounded-[24px] overflow-hidden bg-[#1C1B1A] border border-white/5">
        <SplitVisualMedia split={split} priority heightClassName="h-[34vh] sm:h-[40vh] min-h-[250px] max-h-[380px]" />

        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Splits"
          className="absolute top-4 left-4 z-10 min-h-[44px] min-w-[44px] rounded-2xl bg-[#0B0B0B]/80 border border-white/15 flex items-center justify-center text-white hover:bg-[#0B0B0B] transition-colors"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
          {isCustomized && (
            <span className="px-3 py-1 rounded-xl bg-[#0B0B0B]/85 border border-white/10 text-white text-xs font-semibold">
              Customized
            </span>
          )}
          {isActiveSplit && (
            <span className="px-3 py-1 rounded-xl bg-[#3F8F77] text-white text-xs font-semibold">
              Active
            </span>
          )}
        </div>

        <div className="p-6 pt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#8A8886]">
            <span>
              {split.daysPerWeek} days / week · {split.tag}
            </span>
            {isRecommended && (
              <span className="px-2 py-0.5 rounded-lg bg-[#0B0B0B] text-white font-medium">
                Recommended for you
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {split.name}
          </h1>
          <p className="text-sm text-[#C7C5C2] leading-relaxed">{getSplitShortLine(split)}</p>

          {/* Status & Primary Action Row */}
          <div className="pt-2 flex flex-wrap items-center gap-2.5">
            {!isActiveSplit ? (
              <button
                type="button"
                data-testid="make-this-my-split-button"
                onClick={() => onActivateSplit(split.id)}
                className="min-h-[46px] px-5 rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold hover:bg-white/90 transition-colors"
              >
                Make this my split
              </button>
            ) : (
              <>
                <span className="min-h-[42px] px-3.5 rounded-2xl bg-[#3F8F77]/15 text-[#3F8F77] text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums">
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Active · {completedThisWeek}/{weeklyTarget} this week
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => setShowSkipSwapModal(true)}
                  className="min-h-[42px] px-3.5 rounded-2xl bg-[#0B0B0B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10 transition-colors"
                >
                  <CalendarOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Skip or swap day</span>
                </button>

                {todayDay && !todayDay.isRest && todayDay.session && (
                  <button
                    type="button"
                    data-testid="split-detail-start-workout"
                    onClick={() => {
                      const targetSession = todayAdjustment
                        ? applyDailyAdjustmentToSession(
                            todayDay.session!,
                            todayAdjustment,
                            profile,
                            exerciseSwaps
                          )
                        : todayDay.session!;
                      onStartSession(split.id, todayDay.weekday, targetSession);
                    }}
                    className="min-h-[46px] px-5 rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold inline-flex items-center gap-2 hover:bg-white/90 transition-colors ml-auto"
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>
                      {todayDay.isCompleted ? 'Run Session Again' : 'Start workout'}
                    </span>
                  </button>
                )}
              </>
            )}
          </div>

          {isActiveSplit &&
            todayDay &&
            !todayDay.isRest &&
            todayDay.session &&
            todayAdjustment &&
            todayAdjustment.mode !== 'normal' && (
              <p
                className="text-xs text-[#E5A93C] font-medium pt-1"
                data-testid="split-detail-today-adjustment"
              >
                Atlas adjusted for today: {todayAdjustment.headline}
              </p>
            )}
        </div>
      </section>

      {/* Mon–Sun Weekly Schedule Strip */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Weekly schedule</h2>
          <span className="text-xs text-[#8A8886] tabular-nums">
            {trainingDays.length} training · {7 - trainingDays.length} rest
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2" role="list" aria-label="Weekly schedule">
          {resolvedWeek.map((day) => {
            const wdMeta = WEEKDAYS_ORDERED.find((w) => w.id === day.weekday);
            const isHighlighted = isActiveSplit && day.isToday;
            return (
              <button
                key={day.weekday}
                type="button"
                disabled={day.isRest}
                onClick={() => {
                  if (!day.isRest) {
                    setExpandedWeekdays((prev) => ({ ...prev, [day.weekday]: true }));
                  }
                }}
                aria-current={isHighlighted ? 'date' : undefined}
                className={`min-h-[68px] p-1.5 sm:p-2 rounded-2xl flex flex-col items-center justify-between text-center transition-colors ${
                  isHighlighted
                    ? 'bg-white text-[#0B0B0B]'
                    : day.isRest
                    ? 'bg-[#0B0B0B]/60 text-[#8A8886] cursor-default'
                    : 'bg-[#0B0B0B] text-white hover:bg-white/10'
                }`}
              >
                <span className="text-[11px] font-semibold">{wdMeta?.short}</span>
                {isActiveSplit && day.isCompleted ? (
                  <span className="w-5 h-5 rounded-full bg-[#3F8F77] text-white flex items-center justify-center">
                    <Check className="w-3 h-3" aria-hidden="true" />
                  </span>
                ) : (
                  <span className="text-[10px] font-medium leading-tight line-clamp-2">
                    {day.isRest ? 'Rest' : day.session?.name}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Expandable Session Cards */}
      <section className="space-y-3" aria-label="Split workout sessions">
        <h2 className="text-base font-bold text-white px-1">Workouts in this split</h2>
        {trainingDays.map((day) => {
          const sess = day.session!;
          const wdMeta = WEEKDAYS_ORDERED.find((w) => w.id === day.weekday);
          const isOpen = Boolean(expandedWeekdays[day.weekday]);
          const resolvedExercises = buildSessionExercises({
            session: sess,
            profile,
            exerciseSwaps,
          });

          return (
            <div
              key={`${day.weekday}_${sess.id}`}
              className="bg-[#1C1B1A] rounded-[24px] overflow-hidden border border-white/5"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleExpand(day.weekday)}
                className="w-full p-5 text-left flex items-center justify-between gap-3 hover:bg-white/5 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#8A8886]">{wdMeta?.label}</span>
                    {isActiveSplit && day.isToday && (
                      <span className="text-[11px] font-semibold text-[#3F8F77]">Today</span>
                    )}
                    {sess.editedByAtlas && (
                      <span className="px-2 py-0.5 rounded-lg bg-[#0B0B0B] text-white text-[11px] font-medium">
                        Atlas
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-white mt-0.5">{sess.name}</h3>
                  <p className="text-xs text-[#8A8886] mt-0.5">
                    {sess.muscleGroups.map(formatMuscleLabel).join(' · ')} ·{' '}
                    {resolvedExercises.length} exercises
                  </p>
                </div>

                {isOpen ? (
                  <ChevronUp className="w-5 h-5 text-[#8A8886] shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-[#8A8886] shrink-0" aria-hidden="true" />
                )}
              </button>

              {isOpen && (
                <div className="px-5 pb-5 space-y-2.5 border-t border-white/5 pt-4">
                  {resolvedExercises.map((item, idx) => (
                    <div
                      key={`${item.exercise.id}_${idx}`}
                      className="bg-[#0B0B0B] rounded-2xl p-4 space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <p className="text-sm font-semibold text-white">
                            {idx + 1}. {item.exercise.name}
                          </p>
                          {item.editedByAtlas && (
                            <span className="px-2 py-0.5 rounded-md bg-[#1C1B1A] text-white/90 text-[10px] font-medium">
                              Atlas
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-white tabular-nums shrink-0">
                          {item.sets}×{item.reps} · {item.restSeconds}s rest
                        </span>
                      </div>
                      <p className="text-xs text-[#8A8886] leading-snug line-clamp-1">
                        {item.exercise.formCue}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Why This Split Works */}
      <section className="bg-[#1C1B1A] rounded-[24px] p-5 space-y-2">
        <h2 className="text-base font-bold text-white">Why this split works</h2>
        <p className="text-sm text-[#8A8886] leading-relaxed">{getSplitWhyItWorks(split)}</p>
      </section>

      {/* Sticky Bottom Action Bar above Tab Bar */}
      <div className="sticky bottom-20 lg:bottom-4 z-30">
        <div className="bg-[#0B0B0B]/95 backdrop-blur-md border border-white/10 rounded-[24px] p-2.5 grid grid-cols-2 gap-2.5 shadow-xl">
          <button
            type="button"
            data-testid="split-detail-edit-workout"
            onClick={handleOpenEditor}
            className="min-h-[46px] px-4 rounded-2xl bg-[#1C1B1A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/10 transition-colors"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
            <span>Edit workout</span>
          </button>
          <button
            type="button"
            data-testid="split-detail-edit-with-atlas"
            onClick={onOpenAtlasEdit}
            className="min-h-[46px] px-4 rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/90 transition-colors"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Edit with Atlas</span>
          </button>
        </div>
      </div>

      {/* Skip or Swap Day Modal */}
      {showSkipSwapModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="skip-swap-day-title"
        >
          <div className="bg-[#1C1B1A] rounded-[24px] w-full max-w-md p-6 space-y-5 border border-white/10">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="skip-swap-day-title" className="text-lg font-bold text-white">
                  Skip or Swap Day
                </h2>
                <p className="text-xs text-[#8A8886] mt-1">
                  Adjust this week&apos;s schedule without affecting your habit streak.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSkipSwapModal(false)}
                aria-label="Close skip or swap modal"
                className="min-h-[40px] min-w-[40px] rounded-2xl bg-[#0B0B0B] text-[#8A8886] hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {!movableDay || !movableDay.session ? (
              <p className="text-sm text-[#8A8886]">
                All scheduled sessions for this week are already completed or marked as rest.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="bg-[#0B0B0B] rounded-2xl p-4">
                  <p className="text-xs text-[#8A8886]">
                    Selected session ·{' '}
                    {WEEKDAYS_ORDERED.find((w) => w.id === movableDay.weekday)?.label}
                  </p>
                  <p className="text-sm font-semibold text-white mt-0.5">
                    {movableDay.session.name}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSkipDay(movableDay.weekday);
                    setShowSkipSwapModal(false);
                  }}
                  className="w-full min-h-[46px] rounded-2xl bg-[#0B0B0B] text-white text-sm font-semibold hover:bg-white/10 transition-colors"
                >
                  Skip this session (take a Rest day)
                </button>

                {laterRestDays.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#8A8886]">
                      Or move {movableDay.session.name} to a later rest day this week:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {laterRestDays.map((rd) => {
                        const meta = WEEKDAYS_ORDERED.find((w) => w.id === rd.weekday);
                        return (
                          <button
                            key={rd.weekday}
                            type="button"
                            onClick={() => {
                              onSwapDay(movableDay.weekday, rd.weekday, movableDay.session!);
                              setShowSkipSwapModal(false);
                            }}
                            className="min-h-[42px] rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold hover:bg-white/90 transition-colors"
                          >
                            Move to {meta?.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
