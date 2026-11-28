import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarOff,
  Check,
  Copy,
  Edit3,
  MessageSquare,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { WEEKDAYS_ORDERED } from '../../data/splits';
import {
  buildSessionExercises,
  getCompletedSessionsThisWeek,
  resolveActiveWeekDays,
  type WeeklyOverridesMap,
} from '../../services/splitService';
import type {
  CustomSplit,
  Exercise,
  Session,
  Split,
  UserProfile,
  WeekdayId,
  WorkoutLog,
} from '../../types/brace';
import { EmptyStateCard } from '../ScreenStateBanner';
import {
  ExerciseSwapModal,
  formatEquipmentLabel,
  formatMuscleLabel,
} from './ExerciseSwapModal';

interface MySplitViewProps {
  activeSplit: Split | undefined;
  customSplits: CustomSplit[];
  profile: UserProfile;
  todayKey: string;
  chosenWeekdays?: WeekdayId[];
  weeklyOverrides: WeeklyOverridesMap;
  workoutLogs: WorkoutLog[];
  splitStartDateKey: string | null;
  exerciseSwaps: Record<string, string>;
  onStartSession: (splitId: string, weekday: WeekdayId, session: Session) => void;
  onChangeSplit: () => void;
  onCreateSplit: () => void;
  onEditCustomSplit: (split: CustomSplit) => void;
  onDuplicateSplit: (splitId: string) => void;
  onDeleteCustomSplit: (splitId: string) => void;
  onActivateSplit: (splitId: string) => void;
  onSkipDay: (weekday: WeekdayId) => void;
  onSwapDay: (fromWeekday: WeekdayId, toWeekday: WeekdayId, session: Session) => void;
  onSwapExercise: (sessionId: string, exerciseIndex: number, newExerciseId: string) => void;
  onAskAtlasForSplit: () => void;
}

