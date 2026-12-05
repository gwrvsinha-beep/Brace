import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { HABIT_XP } from '../config/xp.config';
import { habitService } from '../services/habitService';
import { useBraceStore } from '../store/useBraceStore';
import type {
  AgeRange,
  AtlasPersonality,
  EquipmentAccess,
  ExperienceLevel,
  FitnessGoal,
  UnitSystem,
} from '../types/brace';
import {
  cmToFeetInches,
  kgToLbs,
  validateImperialHeightInput,
  validateMetricHeightInput,
  validateWeightInput,
} from '../utils/bodyStats';

type OnboardingStepId =
  | 'welcome'
  | 'name_goal'
  | 'experience_days'
  | 'units_height'
  | 'weight'
  | 'equipment_limits'
  | 'age_health'
  | 'atlas_tone'
  | 'plan_reveal';

const GOALS: Array<{ id: FitnessGoal; label: string; detail: string }> = [
  { id: 'build_muscle', label: 'Build Muscle', detail: 'Progressive strength and lean mass' },
  { id: 'lose_fat', label: 'Lose Fat', detail: 'Consistent energy deficit and movement' },
  { id: 'improve_endurance', label: 'Improve Endurance', detail: 'Aerobic base and work capacity' },
  { id: 'mobility_recovery', label: 'Mobility & Recovery', detail: 'Joint health, posture, and relief' },
  { id: 'general_consistency', label: 'Daily Consistency', detail: 'Balanced habits without burnout' },
];

const EXPERIENCES: Array<{ id: ExperienceLevel; label: string; detail: string }> = [
  { id: 'beginner', label: 'Beginner', detail: '0–6 months of structured training' },
  { id: 'intermediate', label: 'Intermediate', detail: '6 months–2 years consistent training' },
  { id: 'advanced', label: 'Advanced', detail: '2+ years tracking sets and load' },
];

const EQUIPMENTS: Array<{ id: EquipmentAccess; label: string; detail: string }> = [
  { id: 'bodyweight', label: 'Bodyweight Only', detail: 'Zero gear, train anywhere' },
  { id: 'dumbbells', label: 'Dumbbells', detail: 'Adjustable or pair of dumbbells' },
  { id: 'home_gym', label: 'Home Gym', detail: 'Rack, barbell, bench, or kettlebells' },
  { id: 'full_gym', label: 'Full Commercial Gym', detail: 'Barbells, cables, and machines' },
];

const AGE_RANGES: Array<{ id: AgeRange; label: string }> = [
  { id: 'under_18', label: 'Under 18' },
  { id: '18_29', label: '18 – 29' },
  { id: '30_44', label: '30 – 44' },
  { id: '45_59', label: '45 – 59' },
  { id: '60_plus', label: '60+' },
];

const ATLAS_TONES: Array<{ id: AtlasPersonality; label: string; detail: string }> = [
  {
    id: 'Balanced',
    label: 'Balanced',
    detail: 'Calm, direct, practical guidance without hype',
  },
  {
    id: 'Tough',
    label: 'Tough',
    detail: 'Crisp accountability, high standards, no shortcuts',
  },
  {
    id: 'Gentle',
    label: 'Gentle',
    detail: 'Warm, patient, low-friction steps that build momentum',
  },
];

interface OnboardingScreenProps {
  mode?: 'new' | 'edit';
  onCancel?: () => void;
}

