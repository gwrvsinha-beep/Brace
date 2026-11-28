import { ArrowLeftRight, X } from 'lucide-react';
import type { Exercise, UnitSystem, UserProfile } from '../../types/brace';
import { getSwapAlternatives } from '../../services/splitService';

interface ExerciseSwapModalProps {
  currentExercise: Exercise;
  excludeIds: string[];
  profile: UserProfile;
  onSelect: (newExercise: Exercise) => void;
  onClose: () => void;
}

export function formatMuscleLabel(muscle: string): string {
  return muscle.charAt(0).toUpperCase() + muscle.slice(1);
}

export function formatEquipmentLabel(eq: string): string {
  return eq.charAt(0).toUpperCase() + eq.slice(1);
}

export function formatUnitLabel(units: UnitSystem): string {
  return units === 'metric' ? 'kg' : 'lbs';
}

export function ExerciseSwapModal({
  currentExercise,
  excludeIds,
  profile,
  onSelect,
  onClose,
}: ExerciseSwapModalProps) {
  const alternatives = getSwapAlternatives({
    exercise: currentExercise,
    profile,
    excludeIds,
    limit: 3,
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="swap-exercise-title"
    >
      <div className="bg-[#1C1B1A] rounded-[24px] w-full max-w-lg p-6 space-y-5 border border-white/10 max-h-[85vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#8A8886]">
              Swap · {formatMuscleLabel(currentExercise.primaryMuscle)}
            </p>
            <h2 id="swap-exercise-title" className="text-lg font-bold text-white mt-0.5">
              Replace {currentExercise.name}
            </h2>
            <p className="text-xs text-[#8A8886] mt-1">
              Matching same primary muscle group &amp; your available equipment.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exercise swap"
            className="min-h-[40px] min-w-[40px] rounded-2xl bg-[#0B0B0B] text-[#8A8886] hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {alternatives.length === 0 ? (
          <div className="bg-[#0B0B0B] rounded-2xl p-5 text-center space-y-2">
            <p className="text-sm font-medium text-white">No other matches found</p>
            <p className="text-xs text-[#8A8886]">
              Your current equipment &amp; injury settings already match the best available option.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {alternatives.map((alt) => (
              <div
                key={alt.id}
                className="bg-[#0B0B0B] rounded-2xl p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-white">{alt.name}</p>
                  <p className="text-xs text-[#8A8886]">
                    {formatMuscleLabel(alt.primaryMuscle)} · {formatEquipmentLabel(alt.equipment)} ·{' '}
                    {alt.movementType}
                  </p>
                  <p className="text-xs text-[#8A8886] leading-relaxed">{alt.formCue}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelect(alt)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/90 transition-colors shrink-0"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Select</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