export function MySplitView({
  activeSplit,
  customSplits,
  profile,
  todayKey,
  chosenWeekdays,
  weeklyOverrides,
  workoutLogs,
  splitStartDateKey,
  exerciseSwaps,
  onStartSession,
  onChangeSplit,
  onCreateSplit,
  onEditCustomSplit,
  onDuplicateSplit,
  onDeleteCustomSplit,
  onActivateSplit,
  onSkipDay,
  onSwapDay,
  onSwapExercise,
  onAskAtlasForSplit,
}: MySplitViewProps) {
  const [selectedWeekday, setSelectedWeekday] = useState<WeekdayId | null>(null);
  const [showSkipSwapModal, setShowSkipSwapModal] = useState(false);
  const [swapExerciseTarget, setSwapExerciseTarget] = useState<{
    sessionId: string;
    idx: number;
    exercise: Exercise;
    excludeIds: string[];
  } | null>(null);

  const resolvedWeek = useMemo(() => {
    if (!activeSplit) return [];
    return resolveActiveWeekDays({
      split: activeSplit,
      todayKey,
      chosenWeekdays,
      weeklyOverrides,
      workoutLogs,
      splitStartDateKey,
    });
  }, [activeSplit, todayKey, chosenWeekdays, weeklyOverrides, workoutLogs, splitStartDateKey]);

  const todayDay = resolvedWeek.find((d) => d.isToday) ?? resolvedWeek[0];
  const focusedDay =
    (selectedWeekday ? resolvedWeek.find((d) => d.weekday === selectedWeekday) : null) ??
    todayDay;

  const completedThisWeek = getCompletedSessionsThisWeek(workoutLogs, todayKey);
  const weeklyTarget = activeSplit?.daysPerWeek ?? profile.weeklyWorkoutTarget;
  const progressRatio = weeklyTarget > 0 ? Math.min(1, completedThisWeek / weeklyTarget) : 0;

  const focusedExercises = useMemo(() => {
    if (!focusedDay?.session) return [];
    return buildSessionExercises({
      session: focusedDay.session,
      profile,
      exerciseSwaps,
    });
  }, [focusedDay, profile, exerciseSwaps]);

  const laterRestDays = useMemo(
    () => resolvedWeek.filter((d) => d.dateKey > todayKey && d.isRest && !d.isCompleted),
    [resolvedWeek, todayKey]
  );

  // Missed or today training session eligible for skip/move
  const movableDay = useMemo(() => {
    if (focusedDay && !focusedDay.isRest && focusedDay.session && !focusedDay.isCompleted) {
      return focusedDay;
    }
    return (
      resolvedWeek.find((d) => !d.isRest && d.session && !d.isCompleted && d.dateKey <= todayKey) ??
      resolvedWeek.find((d) => !d.isRest && d.session && !d.isCompleted) ??
      null
    );
  }, [focusedDay, resolvedWeek, todayKey]);

  return (
    <div className="space-y-6">
      {!activeSplit ? (
        <EmptyStateCard
          title="No active training split yet"
          description="Choose a proven 3–6 day split or build your own weekly schedule."
          actionLabel="Browse Splits"
          onAction={onChangeSplit}
        />
      ) : (
        <>
          {/* Active Split Summary + Green Progress Line */}
          <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#8A8886]">
                  Active Split · {activeSplit.daysPerWeek} days / week · {activeSplit.tag}
                </p>
                <h2 className="text-2xl font-bold text-white mt-0.5">{activeSplit.name}</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSkipSwapModal(true)}
                  className="min-h-[42px] px-3.5 rounded-2xl bg-[#0B0B0B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10 transition-colors"
                >
                  <CalendarOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Skip or swap day</span>
                </button>
                <button
                  type="button"
                  onClick={onChangeSplit}
                  className="min-h-[42px] px-3.5 rounded-2xl bg-[#0B0B0B] text-white text-xs font-medium hover:bg-white/10 transition-colors"
                >
                  Change split
                </button>
              </div>
            </div>

            {/* Small progress line in green */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#3F8F77] font-medium">
                  {completedThisWeek} of {weeklyTarget} sessions this week
                </span>
                <span className="text-[#8A8886]">
                  {Math.round(progressRatio * 100)}% weekly target
                </span>
              </div>
              <div className="w-full h-2 bg-[#0B0B0B] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#3F8F77] rounded-full transition-all duration-300"
                  style={{ width: `${Math.round(progressRatio * 100)}%` }}
                />
              </div>
            </div>

            {/* Weekly Calendar Mon–Sun */}
            <div className="grid grid-cols-7 gap-2 pt-1" role="list" aria-label="Weekly split calendar">
              {resolvedWeek.map((day) => {
                const wdMeta = WEEKDAYS_ORDERED.find((w) => w.id === day.weekday);
                const isSelected = focusedDay?.weekday === day.weekday;
                return (
                  <button
                    key={day.weekday}
                    type="button"
                    onClick={() => setSelectedWeekday(day.weekday)}
                    aria-current={day.isToday ? 'date' : undefined}
                    className={`min-h-[68px] p-2 rounded-2xl flex flex-col items-center justify-between text-center transition-colors ${
                      day.isToday
                        ? 'bg-white text-[#0B0B0B]'
                        : isSelected
                        ? 'bg-[#0B0B0B] text-white border border-white/30'
                        : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                    }`}
                  >
                    <span className="text-[11px] font-semibold">{wdMeta?.short}</span>
                    {day.isCompleted ? (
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
          </div>

          {/* Highlighted Today / Selected Day Card */}
          {focusedDay && (
            <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-5">
              {focusedDay.isRest || !focusedDay.session ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#8A8886]">
                      {WEEKDAYS_ORDERED.find((w) => w.id === focusedDay.weekday)?.label}
                      {focusedDay.isToday ? ' · Today' : ''}
                    </span>
                    {focusedDay.isSkipped && (
                      <span className="text-xs text-[#8A8886]">Skipped this week</span>
                    )}
                  </div>
                  <h3 className="text-xl font-bold text-white">Rest day</h3>
                  <p className="text-sm text-[#8A8886] leading-relaxed">
                    {focusedDay.recoveryTip ||
                      'Keep protein steady, hydrate well, and take an easy 15-minute walk.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-[#8A8886]">
                        {WEEKDAYS_ORDERED.find((w) => w.id === focusedDay.weekday)?.label}
                        {focusedDay.isToday ? ' · Today’s Session' : ''}
                        {focusedDay.isSwappedIn ? ' · Moved Here' : ''}
                      </p>
                      <h3 className="text-2xl font-bold text-white mt-0.5">
                        {focusedDay.session.name}
                      </h3>
                      <p className="text-xs text-[#8A8886] mt-1">
                        {focusedDay.session.muscleGroups.map(formatMuscleLabel).join(' · ')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onStartSession(activeSplit.id, focusedDay.weekday, focusedDay.session!)
                      }
                      className="min-h-[46px] px-5 rounded-2xl bg-white text-[#0B0B0B] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/90 transition-colors shrink-0"
                    >
                      <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                      <span>
                        {focusedDay.isCompleted ? 'Run Session Again' : 'Start workout'}
                      </span>
                    </button>
                  </div>

                  {/* Exercise list preview with Swap Exercise */}
                  <div className="space-y-2.5">
                    {focusedExercises.map((item, idx) => (
                      <div
                        key={`${item.exercise.id}_${idx}`}
                        className="bg-[#0B0B0B] rounded-2xl p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white">
                            {idx + 1}. {item.exercise.name}
                          </p>
                          <p className="text-xs text-[#8A8886] mt-0.5 tabular-nums">
                            {formatMuscleLabel(item.exercise.primaryMuscle)} ·{' '}
                            {formatEquipmentLabel(item.exercise.equipment)} · {item.sets}×{item.reps}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setSwapExerciseTarget({
                              sessionId: focusedDay.session!.id,
                              idx,
                              exercise: item.exercise,
                              excludeIds: focusedExercises.map((f) => f.exercise.id),
                            })
                          }
                          aria-label={`Swap ${item.exercise.name}`}
                          className="min-h-[38px] px-3 rounded-xl bg-[#1C1B1A] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10 shrink-0"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Swap</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}

      {/* Custom Splits ("My Splits") + Create Button */}
      <div className="bg-[#1C1B1A] rounded-[24px] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">My Splits</h2>
            <p className="text-xs text-[#8A8886] mt-0.5">
              Build your own schedule or edit saved custom templates.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateSplit}
            className="min-h-[44px] px-4 rounded-2xl bg-white text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/90 transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Create your own split</span>
          </button>
        </div>

        {customSplits.length === 0 ? (
          <p className="text-xs text-[#8A8886]">
            No custom splits saved yet. Tap &ldquo;Create your own split&rdquo; to design one in 5 steps.
          </p>
        ) : (
          <div className="space-y-2.5">
            {customSplits.map((cs) => {
              const isActive = activeSplit?.id === cs.id;
              return (
                <div
                  key={cs.id}
                  className="bg-[#0B0B0B] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-white truncate">{cs.name}</p>
                      {isActive && (
                        <span className="text-[11px] font-medium text-[#3F8F77]">Active</span>
                      )}
                    </div>
                    <p className="text-xs text-[#8A8886] mt-0.5">
                      {cs.daysPerWeek} days / week · Custom split
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onActivateSplit(cs.id)}
                        className="min-h-[36px] px-3 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold hover:bg-white/90"
                      >
                        Activate
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditCustomSplit(cs)}
                      aria-label={`Edit ${cs.name}`}
                      className="min-h-[36px] px-3 rounded-xl bg-[#1C1B1A] text-white text-xs inline-flex items-center gap-1 hover:bg-white/10"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateSplit(cs.id)}
                      aria-label={`Duplicate ${cs.name}`}
                      className="min-h-[36px] px-3 rounded-xl bg-[#1C1B1A] text-white text-xs inline-flex items-center gap-1 hover:bg-white/10"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomSplit(cs.id)}
                      aria-label={`Delete ${cs.name}`}
                      className="min-h-[36px] min-w-[36px] rounded-xl bg-[#1C1B1A] text-[#8A8886] hover:text-red-400 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Not sure? Ask Atlas */}
      <div className="bg-[#1C1B1A] rounded-[24px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-white">Not sure? Ask Atlas</p>
          <p className="text-xs text-[#8A8886] mt-0.5">
            Get a split adjustment or exercise swap tailored to your recovery and schedule.
          </p>
        </div>
        <button
          type="button"
          onClick={onAskAtlasForSplit}
          className="min-h-[44px] px-4 rounded-2xl bg-[#0B0B0B] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/10 transition-colors shrink-0"
        >
          <MessageSquare className="w-4 h-4" aria-hidden="true" />
          <span>Ask Atlas</span>
        </button>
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

      {/* Exercise Swap Modal */}
      {swapExerciseTarget && (
        <ExerciseSwapModal
          currentExercise={swapExerciseTarget.exercise}
          excludeIds={swapExerciseTarget.excludeIds}
          profile={profile}
          onSelect={(newEx) => {
            onSwapExercise(swapExerciseTarget.sessionId, swapExerciseTarget.idx, newEx.id);
            setSwapExerciseTarget(null);
          }}
          onClose={() => setSwapExerciseTarget(null)}
        />
      )}
    </div>
  );
}