export function OnboardingScreen({ mode = 'new', onCancel }: OnboardingScreenProps) {
  const isEditMode = mode === 'edit';
  const storedProfile = useBraceStore((s) => s.profile);
  const completeOnboarding = useBraceStore((s) => s.completeOnboarding);
  const saveEditedOnboardingAnswers = useBraceStore((s) => s.saveEditedOnboardingAnswers);
  const setStoreUnits = useBraceStore((s) => s.setUnits);
  const loadSampleProfile = useBraceStore((s) => s.loadSampleProfile);

  const initialUnits: UnitSystem = isEditMode ? storedProfile.units : 'metric';
  const initialImperial = cmToFeetInches(storedProfile.bodyStats.heightCm);

  const [stepId, setStepId] = useState<OnboardingStepId>(
    isEditMode ? 'name_goal' : 'welcome'
  );
  const [name, setName] = useState<string>(isEditMode ? storedProfile.name : '');
  const [goal, setGoal] = useState<FitnessGoal>(
    isEditMode ? storedProfile.goal : 'build_muscle'
  );
  const [experience, setExperience] = useState<ExperienceLevel>(
    isEditMode ? storedProfile.experience : 'beginner'
  );
  const [daysPerWeek, setDaysPerWeek] = useState<number>(
    isEditMode ? storedProfile.daysPerWeek : 3
  );
  const [units, setUnitsState] = useState<UnitSystem>(initialUnits);
  const [heightCmInput, setHeightCmInput] = useState<string>(
    isEditMode && initialUnits === 'metric'
      ? String(Math.round(storedProfile.bodyStats.heightCm))
      : ''
  );
  const [heightFeetInput, setHeightFeetInput] = useState<string>(
    isEditMode && initialUnits === 'imperial' ? String(initialImperial.feet) : ''
  );
  const [heightInchesInput, setHeightInchesInput] = useState<string>(
    isEditMode && initialUnits === 'imperial' ? String(initialImperial.inches) : ''
  );
  const [weightInput, setWeightInput] = useState<string>(() => {
    if (!isEditMode) return '';
    return initialUnits === 'metric'
      ? String(storedProfile.bodyStats.weightKg)
      : String(kgToLbs(storedProfile.bodyStats.weightKg));
  });
  const [equipment, setEquipment] = useState<EquipmentAccess>(
    isEditMode ? storedProfile.equipment : 'dumbbells'
  );
  const [injuriesOrLimits, setInjuriesOrLimits] = useState<string>(
    isEditMode ? storedProfile.injuriesOrLimits : ''
  );
  const [ageRange, setAgeRange] = useState<AgeRange>(
    isEditMode ? storedProfile.ageRange : '18_29'
  );
  const [healthCaution, setHealthCaution] = useState<boolean>(
    isEditMode ? Boolean(storedProfile.healthCaution) : false
  );
  const [atlasPersonality, setAtlasPersonality] = useState<AtlasPersonality>(
    isEditMode ? storedProfile.atlasPersonality : 'Balanced'
  );
  const [nameError, setNameError] = useState<string>('');

  const flowSteps = useMemo<OnboardingStepId[]>(
    () => [
      'name_goal',
      'experience_days',
      'units_height',
      'weight',
      'equipment_limits',
      'age_health',
      'atlas_tone',
      'plan_reveal',
    ],
    []
  );

  const currentStepIdx = flowSteps.indexOf(stepId);
  const stepNumber = currentStepIdx >= 0 ? currentStepIdx + 1 : 0;
  const totalSteps = flowSteps.length;

  const heightValidation = useMemo(() => {
    return units === 'metric'
      ? validateMetricHeightInput(heightCmInput)
      : validateImperialHeightInput(heightFeetInput, heightInchesInput);
  }, [units, heightCmInput, heightFeetInput, heightInchesInput]);

  const weightValidation = useMemo(
    () => validateWeightInput(weightInput, units),
    [weightInput, units]
  );

  const handleToggleUnits = (nextUnits: UnitSystem) => {
    if (nextUnits === units) return;

    if (heightValidation.valid && heightValidation.heightCm !== undefined) {
      if (nextUnits === 'imperial') {
        const { feet, inches } = cmToFeetInches(heightValidation.heightCm);
        setHeightFeetInput(String(feet));
        setHeightInchesInput(String(inches));
      } else {
        setHeightCmInput(String(heightValidation.heightCm));
      }
    }

    if (weightValidation.valid && weightValidation.weightKg !== undefined) {
      if (nextUnits === 'imperial') {
        setWeightInput(String(kgToLbs(weightValidation.weightKg)));
      } else {
        setWeightInput(String(weightValidation.weightKg));
      }
    }

    setUnitsState(nextUnits);
    setStoreUnits(nextUnits);
  };

  const previewHabits = useMemo(
    () =>
      habitService.generateInitialHabits({
        goal,
        experience,
        injuriesOrLimits,
        daysPerWeek,
      }),
    [goal, experience, injuriesOrLimits, daysPerWeek]
  );

  const handleBack = () => {
    if (isEditMode && stepId === 'name_goal') {
      onCancel?.();
      return;
    }
    if (stepId === 'name_goal') {
      setStepId('welcome');
      return;
    }
    if (currentStepIdx > 0) {
      setStepId(flowSteps[currentStepIdx - 1]);
    }
  };

  const goNext = (nextOverride?: OnboardingStepId) => {
    if (nextOverride) {
      setStepId(nextOverride);
      return;
    }
    if (currentStepIdx >= 0 && currentStepIdx + 1 < flowSteps.length) {
      setStepId(flowSteps[currentStepIdx + 1]);
    }
  };

  const handleFinish = () => {
    const finalHeightCm = heightValidation.heightCm ?? storedProfile.bodyStats.heightCm ?? 175;
    const finalWeightKg = weightValidation.weightKg ?? storedProfile.bodyStats.weightKg ?? 72;

    if (isEditMode) {
      saveEditedOnboardingAnswers({
        name: name.trim(),
        goal,
        experience,
        daysPerWeek,
        equipment,
        injuriesOrLimits: injuriesOrLimits.trim(),
        ageRange,
        healthCaution,
        atlasPersonality,
        units,
        bodyStats: {
          ...storedProfile.bodyStats,
          heightCm: finalHeightCm,
          weightKg: finalWeightKg,
        },
      });
      return;
    }

    completeOnboarding({
      name: name.trim(),
      goal,
      experience,
      daysPerWeek,
      equipment,
      injuriesOrLimits: injuriesOrLimits.trim(),
      ageRange,
      healthCaution,
      atlasPersonality,
      units,
      bodyStats: {
        heightCm: finalHeightCm,
        weightKg: finalWeightKg,
        restingHr: 60,
      },
    });
  };

  return (
    <div className="min-h-screen bg-[#0B0B0B] text-white flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-xl">
        {stepId !== 'welcome' && (
          <div className="flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={handleBack}
              className="min-h-[44px] min-w-[44px] inline-flex items-center gap-2 text-sm text-[#8A8886] hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>{isEditMode && stepId === 'name_goal' ? 'Cancel' : 'Back'}</span>
            </button>
            <span
              data-testid="onboarding-step-counter"
              className="text-xs font-medium text-[#8A8886] tabular-nums"
            >
              Step {stepNumber} of {totalSteps}
            </span>
          </div>
        )}

        {stepId !== 'welcome' && (
          <div className="w-full h-1.5 bg-[#1C1B1A] rounded-full overflow-hidden mb-8">
            <div
              data-testid="onboarding-progress-bar"
              className="h-full bg-[#3F8F77] transition-all duration-300"
              style={{ width: `${(stepNumber / Math.max(1, totalSteps)) * 100}%` }}
            />
          </div>
        )}

        <motion.div
          key={stepId}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="bg-[#1C1B1A] rounded-[24px] p-7 sm:p-9 space-y-6"
        >
          {stepId === 'welcome' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <img
                  src="/assets/aistudio/brace-logo-on-black_d711ea4a.png"
                  alt="BRACE"
                  className="h-11 w-auto object-contain object-left select-none brightness-[0.92] contrast-[1.35] mix-blend-lighten -ml-3"
                />
                <p className="text-xs font-medium text-[#8A8886] tracking-wide">
                  BRACE · 100% Free Forever
                </p>
                <h1 className="text-4xl font-bold tracking-tight text-white">
                  Train with structure. Build habits that stay.
                </h1>
                <p className="text-base text-[#8A8886] leading-relaxed">
                  No paywalls, no ads, and unlimited coaching with Atlas. Everything stays private on your device.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStepId('name_goal')}
                  className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white/90 transition-colors"
                >
                  <span>Begin Setup</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={loadSampleProfile}
                  className="w-full min-h-[48px] rounded-2xl bg-[#2A2927] text-white font-medium text-sm hover:bg-[#343230] transition-colors"
                >
                  Explore with Sample Athlete
                </button>
              </div>
            </div>
          )}

          {stepId === 'name_goal' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  What should Atlas call you, and what is your main focus?
                </h2>
              </div>

              <div className="space-y-2">
                <label htmlFor="onboard-name" className="block text-sm font-medium text-white">
                  First name
                </label>
                <input
                  id="onboard-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError('');
                  }}
                  placeholder="e.g. Jordan"
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#0B0B0B] text-white placeholder-[#8A8886] border border-white/10 focus:outline-none focus:border-white/40"
                />
                {nameError && (
                  <p role="alert" className="text-xs text-white/90">
                    {nameError}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <span className="block text-sm font-medium text-white">Primary goal</span>
                <div className="space-y-2">
                  {GOALS.map((g) => {
                    const selected = goal === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setGoal(g.id)}
                        className={`w-full min-h-[52px] px-4 py-3 rounded-2xl text-left flex items-center justify-between transition-colors ${
                          selected
                            ? 'bg-white text-[#0B0B0B]'
                            : 'bg-[#0B0B0B] text-white hover:bg-[#141312]'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-semibold">{g.label}</p>
                          <p
                            className={`text-xs mt-0.5 ${
                              selected ? 'text-[#0B0B0B]/70' : 'text-[#8A8886]'
                            }`}
                          >
                            {g.detail}
                          </p>
                        </div>
                        {selected && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (name.trim().length === 0) {
                    setNameError('Enter your first name so Atlas can personalize your plan.');
                    return;
                  }
                  setNameError('');
                  goNext();
                }}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {stepId === 'experience_days' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  Experience and weekly rhythm
                </h2>
                <p className="text-sm text-[#8A8886] mt-1">
                  Atlas sets your starting volume and progression pace from this.
                </p>
              </div>

              <div className="space-y-2.5">
                <span className="block text-sm font-medium text-white">Experience level</span>
                {EXPERIENCES.map((exp) => {
                  const selected = experience === exp.id;
                  return (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => setExperience(exp.id)}
                      className={`w-full min-h-[52px] px-4 py-3 rounded-2xl text-left flex items-center justify-between transition-colors ${
                        selected
                          ? 'bg-white text-[#0B0B0B]'
                          : 'bg-[#0B0B0B] text-white hover:bg-[#141312]'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold">{exp.label}</p>
                        <p
                          className={`text-xs mt-0.5 ${
                            selected ? 'text-[#0B0B0B]/70' : 'text-[#8A8886]'
                          }`}
                        >
                          {exp.detail}
                        </p>
                      </div>
                      {selected && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                <span className="block text-sm font-medium text-white">
                  Training days per week
                </span>
                <div className="grid grid-cols-5 gap-2">
                  {[2, 3, 4, 5, 6].map((d) => {
                    const selected = daysPerWeek === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDaysPerWeek(d)}
                        className={`min-h-[48px] rounded-2xl font-semibold text-sm tabular-nums transition-colors ${
                          selected
                            ? 'bg-white text-[#0B0B0B]'
                            : 'bg-[#0B0B0B] text-white hover:bg-[#141312]'
                        }`}
                      >
                        {d}d
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => goNext()}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {stepId === 'units_height' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  Units and height
                </h2>
                <p className="text-sm text-[#8A8886] mt-1">
                  Sets your app-wide units and personalizes your training baseline.
                </p>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-medium text-white">Preferred units</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="onboard-units-metric"
                    onClick={() => handleToggleUnits('metric')}
                    className={`min-h-[48px] px-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-colors ${
                      units === 'metric'
                        ? 'bg-white text-[#0B0B0B]'
                        : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                    }`}
                  >
                    Metric (kg / cm)
                  </button>
                  <button
                    type="button"
                    data-testid="onboard-units-imperial"
                    onClick={() => handleToggleUnits('imperial')}
                    className={`min-h-[48px] px-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-colors ${
                      units === 'imperial'
                        ? 'bg-white text-[#0B0B0B]'
                        : 'bg-[#0B0B0B] text-[#8A8886] hover:text-white'
                    }`}
                  >
                    Imperial (lbs / ft, in)
                  </button>
                </div>
              </div>

              {units === 'metric' ? (
                <div className="space-y-2">
                  <label htmlFor="onboard-height-cm" className="block text-sm font-medium text-white">
                    Height
                  </label>
                  <div className="relative">
                    <input
                      id="onboard-height-cm"
                      data-testid="onboard-height-cm"
                      type="number"
                      inputMode="decimal"
                      step="1"
                      value={heightCmInput}
                      onChange={(e) => setHeightCmInput(e.target.value)}
                      placeholder="175"
                      className="w-full min-h-[68px] pl-5 pr-16 rounded-2xl bg-[#0B0B0B] text-white text-3xl font-bold tabular-nums placeholder-[#8A8886]/50 border border-white/10 focus:outline-none focus:border-white/40 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-base font-semibold text-[#8A8886]">
                      cm
                    </span>
                  </div>
                  {heightValidation.error && (
                    <p role="alert" className="text-xs text-amber-300">
                      {heightValidation.error}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <span className="block text-sm font-medium text-white">Height</span>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="relative">
                      <input
                        id="onboard-height-ft"
                        data-testid="onboard-height-ft"
                        aria-label="Height in feet"
                        type="number"
                        inputMode="numeric"
                        step="1"
                        value={heightFeetInput}
                        onChange={(e) => setHeightFeetInput(e.target.value)}
                        placeholder="5"
                        className="w-full min-h-[68px] pl-5 pr-12 rounded-2xl bg-[#0B0B0B] text-white text-3xl font-bold tabular-nums placeholder-[#8A8886]/50 border border-white/10 focus:outline-none focus:border-white/40 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-base font-semibold text-[#8A8886]">
                        ft
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        id="onboard-height-in"
                        data-testid="onboard-height-in"
                        aria-label="Height in inches"
                        type="number"
                        inputMode="numeric"
                        step="1"
                        value={heightInchesInput}
                        onChange={(e) => setHeightInchesInput(e.target.value)}
                        placeholder="9"
                        className="w-full min-h-[68px] pl-5 pr-12 rounded-2xl bg-[#0B0B0B] text-white text-3xl font-bold tabular-nums placeholder-[#8A8886]/50 border border-white/10 focus:outline-none focus:border-white/40 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-base font-semibold text-[#8A8886]">
                        in
                      </span>
                    </div>
                  </div>
                  {heightValidation.error && (
                    <p role="alert" className="text-xs text-amber-300">
                      {heightValidation.error}
                    </p>
                  )}
                </div>
              )}

              <button
                type="button"
                data-testid="onboard-height-continue"
                disabled={!heightValidation.valid}
                onClick={() => heightValidation.valid && goNext()}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {stepId === 'weight' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">Weight</h2>
                <p className="text-sm text-[#8A8886] mt-1">
                  Saved in your profile so you can track updates over time.
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="onboard-weight" className="block text-sm font-medium text-white">
                  Current weight
                </label>
                <div className="relative">
                  <input
                    id="onboard-weight"
                    data-testid="onboard-weight-input"
                    type="number"
                    inputMode="decimal"
                    step={units === 'metric' ? '0.1' : '1'}
                    value={weightInput}
                    onChange={(e) => setWeightInput(e.target.value)}
                    placeholder={units === 'metric' ? '72' : '160'}
                    className="w-full min-h-[68px] pl-5 pr-16 rounded-2xl bg-[#0B0B0B] text-white text-3xl font-bold tabular-nums placeholder-[#8A8886]/50 border border-white/10 focus:outline-none focus:border-white/40 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-base font-semibold text-[#8A8886]">
                    {units === 'metric' ? 'kg' : 'lbs'}
                  </span>
                </div>
                {weightValidation.error && (
                  <p role="alert" className="text-xs text-amber-300">
                    {weightValidation.error}
                  </p>
                )}
              </div>

              <button
                type="button"
                data-testid="onboard-weight-continue"
                disabled={!weightValidation.valid}
                onClick={() => weightValidation.valid && goNext()}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {stepId === 'equipment_limits' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  Where and what equipment
                </h2>
                <p className="text-sm text-[#8A8886] mt-1">
                  Every workout and recommendation will respect your setup.
                </p>
              </div>

              <div className="space-y-2.5">
                <span className="block text-sm font-medium text-white">Equipment access</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {EQUIPMENTS.map((eq) => {
                    const selected = equipment === eq.id;
                    return (
                      <button
                        key={eq.id}
                        type="button"
                        onClick={() => setEquipment(eq.id)}
                        className={`min-h-[64px] p-4 rounded-2xl text-left transition-colors ${
                          selected
                            ? 'bg-white text-[#0B0B0B]'
                            : 'bg-[#0B0B0B] text-white hover:bg-[#141312]'
                        }`}
                      >
                        <p className="text-sm font-semibold">{eq.label}</p>
                        <p
                          className={`text-xs mt-0.5 ${
                            selected ? 'text-[#0B0B0B]/70' : 'text-[#8A8886]'
                          }`}
                        >
                          {eq.detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="onboard-limits" className="block text-sm font-medium text-white">
                  Injuries or movement limits (optional)
                </label>
                <input
                  id="onboard-limits"
                  type="text"
                  value={injuriesOrLimits}
                  onChange={(e) => setInjuriesOrLimits(e.target.value)}
                  placeholder="e.g. mild left knee soreness, tight lower back"
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#0B0B0B] text-white placeholder-[#8A8886] border border-white/10 focus:outline-none focus:border-white/40"
                />
              </div>

              <button
                type="button"
                onClick={() => goNext()}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {stepId === 'age_health' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  Age range &amp; health check
                </h2>
                <p className="text-sm text-[#8A8886] mt-1">
                  Used to keep pacing safe and training recommendations age-appropriate.
                </p>
              </div>

              <div className="space-y-2">
                {AGE_RANGES.map((age) => {
                  const selected = ageRange === age.id;
                  return (
                    <button
                      key={age.id}
                      type="button"
                      onClick={() => setAgeRange(age.id)}
                      className={`w-full min-h-[48px] px-4 rounded-2xl text-left flex items-center justify-between text-sm font-semibold transition-colors ${
                        selected
                          ? 'bg-white text-[#0B0B0B]'
                          : 'bg-[#0B0B0B] text-white hover:bg-[#141312]'
                      }`}
                    >
                      <span>{age.label}</span>
                      {selected && <Check className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              <div className="bg-[#0B0B0B] rounded-2xl p-4 flex items-center justify-between gap-3 border border-white/10">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#3F8F77] shrink-0" aria-hidden="true" />
                    <span>Health caution</span>
                  </p>
                  <p className="text-xs text-[#8A8886] mt-0.5 leading-relaxed">
                    Turn on if a doctor advised taking it slow or you get pain or dizziness when exercising.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="onboard-health-caution-toggle"
                  onClick={() => setHealthCaution((v) => !v)}
                  aria-pressed={healthCaution}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors shrink-0 ${
                    healthCaution
                      ? 'bg-[#3F8F77] text-white'
                      : 'bg-[#1C1B1A] text-[#8A8886]'
                  }`}
                >
                  {healthCaution ? 'On' : 'Off'}
                </button>
              </div>

              <button
                type="button"
                data-testid="onboard-age-continue"
                onClick={() => goNext()}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {stepId === 'atlas_tone' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  How should Atlas coach you?
                </h2>
                <p className="text-sm text-[#8A8886] mt-1">
                  Sets the coaching tone for your daily tips, chat replies, and milestone feedback. You can change this anytime in Settings.
                </p>
              </div>

              <div className="space-y-2.5">
                {ATLAS_TONES.map((tone) => {
                  const selected = atlasPersonality === tone.id;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      data-testid={`onboard-tone-${tone.id}`}
                      onClick={() => setAtlasPersonality(tone.id)}
                      className={`w-full min-h-[56px] px-4 py-3.5 rounded-2xl text-left flex items-center justify-between gap-3 transition-colors ${
                        selected
                          ? 'bg-white text-[#0B0B0B]'
                          : 'bg-[#0B0B0B] text-white hover:bg-[#141312]'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold">{tone.label}</p>
                        <p
                          className={`text-xs mt-0.5 ${
                            selected ? 'text-[#0B0B0B]/70' : 'text-[#8A8886]'
                          }`}
                        >
                          {tone.detail}
                        </p>
                      </div>
                      {selected && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="onboard-tone-continue"
                onClick={() => setStepId('plan_reveal')}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                {isEditMode ? 'Review Answers' : 'Meet Atlas'}
              </button>
            </div>
          )}

          {stepId === 'plan_reveal' && (
            <div className="space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#3F8F77]">
                  Atlas Coach · {atlasPersonality} tone
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  {isEditMode
                    ? `Updated setup for ${name.trim() || 'Athlete'}`
                    : atlasPersonality === 'Tough'
                    ? `${name.trim() || 'Athlete'}, your standard is set.`
                    : atlasPersonality === 'Gentle'
                    ? `Welcome, ${name.trim() || 'Athlete'}. Let's build at your pace.`
                    : `Welcome, ${name.trim() || 'Athlete'}. Your starting system is ready.`}
                </h2>
                <p className="text-sm text-[#8A8886] leading-relaxed">
                  {isEditMode
                    ? `Your ${daysPerWeek}-day ${goal.replace(/_/g, ' ')} answers and ${atlasPersonality} coaching style are ready to save. Your existing XP, habits, and workout history stay intact.`
                    : atlasPersonality === 'Tough'
                    ? `I'm Atlas. No guesswork—I built ${previewHabits.length} daily habits for your ${daysPerWeek}-day ${goal.replace(/_/g, ' ')} schedule. Knock out your triggers early and let the logged work speak.`
                    : atlasPersonality === 'Gentle'
                    ? `I'm Atlas. I set up ${previewHabits.length} steady, low-friction habits for your ${daysPerWeek}-day ${goal.replace(/_/g, ' ')} rhythm. Start small and adjust anytime.`
                    : `I'm Atlas. I built ${previewHabits.length} small, trigger-based habits for your ${daysPerWeek}-day ${goal.replace(/_/g, ' ')} schedule. You can edit or add habits anytime.`}
                </p>
              </div>

              {!isEditMode && (
                <div className="space-y-2.5">
                  {previewHabits.map((h) => {
                    const habitXp = HABIT_XP[h.difficulty];
                    return (
                      <div
                        key={h.id}
                        className="bg-[#0B0B0B] rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">{h.title}</p>
                          <p className="text-xs text-[#8A8886] mt-0.5">
                            {h.category} · {h.difficulty} · {h.trigger}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#3F8F77] tabular-nums shrink-0">
                          +{habitXp} XP
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                data-testid="onboard-finish-button"
                onClick={handleFinish}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                {isEditMode ? 'Save Answers' : 'Enter BRACE'}
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
