import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { habitService } from '../services/habitService';
import { useBraceStore } from '../store/useBraceStore';
import type {
  AgeRange,
  EquipmentAccess,
  ExperienceLevel,
  FitnessGoal,
} from '../types/brace';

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

export function OnboardingScreen() {
  const completeOnboarding = useBraceStore((s) => s.completeOnboarding);
  const loadSampleProfile = useBraceStore((s) => s.loadSampleProfile);

  const [step, setStep] = useState<number>(0);
  const [name, setName] = useState<string>('');
  const [goal, setGoal] = useState<FitnessGoal>('build_muscle');
  const [experience, setExperience] = useState<ExperienceLevel>('beginner');
  const [daysPerWeek, setDaysPerWeek] = useState<number>(3);
  const [equipment, setEquipment] = useState<EquipmentAccess>('dumbbells');
  const [injuriesOrLimits, setInjuriesOrLimits] = useState<string>('');
  const [ageRange, setAgeRange] = useState<AgeRange>('18_29');
  const [nameError, setNameError] = useState<string>('');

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

  const handleNext = () => {
    if (step === 1 && name.trim().length === 0) {
      setNameError('Enter your first name so Atlas can personalize your plan.');
      return;
    }
    setNameError('');
    setStep((s) => Math.min(5, s + 1));
  };

  const handleFinish = () => {
    completeOnboarding({
      name: name.trim(),
      goal,
      experience,
      daysPerWeek,
      equipment,
      injuriesOrLimits: injuriesOrLimits.trim(),
      ageRange,
      bodyStats: { heightCm: 175, weightKg: 72, restingHr: 60 },
    });
  };

  return (
    <div className="min-h-screen bg-[#0B0B0B] text-white flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-xl">
        {step > 0 && (
          <div className="flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-[44px] min-w-[44px] inline-flex items-center gap-2 text-sm text-[#8A8886] hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back</span>
            </button>
            <span className="text-xs font-medium text-[#8A8886] tabular-nums">
              Step {step} of 5
            </span>
          </div>
        )}

        {step > 0 && (
          <div className="w-full h-1.5 bg-[#1C1B1A] rounded-full overflow-hidden mb-8">
            <div
              className="h-full bg-[#3F8F77] transition-all duration-300"
              style={{ width: `${(step / 5) * 100}%` }}
            />
          </div>
        )}

        <motion.div
          key={step}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="bg-[#1C1B1A] rounded-[24px] p-7 sm:p-9 space-y-6"
        >
          {step === 0 && (
            <div className="space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#8A8886] tracking-wide">
                  Brace · 100% Free Forever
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
                  onClick={() => setStep(1)}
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

          {step === 1 && (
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
                onClick={handleNext}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {step === 2 && (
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
                onClick={handleNext}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  Equipment and physical limits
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
                onClick={handleNext}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  Age range
                </h2>
                <p className="text-sm text-[#8A8886] mt-1">
                  Used to tailor recovery pacing and age-appropriate guidance.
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

              <button
                type="button"
                onClick={handleNext}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                Meet Atlas
              </button>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#3F8F77]">Atlas Coach</p>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  Welcome, {name.trim() || 'Athlete'}. Your starting system is ready.
                </h2>
                <p className="text-sm text-[#8A8886] leading-relaxed">
                  I&apos;m Atlas. I built {previewHabits.length} small, trigger-based habits for your{' '}
                  {daysPerWeek}-day {goal.replace(/_/g, ' ')} schedule. You can edit or add habits anytime.
                </p>
              </div>

              <div className="space-y-2.5">
                {previewHabits.map((h) => (
                  <div
                    key={h.id}
                    className="bg-[#0B0B0B] rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-white">{h.title}</p>
                      <p className="text-xs text-[#8A8886] mt-0.5">
                        {h.category} · {h.difficulty} · {h.trigger}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleFinish}
                className="w-full min-h-[48px] rounded-2xl bg-white text-[#0B0B0B] font-semibold text-sm hover:bg-white/90 transition-colors"
              >
                Enter Brace
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
