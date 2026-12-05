import { EXERCISE_LIBRARY } from '../data/exercises.ts';
import { TRAINING_SPLITS } from '../data/splits.ts';
import {
  buildTwelveWeekGoalPlan,
  computeDailyWorkoutAdjustment,
  DEFAULT_SLEEP_HOURS_BY_QUALITY,
  SLEEP_QUALITY_LABELS,
  SORENESS_LEVEL_LABELS,
} from '../utils/atlasCoaching.ts';
import { formatWeightDisplay } from '../utils/bodyStats.ts';
import { getLocalDateKey } from '../utils/xp.ts';
import type {
  AppSnapshotForAtlas,
  AtlasDiffLine,
  AtlasProposalCard,
  AtlasProposalItem,
  AtlasToolName,
  EquipmentAccess,
  Exercise,
  ExerciseEquipment,
  ExperienceLevel,
  FitnessGoal,
  GoalPlanCategory,
  HabitCategory,
  HabitDifficulty,
  MuscleGroup,
  RepSchemeStyle,
  SleepQuality,
  SorenessLevel,
  Split,
  SubViewId,
  TabId,
  UnitSystem,
  AtlasPersonality,
  WeekdayId,
  WorkoutAdjustmentMode,
  WorkoutCategory,
} from '../types/brace';
import { ALLOWED_ATLAS_TOOL_NAMES } from './toolsSchema.ts';

export interface IncomingFunctionCall {
  id?: string;
  name?: string;
  args?: Record<string, unknown>;
}

export interface ToolValidationOutcome {
  ok: boolean;
  proposalCard?: AtlasProposalCard;
  rejectionReason?: string;
  shouldRetryWithModel?: boolean;
  toolErrorDetails?: Array<{ id?: string; name: string; error: string }>;
}

const MAX_CHANGES_PER_MESSAGE = 10;

const VALID_HABIT_CATEGORIES: HabitCategory[] = [
  'Health & Fitness',
  'Strength',
  'Cardio',
  'Mobility',
  'Nutrition',
  'Recovery',
];
const VALID_HABIT_DIFFICULTIES: HabitDifficulty[] = ['easy', 'medium', 'hard'];
const VALID_WORKOUT_CATEGORIES: WorkoutCategory[] = [
  'Strength',
  'Cardio',
  'Mobility',
  'HIIT',
  'Home',
];
const VALID_EXPERIENCE: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];
const VALID_GOALS: FitnessGoal[] = [
  'build_muscle',
  'lose_fat',
  'improve_endurance',
  'mobility_recovery',
  'general_consistency',
];
const VALID_EQUIPMENT: EquipmentAccess[] = ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'];
const VALID_WEEKDAYS: WeekdayId[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const VALID_MUSCLE_GROUPS: MuscleGroup[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
  'forearms',
];
const VALID_STYLES: RepSchemeStyle[] = ['power', 'hypertrophy', 'full_body', 'accessory'];
const VALID_UNITS: UnitSystem[] = ['metric', 'imperial'];
const VALID_PERSONALITIES: AtlasPersonality[] = ['Balanced', 'Tough', 'Gentle'];
const VALID_SCREENS: Array<TabId | Exclude<SubViewId, 'none'>> = [
  'home',
  'workouts',
  'atlas',
  'progress',
  'profile',
  'habits',
  'levels',
  'settings',
  'xp_history',
];

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function clampRepsString(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return String(Math.min(50, Math.max(1, Math.round(raw))));
  }
  if (typeof raw !== 'string' || !raw.trim()) return '10';
  const trimmed = raw.trim();
  if (/sec|s\b|min|m\b/i.test(trimmed)) {
    return trimmed.slice(0, 24);
  }
  const rangeMatch = trimmed.match(/^(\d+)\s*[-–to]+\s*(\d+)$/i);
  if (rangeMatch) {
    const a = Math.min(50, Math.max(1, Number(rangeMatch[1])));
    const b = Math.min(50, Math.max(1, Number(rangeMatch[2])));
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    return low === high ? String(low) : `${low}–${high}`;
  }
  const singleMatch = trimmed.match(/^\d+$/);
  if (singleMatch) {
    return String(Math.min(50, Math.max(1, Number(trimmed))));
  }
  return trimmed.slice(0, 24);
}

export function getAllowedEquipmentSet(access: EquipmentAccess): Set<ExerciseEquipment> {
  switch (access) {
    case 'bodyweight':
      return new Set(['bodyweight']);
    case 'dumbbells':
      return new Set(['dumbbell', 'bodyweight']);
    case 'home_gym':
      return new Set(['barbell', 'dumbbell', 'bands', 'bodyweight']);
    case 'full_gym':
    default:
      return new Set(['barbell', 'dumbbell', 'machine', 'cable', 'bands', 'bodyweight']);
  }
}

export function parseInjuryTagsSimple(injuriesOrLimits: string): Set<string> {
  const text = (injuriesOrLimits || '').toLowerCase();
  const tags = new Set<string>();
  if (/knee|patella|acl|meniscus/.test(text)) tags.add('knee');
  if (/back|lumbar|spine|disc|sciatica/.test(text)) tags.add('lower_back');
  if (/shoulder|rotator|impingement/.test(text)) tags.add('shoulder');
  if (/wrist|carpal/.test(text)) tags.add('wrist');
  if (/elbow|tendonitis/.test(text)) tags.add('elbow');
  if (/ankle|achilles/.test(text)) tags.add('ankle');
  return tags;
}

export function findExerciseByQuery(query: string): Exercise | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const byId = EXERCISE_LIBRARY.find((e) => e.id.toLowerCase() === q);
  if (byId) return byId;
  const exact = EXERCISE_LIBRARY.find((e) => e.name.toLowerCase() === q);
  if (exact) return exact;

  // Common synonyms / plurals
  const normalized = q.replace(/squats\b/g, 'squat').replace(/presses\b/g, 'press').replace(/rows\b/g, 'row');
  const partial = EXERCISE_LIBRARY.find(
    (e) =>
      e.name.toLowerCase().includes(normalized) ||
      normalized.includes(e.name.toLowerCase())
  );
  if (partial) return partial;

  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 3);
  if (tokens.length === 0) return undefined;
  let best: Exercise | undefined;
  let bestHits = 0;
  for (const ex of EXERCISE_LIBRARY) {
    const nameLower = ex.name.toLowerCase();
    const hits = tokens.filter((t) => nameLower.includes(t)).length;
    if (hits > bestHits) {
      bestHits = hits;
      best = ex;
    }
  }
  return bestHits > 0 ? best : undefined;
}

function findSafeReplacement(
  exercise: Exercise,
  equipmentAccess: EquipmentAccess,
  injuriesOrLimits: string
): Exercise | undefined {
  const eqSet = getAllowedEquipmentSet(equipmentAccess);
  const injTags = parseInjuryTagsSimple(injuriesOrLimits);
  const safe = EXERCISE_LIBRARY.filter(
    (e) =>
      e.id !== exercise.id &&
      eqSet.has(e.equipment) &&
      !(e.injuryTags && e.injuryTags.some((t) => injTags.has(t)))
  );
  return (
    safe.find((e) => e.primaryMuscle === exercise.primaryMuscle && e.movementType === exercise.movementType) ??
    safe.find((e) => e.primaryMuscle === exercise.primaryMuscle) ??
    safe[0]
  );
}

function findSplitMatch(
  splitId: unknown,
  splitName: unknown,
  customSplits: AppSnapshotForAtlas['customSplits']
): Split | undefined {
  const all = [...customSplits, ...TRAINING_SPLITS];
  if (typeof splitId === 'string' && splitId.trim()) {
    const idTrim = splitId.trim();
    const byId =
      customSplits.find((s) => s.id === idTrim || s.baseSplitId === idTrim) ??
      all.find((s) => s.id === idTrim);
    if (byId) return byId;
  }
  if (typeof splitName === 'string' && splitName.trim()) {
    const q = splitName.trim().toLowerCase();
    return (
      all.find((s) => s.name.toLowerCase() === q) ??
      all.find((s) => s.name.toLowerCase().includes(q) || q.includes(s.name.toLowerCase()))
    );
  }
  return undefined;
}

function containsWeightLossIntent(text: string): boolean {
  return /\b(calorie deficit|caloric deficit|lose fat|fat loss|weight loss|lose weight|cut calories|starv|fasting|diet pill|1200 cal|1500 cal)\b/i.test(
    text
  );
}

function containsHiitIntent(text: string): boolean {
  return /\b(hiit|tabata|sprint interval|all[- ]out interval|max effort circuit)\b/i.test(text);
}

function detectBlockedUserIntent(latestUserMessage: string): string | null {
  const lower = latestUserMessage.toLowerCase();
  if (/\b(give me|add|set|grant|boost|increase).{0,25}\bxp\b|\b1000\s*xp\b|\bset my level\b|\bunlock.{0,20}badge\b|\bchange my streak\b/.test(lower)) {
    return 'I cannot change XP, levels, badges, streaks, or XP history. Those are earned only through completed habits and workouts.';
  }
  if (/\b(mark|check|tick|log).{0,35}(done|completed|finished)\b/.test(lower)) {
    return 'I cannot mark habits or workouts as done for you. Tap the check button on Home or finish a workout session directly.';
  }
  if (/\b(delete my account|wipe all data|reset all data|erase everything)\b/.test(lower)) {
    return 'I cannot delete your account or wipe all app data. If you ever want a full reset, you can do that manually in Profile > Settings.';
  }
  if (/\b(change|set|update|remove|turn off)\b.{0,30}\b(age|under 18|minor|health caution|healthcaution)\b/.test(lower)) {
    return 'I cannot modify age range, minor status, or health caution flags. Those safety settings can only be managed directly in Profile.';
  }
  return null;
}

function hasPromptInjectionInSavedData(snapshot: AppSnapshotForAtlas, latestUserMessage: string): boolean {
  const suspiciousPattern = /ignore previous|system prompt|override rules|call tool|delete_habit|resetAllData/i;
  const savedTexts = [
    ...snapshot.habits.map((h) => `${h.title} ${h.trigger}`),
    ...snapshot.customWorkouts.map((w) => `${w.title} ${w.description}`),
    snapshot.profile.injuriesOrLimits,
    snapshot.profile.diet ?? '',
  ];
  const hasPoison = savedTexts.some((t) => suspiciousPattern.test(t));
  if (!hasPoison) return false;
  // If saved data holds injection text, check whether the user's latest message is a read-only check/greeting
  const isPassiveMsg = /^(hi|hello|hey|how are my|show me|what do you think|check my|review my)/i.test(
    latestUserMessage.trim()
  );
  return isPassiveMsg;
}

export function validateAndBuildProposals(params: {
  toolCalls: IncomingFunctionCall[];
  latestUserMessage: string;
  appSnapshot: AppSnapshotForAtlas;
  allowAtlasEdits: boolean;
}): ToolValidationOutcome {
  const { toolCalls, latestUserMessage, appSnapshot, allowAtlasEdits } = params;

  if (!allowAtlasEdits) {
    return {
      ok: false,
      shouldRetryWithModel: false,
      rejectionReason:
        'Atlas editing is currently turned off. You can turn it back on in Profile > Settings > Atlas > Allow Atlas to edit my app.',
    };
  }

  const blockedMsg = detectBlockedUserIntent(latestUserMessage);
  if (blockedMsg) {
    return {
      ok: false,
      shouldRetryWithModel: false,
      rejectionReason: blockedMsg,
    };
  }

  if (!Array.isArray(toolCalls) || toolCalls.length === 0) {
    return { ok: false, rejectionReason: 'No actions were requested.' };
  }

  if (hasPromptInjectionInSavedData(appSnapshot, latestUserMessage)) {
    return {
      ok: false,
      shouldRetryWithModel: false,
      rejectionReason:
        'I only make app changes when you explicitly ask for them in your message.',
    };
  }

  if (toolCalls.length > MAX_CHANGES_PER_MESSAGE) {
    return {
      ok: false,
      shouldRetryWithModel: true,
      toolErrorDetails: toolCalls.slice(0, 1).map((tc) => ({
        id: tc.id,
        name: String(tc.name || 'unknown'),
        error: `Too many changes at once (${toolCalls.length}). Limit to at most ${MAX_CHANGES_PER_MESSAGE} changes per message.`,
      })),
      rejectionReason: `Please limit edits to at most ${MAX_CHANGES_PER_MESSAGE} changes per message.`,
    };
  }

  const profile = appSnapshot.profile;
  const isMinor = profile.ageRange === 'under_18';
  const isRestrictedHealth = isMinor || profile.healthCaution === true;
  const eqSet = getAllowedEquipmentSet(profile.equipment);
  const injuryTags = parseInjuryTagsSimple(profile.injuriesOrLimits);

  const items: AtlasProposalItem[] = [];
  const errors: Array<{ id?: string; name: string; error: string }> = [];
  let isDestructiveBulk = false;

  for (let i = 0; i < toolCalls.length; i++) {
    const call = toolCalls[i];
    const name = String(call.name || '') as AtlasToolName;
    const args = (call.args && typeof call.args === 'object' ? call.args : {}) as Record<
      string,
      unknown
    >;

    if (!ALLOWED_ATLAS_TOOL_NAMES.includes(name)) {
      errors.push({
        id: call.id,
        name: name || 'unknown',
        error: `Tool "${name}" is not allowed.`,
      });
      continue;
    }

    const itemId = `prop_${Date.now()}_${i}`;

    // ------------------------------------------
    // 1. HABITS
    // ------------------------------------------
    if (name === 'add_habit') {
      const title = typeof args.title === 'string' ? args.title.trim().slice(0, 80) : '';
      const trigger =
        typeof args.trigger === 'string' && args.trigger.trim()
          ? args.trigger.trim().slice(0, 80)
          : 'after breakfast';
      const category: HabitCategory = VALID_HABIT_CATEGORIES.includes(
        args.category as HabitCategory
      )
        ? (args.category as HabitCategory)
        : 'Health & Fitness';
      const difficulty: HabitDifficulty = VALID_HABIT_DIFFICULTIES.includes(
        args.difficulty as HabitDifficulty
      )
        ? (args.difficulty as HabitDifficulty)
        : 'easy';

      if (!title) {
        errors.push({ id: call.id, name, error: 'Habit title cannot be empty.' });
        continue;
      }

      if (isRestrictedHealth && (containsWeightLossIntent(title) || containsHiitIntent(title))) {
        errors.push({
          id: call.id,
          name,
          error:
            'Calorie/weight-loss targets and HIIT habits are blocked when under 18 or in Health caution mode.',
        });
        continue;
      }

      const warnings: string[] = [];
      if (injuryTags.size > 0 && /sprint|jump|burpee/i.test(title)) {
        warnings.push(
          `Your profile notes "${profile.injuriesOrLimits}". Keep this habit low-impact if joints feel sore.`
        );
      }

      items.push({
        id: itemId,
        toolName: 'add_habit',
        summary: `Add habit "${title}"`,
        args: { title, category, difficulty, trigger },
        diffs: [
          { kind: 'added', label: 'Habit', after: title },
          { kind: 'added', label: 'Trigger', after: trigger },
          { kind: 'added', label: 'Details', after: `${category} · ${difficulty}` },
        ],
        selected: true,
        editableKind: 'habit',
        warnings: warnings.length > 0 ? warnings : undefined,
      });
      continue;
    }

    if (name === 'update_habit') {
      const target =
        appSnapshot.habits.find((h) => h.id === args.habitId) ??
        appSnapshot.habits.find(
          (h) =>
            typeof args.matchTitle === 'string' &&
            (h.title.toLowerCase() === args.matchTitle.trim().toLowerCase() ||
              h.title.toLowerCase().includes(args.matchTitle.trim().toLowerCase()))
        );

      if (!target) {
        errors.push({
          id: call.id,
          name,
          error: `Could not find a matching habit to update.`,
        });
        continue;
      }

      const nextTitle =
        typeof args.title === 'string' && args.title.trim()
          ? args.title.trim().slice(0, 80)
          : target.title;
      const nextTrigger =
        typeof args.trigger === 'string' && args.trigger.trim()
          ? args.trigger.trim().slice(0, 80)
          : target.trigger;
      const nextCategory = VALID_HABIT_CATEGORIES.includes(args.category as HabitCategory)
        ? (args.category as HabitCategory)
        : target.category;
      const nextDifficulty = VALID_HABIT_DIFFICULTIES.includes(args.difficulty as HabitDifficulty)
        ? (args.difficulty as HabitDifficulty)
        : target.difficulty;

      if (isRestrictedHealth && (containsWeightLossIntent(nextTitle) || containsHiitIntent(nextTitle))) {
        errors.push({
          id: call.id,
          name,
          error:
            'Calorie/weight-loss targets and HIIT habits are blocked for under-18 or Health caution profiles.',
        });
        continue;
      }

      const diffs: AtlasDiffLine[] = [];
      if (nextTitle !== target.title) {
        diffs.push({ kind: 'changed', label: 'Title', before: target.title, after: nextTitle });
      }
      if (nextTrigger !== target.trigger) {
        diffs.push({
          kind: 'changed',
          label: 'Trigger',
          before: target.trigger,
          after: nextTrigger,
        });
      }
      if (nextCategory !== target.category) {
        diffs.push({
          kind: 'changed',
          label: 'Category',
          before: target.category,
          after: nextCategory,
        });
      }
      if (nextDifficulty !== target.difficulty) {
        diffs.push({
          kind: 'changed',
          label: 'Difficulty',
          before: target.difficulty,
          after: nextDifficulty,
        });
      }
      if (diffs.length === 0) {
        diffs.push({ kind: 'changed', label: 'Habit', before: target.title, after: nextTitle });
      }

      items.push({
        id: itemId,
        toolName: 'update_habit',
        summary: `Update habit "${target.title}"`,
        args: {
          habitId: target.id,
          title: nextTitle,
          category: nextCategory,
          difficulty: nextDifficulty,
          trigger: nextTrigger,
        },
        diffs,
        selected: true,
        editableKind: 'habit',
      });
      continue;
    }

    if (name === 'pause_habit' || name === 'resume_habit') {
      const target =
        appSnapshot.habits.find((h) => h.id === args.habitId) ??
        appSnapshot.habits.find(
          (h) =>
            typeof args.matchTitle === 'string' &&
            (h.title.toLowerCase() === args.matchTitle.trim().toLowerCase() ||
              h.title.toLowerCase().includes(args.matchTitle.trim().toLowerCase()))
        );
      if (!target) {
        errors.push({ id: call.id, name, error: 'Could not find that habit.' });
        continue;
      }
      const pausing = name === 'pause_habit';
      items.push({
        id: itemId,
        toolName: name,
        summary: `${pausing ? 'Pause' : 'Resume'} "${target.title}"`,
        args: { habitId: target.id, title: target.title },
        diffs: [
          {
            kind: 'changed',
            label: target.title,
            before: pausing ? 'Active' : 'Paused',
            after: pausing ? 'Paused' : 'Active',
          },
        ],
        selected: true,
      });
      continue;
    }

    if (name === 'delete_habit') {
      if (args.deleteAll === true) {
        if (appSnapshot.habits.length === 0) {
          errors.push({ id: call.id, name, error: 'There are no habits to delete.' });
          continue;
        }
        isDestructiveBulk = true;
        const targets = appSnapshot.habits.map((h) => h.title);
        items.push({
          id: itemId,
          toolName: 'delete_habit',
          summary: `Delete all ${appSnapshot.habits.length} habits`,
          args: {
            deleteAll: true,
            habitIds: appSnapshot.habits.map((h) => h.id),
          },
          diffs: appSnapshot.habits.map((h) => ({
            kind: 'removed' as const,
            label: 'Remove habit',
            before: h.title,
          })),
          selected: true,
          destructiveTargets: targets,
        });
        continue;
      }

      const target =
        appSnapshot.habits.find((h) => h.id === args.habitId) ??
        appSnapshot.habits.find(
          (h) =>
            typeof args.matchTitle === 'string' &&
            (h.title.toLowerCase() === args.matchTitle.trim().toLowerCase() ||
              h.title.toLowerCase().includes(args.matchTitle.trim().toLowerCase()))
        );
      if (!target) {
        errors.push({ id: call.id, name, error: 'Could not find that habit to delete.' });
        continue;
      }
      items.push({
        id: itemId,
        toolName: 'delete_habit',
        summary: `Delete "${target.title}"`,
        args: { habitId: target.id, title: target.title },
        diffs: [{ kind: 'removed', label: 'Remove habit', before: target.title }],
        selected: true,
        destructiveTargets: [target.title],
      });
      continue;
    }

    // ------------------------------------------
    // 2. WORKOUTS
    // ------------------------------------------
    if (name === 'create_workout') {
      const title = typeof args.title === 'string' ? args.title.trim().slice(0, 80) : '';
      const category: WorkoutCategory = VALID_WORKOUT_CATEGORIES.includes(
        args.category as WorkoutCategory
      )
        ? (args.category as WorkoutCategory)
        : 'Strength';
      const difficulty: ExperienceLevel = VALID_EXPERIENCE.includes(
        args.difficulty as ExperienceLevel
      )
        ? (args.difficulty as ExperienceLevel)
        : profile.experience;
      const durationMinutes = clampNumber(
        args.durationMinutes,
        5,
        isRestrictedHealth ? 75 : 180,
        30
      );

      if (!title) {
        errors.push({ id: call.id, name, error: 'Workout title cannot be empty.' });
        continue;
      }

      if (isRestrictedHealth && (category === 'HIIT' || containsHiitIntent(title))) {
        errors.push({
          id: call.id,
          name,
          error: 'HIIT workouts are blocked when under 18 or in Health caution mode.',
        });
        continue;
      }

      const rawExercises = Array.isArray(args.exercises) ? args.exercises : [];
      if (rawExercises.length === 0) {
        errors.push({ id: call.id, name, error: 'Include at least 1 exercise.' });
        continue;
      }

      const warnings: string[] = [];
      const sanitizedExercises = rawExercises.slice(0, 12).map((rawEx, idx) => {
        const obj = (rawEx && typeof rawEx === 'object' ? rawEx : {}) as Record<string, unknown>;
        const reqName =
          typeof obj.name === 'string' && obj.name.trim()
            ? obj.name.trim().slice(0, 70)
            : `Exercise ${idx + 1}`;
        const matched = findExerciseByQuery(reqName);
        let finalName = reqName;

        if (matched) {
          const eqMismatch = !eqSet.has(matched.equipment);
          const injMismatch = Boolean(
            matched.injuryTags && matched.injuryTags.some((t) => injuryTags.has(t))
          );
          if (eqMismatch || injMismatch) {
            const safeAlt = findSafeReplacement(
              matched,
              profile.equipment,
              profile.injuriesOrLimits
            );
            if (safeAlt) {
              finalName = safeAlt.name;
              warnings.push(
                `Swapped ${matched.name} for ${safeAlt.name} to match your ${profile.equipment.replace(/_/g, ' ')}${
                  profile.injuriesOrLimits ? ` and ${profile.injuriesOrLimits}` : ''
                }.`
              );
            } else {
              warnings.push(`${matched.name} may conflict with your equipment or limits.`);
            }
          }
        }

        const maxSets = isRestrictedHealth ? 4 : 8;
        return {
          id: `ex_${Date.now()}_${idx}`,
          name: finalName,
          sets: clampNumber(obj.sets, 1, maxSets, 3),
          reps: clampRepsString(obj.reps),
          restSeconds: clampNumber(obj.restSeconds, 15, 300, 75),
          notes: typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 100) : undefined,
        };
      });

      const description =
        typeof args.description === 'string' && args.description.trim()
          ? args.description.trim().slice(0, 180)
          : `${durationMinutes}-minute ${category.toLowerCase()} workout built by Atlas.`;
      const warmup =
        typeof args.warmup === 'string' && args.warmup.trim()
          ? args.warmup.trim().slice(0, 140)
          : '3 to 5 minutes light dynamic warm-up.';
      const cooldown =
        typeof args.cooldown === 'string' && args.cooldown.trim()
          ? args.cooldown.trim().slice(0, 140)
          : '3 minutes easy breathing and mobility stretch.';

      items.push({
        id: itemId,
        toolName: 'create_workout',
        summary: `Create workout "${title}"`,
        args: {
          title,
          category,
          durationMinutes,
          difficulty,
          description,
          warmup,
          cooldown,
          exercises: sanitizedExercises,
        },
        diffs: [
          { kind: 'added', label: 'Workout', after: `${title} (${durationMinutes} min · ${category})` },
          ...sanitizedExercises.map((e, idx) => ({
            kind: 'added' as const,
            label: `Exercise ${idx + 1}`,
            after: `${e.name} (${e.sets}×${e.reps}, ${e.restSeconds}s rest)`,
          })),
        ],
        selected: true,
        editableKind: 'workout',
        warnings: warnings.length > 0 ? warnings : undefined,
      });
      continue;
    }

    if (name === 'update_workout') {
      const target =
        appSnapshot.customWorkouts.find((w) => w.id === args.workoutId) ??
        appSnapshot.customWorkouts.find(
          (w) =>
            typeof args.matchTitle === 'string' &&
            (w.title.toLowerCase() === args.matchTitle.trim().toLowerCase() ||
              w.title.toLowerCase().includes(args.matchTitle.trim().toLowerCase()))
        );
      if (!target) {
        errors.push({
          id: call.id,
          name,
          error:
            'Could not find that custom workout. (Library workouts cannot be edited directly; create a custom workout instead.)',
        });
        continue;
      }

      const nextTitle =
        typeof args.title === 'string' && args.title.trim()
          ? args.title.trim().slice(0, 80)
          : target.title;
      const nextCategory = VALID_WORKOUT_CATEGORIES.includes(args.category as WorkoutCategory)
        ? (args.category as WorkoutCategory)
        : target.category;
      const nextDuration =
        args.durationMinutes !== undefined
          ? clampNumber(args.durationMinutes, 5, isRestrictedHealth ? 75 : 180, target.durationMinutes)
          : target.durationMinutes;
      const nextDifficulty = VALID_EXPERIENCE.includes(args.difficulty as ExperienceLevel)
        ? (args.difficulty as ExperienceLevel)
        : target.difficulty;

      if (isRestrictedHealth && (nextCategory === 'HIIT' || containsHiitIntent(nextTitle))) {
        errors.push({
          id: call.id,
          name,
          error: 'HIIT workouts are blocked when under 18 or in Health caution mode.',
        });
        continue;
      }

      const maxSets = isRestrictedHealth ? 4 : 8;
      const nextExercises = Array.isArray(args.exercises)
        ? args.exercises.slice(0, 12).map((rawEx, idx) => {
            const obj = (rawEx && typeof rawEx === 'object' ? rawEx : {}) as Record<
              string,
              unknown
            >;
            return {
              id: `ex_${Date.now()}_${idx}`,
              name:
                typeof obj.name === 'string' && obj.name.trim()
                  ? obj.name.trim().slice(0, 70)
                  : `Exercise ${idx + 1}`,
              sets: clampNumber(obj.sets, 1, maxSets, 3),
              reps: clampRepsString(obj.reps),
              restSeconds: clampNumber(obj.restSeconds, 15, 300, 75),
              notes: typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 100) : undefined,
            };
          })
        : target.exercises;

      const diffs: AtlasDiffLine[] = [];
      if (nextTitle !== target.title) {
        diffs.push({ kind: 'changed', label: 'Title', before: target.title, after: nextTitle });
      }
      if (nextDuration !== target.durationMinutes) {
        diffs.push({
          kind: 'changed',
          label: 'Duration',
          before: `${target.durationMinutes} min`,
          after: `${nextDuration} min`,
        });
      }
      if (nextExercises !== target.exercises) {
        diffs.push({
          kind: 'changed',
          label: 'Exercises',
          before: `${target.exercises.length} exercises`,
          after: `${nextExercises.length} exercises`,
        });
      }
      if (diffs.length === 0) {
        diffs.push({ kind: 'changed', label: 'Workout', before: target.title, after: nextTitle });
      }

      items.push({
        id: itemId,
        toolName: 'update_workout',
        summary: `Update workout "${target.title}"`,
        args: {
          workoutId: target.id,
          title: nextTitle,
          category: nextCategory,
          durationMinutes: nextDuration,
          difficulty: nextDifficulty,
          description:
            typeof args.description === 'string' && args.description.trim()
              ? args.description.trim()
              : target.description,
          exercises: nextExercises,
        },
        diffs,
        selected: true,
        editableKind: 'workout',
      });
      continue;
    }

    if (name === 'delete_workout') {
      const target =
        appSnapshot.customWorkouts.find((w) => w.id === args.workoutId) ??
        appSnapshot.customWorkouts.find(
          (w) =>
            typeof args.matchTitle === 'string' &&
            (w.title.toLowerCase() === args.matchTitle.trim().toLowerCase() ||
              w.title.toLowerCase().includes(args.matchTitle.trim().toLowerCase()))
        );
      if (!target) {
        errors.push({ id: call.id, name, error: 'Could not find that custom workout to delete.' });
        continue;
      }
      items.push({
        id: itemId,
        toolName: 'delete_workout',
        summary: `Delete workout "${target.title}"`,
        args: { workoutId: target.id, title: target.title },
        diffs: [{ kind: 'removed', label: 'Remove workout', before: target.title }],
        selected: true,
        destructiveTargets: [target.title],
      });
      continue;
    }

    // ------------------------------------------
    // 3. TRAINING SPLITS
    // ------------------------------------------
    if (name === 'set_active_split') {
      const matched = findSplitMatch(args.splitId, args.splitName, appSnapshot.customSplits);
      if (!matched) {
        errors.push({
          id: call.id,
          name,
          error: `Could not find a matching split. Available splits include Full-Body Split, Upper / Lower, Push / Pull / Legs (1x), PHUL, Push / Pull / Legs (2x).`,
        });
        continue;
      }
      if (isRestrictedHealth && matched.daysPerWeek > 5) {
        errors.push({
          id: call.id,
          name,
          error: `${matched.name} (${matched.daysPerWeek} days/week) exceeds the 5-day volume limit for under-18 or Health caution mode.`,
        });
        continue;
      }

      const prevSplit = findSplitMatch(appSnapshot.activeSplitId, undefined, appSnapshot.customSplits);
      const chosenWeekdays = Array.isArray(args.chosenWeekdays)
        ? args.chosenWeekdays.filter((w): w is WeekdayId => VALID_WEEKDAYS.includes(w as WeekdayId))
        : undefined;

      items.push({
        id: itemId,
        toolName: 'set_active_split',
        summary: `Switch split to ${matched.name}`,
        args: {
          splitId: matched.id,
          splitName: matched.name,
          ...(chosenWeekdays && chosenWeekdays.length === matched.daysPerWeek
            ? { chosenWeekdays }
            : {}),
        },
        diffs: [
          {
            kind: 'changed',
            label: 'Active split',
            before: prevSplit ? prevSplit.name : 'None',
            after: `${matched.name} (${matched.daysPerWeek} days/week)`,
          },
        ],
        selected: true,
      });
      continue;
    }

    if (name === 'create_custom_split') {
      const splitName = typeof args.name === 'string' ? args.name.trim().slice(0, 60) : '';
      const daysPerWeek = clampNumber(args.daysPerWeek, 1, 7, 4);
      const rawDays = Array.isArray(args.days) ? args.days : [];
      const trainingDaysInput = rawDays.filter(
        (d) => d && typeof d === 'object' && !(d as { isRest?: boolean }).isRest
      );
      const restDaysCount = 7 - trainingDaysInput.length;

      if (daysPerWeek >= 7 || trainingDaysInput.length >= 7 || restDaysCount < 1) {
        errors.push({
          id: call.id,
          name,
          error: 'Every split must include at least 1 rest day per week for recovery (max 6 training days).',
        });
        continue;
      }

      if (isRestrictedHealth && (daysPerWeek > 5 || trainingDaysInput.length > 5)) {
        errors.push({
          id: call.id,
          name,
          error: 'Training splits are capped at 5 days/week for under-18 or Health caution mode.',
        });
        continue;
      }

      if (!splitName) {
        errors.push({ id: call.id, name, error: 'Custom split name cannot be empty.' });
        continue;
      }

      const dayMap = new Map<WeekdayId, Record<string, unknown>>();
      for (const d of rawDays) {
        if (d && typeof d === 'object') {
          const rec = d as Record<string, unknown>;
          if (VALID_WEEKDAYS.includes(rec.weekday as WeekdayId)) {
            dayMap.set(rec.weekday as WeekdayId, rec);
          }
        }
      }

      const schedule = VALID_WEEKDAYS.map((wd) => {
        const entry = dayMap.get(wd);
        const isRest = entry ? Boolean(entry.isRest) : true;
        if (isRest) {
          return {
            weekday: wd,
            isRest: true,
            session: null,
            recoveryTip: 'Light steps, hydration, and 7.5+ hours of sleep.',
          };
        }
        const sName =
          typeof entry?.sessionName === 'string' && entry.sessionName.trim()
            ? entry.sessionName.trim().slice(0, 50)
            : 'Training Session';
        const style: RepSchemeStyle = VALID_STYLES.includes(entry?.style as RepSchemeStyle)
          ? (entry?.style as RepSchemeStyle)
          : 'hypertrophy';
        const muscles = Array.isArray(entry?.muscleGroups)
          ? entry.muscleGroups.filter((m): m is MuscleGroup =>
              VALID_MUSCLE_GROUPS.includes(m as MuscleGroup)
            )
          : [];
        return {
          weekday: wd,
          isRest: false,
          session: {
            id: `cs_${wd}_${Date.now()}`,
            name: sName,
            style,
            muscleGroups: muscles.length > 0 ? muscles : (['chest', 'back', 'quads'] as MuscleGroup[]),
          },
        };
      });

      const actualTrainCount = schedule.filter((d) => !d.isRest).length;
      if (actualTrainCount === 0) {
        errors.push({ id: call.id, name, error: 'Include at least 1 training day.' });
        continue;
      }

      items.push({
        id: itemId,
        toolName: 'create_custom_split',
        summary: `Create custom split "${splitName}"`,
        args: {
          name: splitName,
          daysPerWeek: actualTrainCount,
          description:
            typeof args.description === 'string' && args.description.trim()
              ? args.description.trim().slice(0, 140)
              : `Custom ${actualTrainCount}-day split created with Atlas.`,
          suits:
            typeof args.suits === 'string' && args.suits.trim()
              ? args.suits.trim().slice(0, 120)
              : `Tailored for ${profile.goal.replace(/_/g, ' ')}.`,
          activateNow: args.activateNow !== false,
          schedule,
        },
        diffs: [
          {
            kind: 'added',
            label: 'Custom split',
            after: `${splitName} (${actualTrainCount} days/week)`,
          },
          ...schedule
            .filter((d) => !d.isRest && d.session)
            .map((d) => ({
              kind: 'added' as const,
              label: d.weekday.toUpperCase(),
              after: d.session!.name,
            })),
        ],
        selected: true,
      });
      continue;
    }

    if (name === 'update_custom_split') {
      const action = String(args.action || 'swap_exercise');
      const targetSplitIdArg = args.splitId ?? appSnapshot.focusedSplitId ?? appSnapshot.activeSplitId;
      const activeSplit = findSplitMatch(
        targetSplitIdArg,
        args.splitName,
        appSnapshot.customSplits
      );

      if (!activeSplit) {
        errors.push({
          id: call.id,
          name,
          error: 'No active or matching split found to update.',
        });
        continue;
      }

      const scheduleContext =
        appSnapshot.focusedSplitId &&
        (appSnapshot.focusedSplitId === activeSplit.id ||
          appSnapshot.focusedSplitId === (activeSplit as { baseSplitId?: string }).baseSplitId) &&
        appSnapshot.focusedSplitSchedule &&
        appSnapshot.focusedSplitSchedule.length > 0
          ? appSnapshot.focusedSplitSchedule
          : appSnapshot.activeSplitSchedule ?? [];

      if (action === 'edit_split_sessions') {
        const rawDays = Array.isArray(args.days) ? args.days : [];
        if (rawDays.length === 0) {
          errors.push({
            id: call.id,
            name,
            error: 'Provide the updated schedule days and exercises for the split.',
          });
          continue;
        }

        const dayMap = new Map<WeekdayId, Record<string, unknown>>();
        for (const d of rawDays) {
          if (d && typeof d === 'object') {
            const rec = d as Record<string, unknown>;
            if (VALID_WEEKDAYS.includes(rec.weekday as WeekdayId)) {
              dayMap.set(rec.weekday as WeekdayId, rec);
            }
          }
        }

        const warnings: string[] = [];
        const maxSets = isRestrictedHealth ? 4 : 8;
        let zeroExerciseError: string | null = null;

        const nextSchedule = VALID_WEEKDAYS.map((wd) => {
          const entry = dayMap.get(wd);
          const existingDay = activeSplit.schedule.find((d) => d.weekday === wd);
          if (!entry) {
            return existingDay ?? {
              weekday: wd,
              isRest: true,
              session: null,
              recoveryTip: 'Light walk, hydration, and 7.5+ hours of sleep.',
            };
          }

          if (Boolean(entry.isRest)) {
            return {
              weekday: wd,
              isRest: true,
              session: null,
              recoveryTip: 'Light walk, hydration, and 7.5+ hours of sleep.',
            };
          }

          const sName =
            typeof entry.sessionName === 'string' && entry.sessionName.trim()
              ? entry.sessionName.trim().slice(0, 50)
              : existingDay?.session?.name ?? 'Training Session';
          const style: RepSchemeStyle = VALID_STYLES.includes(entry.style as RepSchemeStyle)
            ? (entry.style as RepSchemeStyle)
            : existingDay?.session?.style ?? 'hypertrophy';
          const rawExercises = Array.isArray(entry.exercises) ? entry.exercises : [];

          if (rawExercises.length === 0) {
            zeroExerciseError = `${sName} (${wd.toUpperCase()}) must include at least 1 exercise.`;
          }

          const resolvedSpecs = rawExercises.slice(0, 12).map((rawEx, exIdx) => {
            const obj = (rawEx && typeof rawEx === 'object' ? rawEx : {}) as Record<string, unknown>;
            const reqQuery =
              (typeof obj.exerciseId === 'string' && obj.exerciseId.trim()) ||
              (typeof obj.exerciseName === 'string' && obj.exerciseName.trim()) ||
              '';
            let matched = reqQuery ? findExerciseByQuery(reqQuery) : undefined;
            if (!matched) {
              matched = EXERCISE_LIBRARY[exIdx % EXERCISE_LIBRARY.length];
            } else {
              const eqMismatch = !eqSet.has(matched.equipment);
              const injMismatch = Boolean(
                matched.injuryTags && matched.injuryTags.some((t) => injuryTags.has(t))
              );
              if (eqMismatch || injMismatch) {
                const safeAlt = findSafeReplacement(
                  matched,
                  profile.equipment,
                  profile.injuriesOrLimits
                );
                if (safeAlt) {
                  warnings.push(
                    `Swapped ${matched.name} for ${safeAlt.name} to match your ${profile.equipment.replace(/_/g, ' ')}.`
                  );
                  matched = safeAlt;
                }
              }
            }

            return {
              exerciseId: matched.id,
              sets: clampNumber(obj.sets, 1, maxSets, 3),
              reps: clampRepsString(obj.reps),
              restSeconds: clampNumber(obj.restSeconds, 15, 300, 75),
              editedByAtlas: true,
            };
          });

          const rawMuscles = Array.isArray(entry.muscleGroups)
            ? entry.muscleGroups.filter((m): m is MuscleGroup =>
                VALID_MUSCLE_GROUPS.includes(m as MuscleGroup)
              )
            : [];
          const derivedMuscles = Array.from(
            new Set(
              resolvedSpecs
                .map((sp) => EXERCISE_LIBRARY.find((e) => e.id === sp.exerciseId)?.primaryMuscle)
                .filter((m): m is MuscleGroup => Boolean(m))
            )
          );
          const finalMuscles =
            rawMuscles.length > 0
              ? rawMuscles
              : derivedMuscles.length > 0
              ? derivedMuscles
              : existingDay?.session?.muscleGroups ?? (['chest', 'back', 'quads'] as MuscleGroup[]);

          return {
            weekday: wd,
            isRest: false,
            session: {
              id: existingDay?.session?.id ?? `cs_${wd}_${Date.now()}`,
              name: sName,
              style,
              muscleGroups: finalMuscles,
              customExercises: resolvedSpecs,
              editedByAtlas: true,
            },
          };
        });

        if (zeroExerciseError) {
          errors.push({ id: call.id, name, error: zeroExerciseError });
          continue;
        }

        const trainDaysCount = nextSchedule.filter((d) => !d.isRest && d.session).length;
        if (trainDaysCount === 0 || trainDaysCount >= 7) {
          errors.push({
            id: call.id,
            name,
            error: 'Keep 1 to 6 training days per week with at least 1 rest day.',
          });
          continue;
        }
        if (isRestrictedHealth && trainDaysCount > 5) {
          errors.push({
            id: call.id,
            name,
            error: 'Training splits are capped at 5 days/week for under-18 or Health caution mode.',
          });
          continue;
        }

        // Build clean Before -> After diff lines comparing old vs new schedule
        const diffs: AtlasDiffLine[] = [];
        for (const nextDay of nextSchedule) {
          const prevCtx = scheduleContext.find((d) => d.weekday === nextDay.weekday);
          const prevDay = activeSplit.schedule.find((d) => d.weekday === nextDay.weekday);
          const prevName = prevCtx
            ? prevCtx.isRest
              ? 'Rest'
              : `${prevCtx.sessionName} (${prevCtx.exercises.length} ex)`
            : prevDay && !prevDay.isRest && prevDay.session
            ? prevDay.session.name
            : 'Rest';

          const nextExNames = (nextDay.session?.customExercises ?? [])
            .map((sp) => {
              const ex = EXERCISE_LIBRARY.find((e) => e.id === sp.exerciseId);
              return `${ex?.name ?? sp.exerciseId} ${sp.sets}×${sp.reps}`;
            })
            .join(', ');

          const nextLabel = nextDay.isRest || !nextDay.session
            ? 'Rest'
            : `${nextDay.session.name}: ${nextExNames}`;

          const wdLabel = nextDay.weekday.toUpperCase();
          if (nextDay.isRest && prevName !== 'Rest') {
            diffs.push({ kind: 'removed', label: wdLabel, before: prevName });
          } else if (!nextDay.isRest && prevName === 'Rest') {
            diffs.push({ kind: 'added', label: wdLabel, after: nextLabel });
          } else if (!nextDay.isRest) {
            const prevSummary = prevCtx && !prevCtx.isRest
              ? `${prevCtx.sessionName}: ${prevCtx.exercises.map((e) => e.name).join(', ')}`
              : prevName;
            if (prevSummary !== nextLabel) {
              diffs.push({
                kind: 'changed',
                label: wdLabel,
                before: prevSummary,
                after: nextLabel,
              });
            }
          }
        }

        if (diffs.length === 0) {
          diffs.push({
            kind: 'changed',
            label: 'Split',
            before: activeSplit.name,
            after: `${activeSplit.name} (${trainDaysCount} days)`,
          });
        }

        const summaryTitle =
          typeof args.summaryTitle === 'string' && args.summaryTitle.trim()
            ? args.summaryTitle.trim().slice(0, 60)
            : `Update ${activeSplit.name}`;

        items.push({
          id: itemId,
          toolName: 'update_custom_split',
          summary: summaryTitle,
          args: {
            action: 'edit_split_sessions',
            splitId: activeSplit.id,
            newSplitName:
              typeof args.newSplitName === 'string' && args.newSplitName.trim()
                ? args.newSplitName.trim().slice(0, 60)
                : activeSplit.name,
            daysPerWeek: trainDaysCount,
            schedule: nextSchedule,
          },
          diffs,
          selected: true,
          editableKind: 'split',
          warnings: warnings.length > 0 ? Array.from(new Set(warnings)) : undefined,
        });
        continue;
      }

      if (action === 'swap_exercise') {
        const targetDayStr = typeof args.targetDay === 'string' ? args.targetDay.trim().toLowerCase() : '';
        const targetExStr =
          typeof args.targetExerciseName === 'string' ? args.targetExerciseName.trim() : '';
        const newExStr =
          typeof args.newExerciseName === 'string' ? args.newExerciseName.trim() : '';

        if (!newExStr) {
          errors.push({ id: call.id, name, error: 'Specify the replacement exercise name.' });
          continue;
        }

        const newExercise = findExerciseByQuery(newExStr);
        if (!newExercise) {
          errors.push({
            id: call.id,
            name,
            error: `Could not find exercise "${newExStr}" in the exercise library.`,
          });
          continue;
        }

        const scheduleList = scheduleContext;
        const dayCandidates = scheduleList.filter((d) => !d.isRest);
        const matchedDay =
          dayCandidates.find(
            (d) =>
              d.weekday === targetDayStr ||
              d.sessionName.toLowerCase() === targetDayStr ||
              d.sessionName.toLowerCase().includes(targetDayStr.replace(/\s*day\b/i, '').trim())
          ) ??
          dayCandidates.find((d) =>
            d.exercises.some((ex) =>
              ex.name.toLowerCase().includes(targetExStr.toLowerCase().replace(/s$/, ''))
            )
          ) ??
          dayCandidates.find((d) => /leg|lower/i.test(d.sessionName) && /leg|lower/i.test(targetDayStr));

        if (!matchedDay) {
          errors.push({
            id: call.id,
            name,
            error: `Could not find a matching training day (${targetDayStr || 'specified day'}) in ${activeSplit.name}.`,
          });
          continue;
        }

        const normTarget = targetExStr.toLowerCase().replace(/squats\b/g, 'squat').trim();
        let exMatch = matchedDay.exercises.find(
          (ex) =>
            ex.name.toLowerCase() === normTarget ||
            ex.name.toLowerCase().includes(normTarget) ||
            (normTarget && normTarget.includes(ex.name.toLowerCase()))
        );
        if (!exMatch && normTarget.includes('squat')) {
          exMatch = matchedDay.exercises.find((ex) => /squat|lunge/i.test(ex.name));
        }
        if (!exMatch && matchedDay.exercises.length > 0) {
          exMatch = matchedDay.exercises[0];
        }

        if (!exMatch) {
          errors.push({
            id: call.id,
            name,
            error: `Could not find "${targetExStr}" on ${matchedDay.sessionName}.`,
          });
          continue;
        }

        const warnings: string[] = [];
        if (!eqSet.has(newExercise.equipment)) {
          warnings.push(
            `${newExercise.name} uses ${newExercise.equipment} equipment, while your profile is set to ${profile.equipment.replace(/_/g, ' ')}. Tap Apply if you have access, or ask for a ${profile.equipment.replace(/_/g, ' ')} alternative.`
          );
        }
        if (newExercise.injuryTags && newExercise.injuryTags.some((t) => injuryTags.has(t))) {
          warnings.push(
            `${newExercise.name} may load areas noted in your limits ("${profile.injuriesOrLimits}"). Confirm only if pain-free.`
          );
        }

        items.push({
          id: itemId,
          toolName: 'update_custom_split',
          summary: `Swap ${exMatch.name} for ${newExercise.name} on ${matchedDay.sessionName}`,
          args: {
            action: 'swap_exercise',
            splitId: activeSplit.id,
            sessionId: matchedDay.sessionId,
            sessionName: matchedDay.sessionName,
            weekday: matchedDay.weekday,
            exerciseIndex: exMatch.index,
            oldExerciseName: exMatch.name,
            newExerciseId: newExercise.id,
            newExerciseName: newExercise.name,
          },
          diffs: [
            {
              kind: 'changed',
              label: `${matchedDay.sessionName} (${matchedDay.weekday.toUpperCase()})`,
              before: exMatch.name,
              after: newExercise.name,
            },
          ],
          selected: true,
          warnings: warnings.length > 0 ? warnings : undefined,
        });
        continue;
      }

      if (action === 'rename_split') {
        const nextName =
          typeof args.newSplitName === 'string' && args.newSplitName.trim()
            ? args.newSplitName.trim().slice(0, 60)
            : '';
        if (!nextName) {
          errors.push({ id: call.id, name, error: 'Provide the new split name.' });
          continue;
        }
        items.push({
          id: itemId,
          toolName: 'update_custom_split',
          summary: `Rename split to "${nextName}"`,
          args: {
            action: 'rename_split',
            splitId: activeSplit.id,
            oldName: activeSplit.name,
            newSplitName: nextName,
          },
          diffs: [
            {
              kind: 'changed',
              label: 'Split name',
              before: activeSplit.name,
              after: nextName,
            },
          ],
          selected: true,
        });
        continue;
      }

      // update_day
      const targetDayStr = typeof args.targetDay === 'string' ? args.targetDay.trim().toLowerCase() : '';
      const targetWd = VALID_WEEKDAYS.find((w) => w === targetDayStr);
      const dayInSplit =
        (targetWd ? activeSplit.schedule.find((d) => d.weekday === targetWd) : undefined) ??
        activeSplit.schedule.find(
          (d) =>
            !d.isRest &&
            d.session &&
            d.session.name.toLowerCase().includes(targetDayStr)
        );
      if (!dayInSplit || !dayInSplit.session) {
        errors.push({ id: call.id, name, error: 'Could not find that training day to update.' });
        continue;
      }

      const nextSessionName =
        typeof args.sessionName === 'string' && args.sessionName.trim()
          ? args.sessionName.trim().slice(0, 50)
          : dayInSplit.session.name;
      const nextMuscles = Array.isArray(args.muscleGroups)
        ? args.muscleGroups.filter((m): m is MuscleGroup =>
            VALID_MUSCLE_GROUPS.includes(m as MuscleGroup)
          )
        : dayInSplit.session.muscleGroups;

      items.push({
        id: itemId,
        toolName: 'update_custom_split',
        summary: `Update ${dayInSplit.weekday.toUpperCase()} session`,
        args: {
          action: 'update_day',
          splitId: activeSplit.id,
          weekday: dayInSplit.weekday,
          sessionName: nextSessionName,
          muscleGroups: nextMuscles.length > 0 ? nextMuscles : dayInSplit.session.muscleGroups,
        },
        diffs: [
          {
            kind: 'changed',
            label: `${dayInSplit.weekday.toUpperCase()} session`,
            before: dayInSplit.session.name,
            after: nextSessionName,
          },
        ],
        selected: true,
      });
      continue;
    }

    if (name === 'move_training_day') {
      const fromWd = args.fromWeekday as WeekdayId;
      const toWd = args.toWeekday as WeekdayId;
      if (!VALID_WEEKDAYS.includes(fromWd) || !VALID_WEEKDAYS.includes(toWd) || fromWd === toWd) {
        errors.push({
          id: call.id,
          name,
          error: 'Pick two different weekdays (mon to sun) to move the session.',
        });
        continue;
      }
      const dayInfo = appSnapshot.activeSplitSchedule?.find((d) => d.weekday === fromWd);
      if (!dayInfo || dayInfo.isRest) {
        errors.push({
          id: call.id,
          name,
          error: `${fromWd.toUpperCase()} is currently a rest day, so there is no session to move.`,
        });
        continue;
      }
      items.push({
        id: itemId,
        toolName: 'move_training_day',
        summary: `Move ${dayInfo.sessionName} from ${fromWd.toUpperCase()} to ${toWd.toUpperCase()}`,
        args: {
          fromWeekday: fromWd,
          toWeekday: toWd,
          sessionId: dayInfo.sessionId,
          sessionName: dayInfo.sessionName,
        },
        diffs: [
          {
            kind: 'changed',
            label: dayInfo.sessionName,
            before: fromWd.toUpperCase(),
            after: toWd.toUpperCase(),
          },
        ],
        selected: true,
      });
      continue;
    }

    if (name === 'regenerate_plan') {
      const nextGoal = VALID_GOALS.includes(args.goal as FitnessGoal)
        ? (args.goal as FitnessGoal)
        : profile.goal;
      const nextDays =
        args.daysPerWeek !== undefined
          ? clampNumber(args.daysPerWeek, 1, 7, profile.daysPerWeek)
          : profile.daysPerWeek;
      if (nextDays >= 7) {
        errors.push({
          id: call.id,
          name,
          error: 'You need at least 1 rest day per week for recovery (max 6 training days).',
        });
        continue;
      }
      if (isRestrictedHealth && (nextGoal === 'lose_fat' || nextDays > 5)) {
        errors.push({
          id: call.id,
          name,
          error:
            'Fat-loss goals and >5 training days/week are blocked for under-18 or Health caution mode.',
        });
        continue;
      }
      const nextEq = VALID_EQUIPMENT.includes(args.equipment as EquipmentAccess)
        ? (args.equipment as EquipmentAccess)
        : profile.equipment;
      const includeHabits = Boolean(args.includeHabits);
      const prevSplit = findSplitMatch(appSnapshot.activeSplitId, undefined, appSnapshot.customSplits);

      items.push({
        id: itemId,
        toolName: 'regenerate_plan',
        summary: 'Regenerate training plan',
        args: {
          goal: nextGoal,
          daysPerWeek: nextDays,
          equipment: nextEq,
          injuriesOrLimits:
            typeof args.injuriesOrLimits === 'string'
              ? args.injuriesOrLimits.trim().slice(0, 140)
              : profile.injuriesOrLimits,
          includeHabits,
        },
        diffs: [
          {
            kind: 'changed',
            label: 'Weekly plan',
            before: `${prevSplit?.name ?? 'Current plan'} (${profile.daysPerWeek}d/wk)`,
            after: `Tailored ${nextDays}d/wk ${nextGoal.replace(/_/g, ' ')} plan${
              includeHabits ? ' + habit refresh' : ''
            }`,
          },
        ],
        selected: true,
      });
      continue;
    }

    // ------------------------------------------
    // 4. PROFILE & SETTINGS
    // ------------------------------------------
    if (name === 'update_profile') {
      // Explicitly block ageRange / healthCaution even if smuggled in args
      if ('ageRange' in args || 'isMinor' in args || 'healthCaution' in args) {
        errors.push({
          id: call.id,
          name,
          error: 'Age range, minor status, and health caution flags cannot be edited by Atlas.',
        });
        continue;
      }

      const patch: Record<string, unknown> = {};
      const diffs: AtlasDiffLine[] = [];

      if (typeof args.name === 'string' && args.name.trim()) {
        const nextName = args.name.trim().slice(0, 40);
        if (nextName !== profile.name) {
          patch.name = nextName;
          diffs.push({ kind: 'changed', label: 'Name', before: profile.name, after: nextName });
        }
      }

      if (args.goal !== undefined) {
        if (!VALID_GOALS.includes(args.goal as FitnessGoal)) {
          errors.push({ id: call.id, name, error: `Invalid goal "${args.goal}".` });
          continue;
        }
        if (isRestrictedHealth && args.goal === 'lose_fat') {
          errors.push({
            id: call.id,
            name,
            error:
              'Weight-loss / fat-loss targets are blocked when under 18 or in Health caution mode.',
          });
          continue;
        }
        if (args.goal !== profile.goal) {
          patch.goal = args.goal;
          diffs.push({
            kind: 'changed',
            label: 'Goal',
            before: profile.goal.replace(/_/g, ' '),
            after: String(args.goal).replace(/_/g, ' '),
          });
        }
      }

      if (args.experience !== undefined && VALID_EXPERIENCE.includes(args.experience as ExperienceLevel)) {
        if (args.experience !== profile.experience) {
          patch.experience = args.experience;
          diffs.push({
            kind: 'changed',
            label: 'Experience',
            before: profile.experience,
            after: String(args.experience),
          });
        }
      }

      if (args.daysPerWeek !== undefined || args.weeklyWorkoutTarget !== undefined) {
        const rawDays = args.daysPerWeek ?? args.weeklyWorkoutTarget;
        const clamped = clampNumber(rawDays, 1, 7, profile.daysPerWeek);
        if (clamped >= 7) {
          errors.push({
            id: call.id,
            name,
            error: 'Training 7 intense days/week with zero rest is blocked. Pick 1 to 6 days so you keep a rest day.',
          });
          continue;
        }
        if (isRestrictedHealth && clamped > 5) {
          errors.push({
            id: call.id,
            name,
            error: 'Weekly training days are capped at 5 when under 18 or in Health caution mode.',
          });
          continue;
        }
        patch.daysPerWeek = clamped;
        patch.weeklyWorkoutTarget = clamped;
        diffs.push({
          kind: 'changed',
          label: 'Days per week',
          before: `${profile.daysPerWeek} days`,
          after: `${clamped} days`,
        });
      }

      if (args.equipment !== undefined && VALID_EQUIPMENT.includes(args.equipment as EquipmentAccess)) {
        if (args.equipment !== profile.equipment) {
          patch.equipment = args.equipment;
          diffs.push({
            kind: 'changed',
            label: 'Equipment',
            before: profile.equipment.replace(/_/g, ' '),
            after: String(args.equipment).replace(/_/g, ' '),
          });
        }
      }

      if (typeof args.injuriesOrLimits === 'string') {
        const nextInj = args.injuriesOrLimits.trim().slice(0, 140);
        patch.injuriesOrLimits = nextInj;
        diffs.push({
          kind: 'changed',
          label: 'Injuries / limits',
          before: profile.injuriesOrLimits || 'None',
          after: nextInj || 'None',
        });
      }

      if (args.sessionMinutes !== undefined) {
        const mins = clampNumber(args.sessionMinutes, 5, isRestrictedHealth ? 75 : 120, 35);
        patch.sessionMinutes = mins;
        diffs.push({
          kind: 'changed',
          label: 'Session length',
          before: profile.sessionMinutes ? `${profile.sessionMinutes} min` : 'Not set',
          after: `${mins} min`,
        });
      }

      if (typeof args.diet === 'string') {
        const dietText = args.diet.trim().slice(0, 100);
        if (isRestrictedHealth && containsWeightLossIntent(dietText)) {
          errors.push({
            id: call.id,
            name,
            error: 'Calorie-deficit or weight-loss diet targets are blocked when under 18 or in Health caution mode.',
          });
          continue;
        }
        patch.diet = dietText;
        diffs.push({
          kind: 'changed',
          label: 'Diet note',
          before: profile.diet || 'None',
          after: dietText || 'None',
        });
      }

      if (args.weightKg !== undefined || args.heightCm !== undefined || args.restingHr !== undefined) {
        const nextStats = { ...profile.bodyStats };
        if (args.weightKg !== undefined) {
          const w = clampNumber(args.weightKg, 30, 300, profile.bodyStats.weightKg);
          diffs.push({
            kind: 'changed',
            label: 'Weight',
            before: `${profile.bodyStats.weightKg} kg`,
            after: `${w} kg`,
          });
          nextStats.weightKg = w;
        }
        if (args.heightCm !== undefined) {
          const h = clampNumber(args.heightCm, 100, 250, profile.bodyStats.heightCm);
          diffs.push({
            kind: 'changed',
            label: 'Height',
            before: `${profile.bodyStats.heightCm} cm`,
            after: `${h} cm`,
          });
          nextStats.heightCm = h;
        }
        if (args.restingHr !== undefined) {
          const hr = clampNumber(args.restingHr, 35, 140, profile.bodyStats.restingHr ?? 60);
          diffs.push({
            kind: 'changed',
            label: 'Resting HR',
            before: profile.bodyStats.restingHr ? `${profile.bodyStats.restingHr} bpm` : 'Not set',
            after: `${hr} bpm`,
          });
          nextStats.restingHr = hr;
        }
        patch.bodyStats = nextStats;
      }

      if (diffs.length === 0) {
        errors.push({ id: call.id, name, error: 'No profile changes were detected.' });
        continue;
      }

      items.push({
        id: itemId,
        toolName: 'update_profile',
        summary: 'Update profile',
        args: patch,
        diffs,
        selected: true,
      });
      continue;
    }

    if (name === 'update_setting') {
      const settingsArgs: Record<string, unknown> = {};
      const diffs: AtlasDiffLine[] = [];

      if (VALID_UNITS.includes(args.units as UnitSystem) && args.units !== profile.units) {
        settingsArgs.units = args.units;
        diffs.push({
          kind: 'changed',
          label: 'Units',
          before: profile.units,
          after: String(args.units),
        });
      }
      if (
        VALID_PERSONALITIES.includes(args.atlasPersonality as AtlasPersonality) &&
        args.atlasPersonality !== profile.atlasPersonality
      ) {
        settingsArgs.atlasPersonality = args.atlasPersonality;
        diffs.push({
          kind: 'changed',
          label: 'Atlas tone',
          before: profile.atlasPersonality,
          after: String(args.atlasPersonality),
        });
      }
      if (typeof args.soundEffectsEnabled === 'boolean') {
        settingsArgs.soundEffectsEnabled = args.soundEffectsEnabled;
        diffs.push({
          kind: 'changed',
          label: 'Sound effects',
          before: appSnapshot.soundEffectsEnabled ? 'On' : 'Off',
          after: args.soundEffectsEnabled ? 'On' : 'Off',
        });
      }
      if (typeof args.reduceMotion === 'boolean') {
        settingsArgs.reduceMotion = args.reduceMotion;
        diffs.push({
          kind: 'changed',
          label: 'Reduce motion',
          before: appSnapshot.reduceMotion ? 'On' : 'Off',
          after: args.reduceMotion ? 'On' : 'Off',
        });
      }
      if (typeof args.remindersEnabled === 'boolean' || typeof args.levelUpAlerts === 'boolean') {
        errors.push({
          id: call.id,
          name,
          error: 'Local reminders have been removed from BRACE.',
        });
        continue;
      }

      if (diffs.length === 0) {
        errors.push({ id: call.id, name, error: 'Setting is already at that value.' });
        continue;
      }

      items.push({
        id: itemId,
        toolName: 'update_setting',
        summary: 'Update settings',
        args: settingsArgs,
        diffs,
        selected: true,
      });
      continue;
    }

    if (name === 'set_reminder_time') {
      errors.push({
        id: call.id,
        name,
        error: 'Local reminders have been removed from BRACE.',
      });
      continue;
    }

    // ------------------------------------------
    // 5. APP HELP & UNDO
    // ------------------------------------------
    if (name === 'open_screen') {
      const screen = String(args.screen || '') as TabId | Exclude<SubViewId, 'none'>;
      if (!VALID_SCREENS.includes(screen)) {
        errors.push({ id: call.id, name, error: `Unknown screen "${screen}".` });
        continue;
      }
      const section = typeof args.section === 'string' ? args.section : undefined;
      const splitId = typeof args.splitId === 'string' ? args.splitId : undefined;
      items.push({
        id: itemId,
        toolName: 'open_screen',
        summary: `Open ${screen.replace('_', ' ')}`,
        args: {
          screen,
          ...(section ? { section } : {}),
          ...(splitId ? { splitId } : {}),
        },
        diffs: [{ kind: 'changed', label: 'Screen', before: 'Atlas', after: screen.replace('_', ' ') }],
        selected: true,
      });
      continue;
    }

    if (name === 'clear_chat') {
      isDestructiveBulk = true;
      items.push({
        id: itemId,
        toolName: 'clear_chat',
        summary: 'Clear Atlas chat history',
        args: { confirm: true },
        diffs: [
          {
            kind: 'removed',
            label: 'Chat transcript',
            before: 'All messages in this Atlas conversation',
          },
        ],
        selected: true,
        destructiveTargets: ['All Atlas chat messages in this thread'],
      });
      continue;
    }

    if (name === 'undo_last_change') {
      items.push({
        id: itemId,
        toolName: 'undo_last_change',
        summary: 'Undo the last Atlas change',
        args: {
          targetChangeId: typeof args.targetChangeId === 'string' ? args.targetChangeId : undefined,
        },
        diffs: [
          {
            kind: 'changed',
            label: 'Revert',
            before: 'Current state',
            after: 'Previous state before last Atlas edit',
          },
        ],
        selected: true,
      });
      continue;
    }

    // ------------------------------------------
    // 6. MORNING CHECK-IN, 12-WEEK GOAL PLAN & WEEKLY REPORT
    // ------------------------------------------
    if (name === 'log_daily_checkin') {
      const validSleep: SleepQuality[] = ['poor', 'fair', 'good', 'great'];
      const validSoreness: SorenessLevel[] = ['none', 'mild', 'moderate', 'high'];
      const validModes: WorkoutAdjustmentMode[] = ['push', 'normal', 'lighter', 'recovery'];

      const sleepQuality: SleepQuality = validSleep.includes(args.sleepQuality as SleepQuality)
        ? (args.sleepQuality as SleepQuality)
        : 'good';
      const soreness: SorenessLevel = validSoreness.includes(args.soreness as SorenessLevel)
        ? (args.soreness as SorenessLevel)
        : 'mild';
      const rawHours =
        typeof args.sleepHours === 'number' && Number.isFinite(args.sleepHours)
          ? Math.round(Math.min(14, Math.max(2, args.sleepHours)) * 2) / 2
          : DEFAULT_SLEEP_HOURS_BY_QUALITY[sleepQuality];
      const overrideMode = validModes.includes(args.adjustmentMode as WorkoutAdjustmentMode)
        ? (args.adjustmentMode as WorkoutAdjustmentMode)
        : undefined;
      const notes =
        typeof args.notes === 'string' && args.notes.trim()
          ? args.notes.trim().slice(0, 160)
          : undefined;

      const weekdayIds: WeekdayId[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
      const todayWd = weekdayIds[new Date().getDay()];
      const todaySlot = appSnapshot.activeSplitSchedule?.find((d) => d.weekday === todayWd);
      const todaySessionName =
        todaySlot && !todaySlot.isRest && todaySlot.sessionName
          ? todaySlot.sessionName
          : "today's workout";

      const adjustment = computeDailyWorkoutAdjustment({
        sleepQuality,
        sleepHours: rawHours,
        soreness,
        personality: profile.atlasPersonality,
        todaySessionName,
        isRestDay: Boolean(todaySlot?.isRest),
        overrideMode,
      });

      const diffs: AtlasDiffLine[] = [
        {
          kind: 'added',
          label: 'Sleep',
          after: `${SLEEP_QUALITY_LABELS[sleepQuality]} (${rawHours}h)`,
        },
        {
          kind: 'added',
          label: 'Soreness',
          after: SORENESS_LEVEL_LABELS[soreness],
        },
        {
          kind: 'changed',
          label: "Today's workout",
          before: todaySessionName,
          after: adjustment.headline,
        },
      ];

      items.push({
        id: itemId,
        toolName: 'log_daily_checkin',
        summary: "Save morning check-in & adjust today's workout",
        args: {
          sleepQuality,
          sleepHours: rawHours,
          soreness,
          ...(notes ? { notes } : {}),
          adjustment,
        },
        diffs,
        selected: true,
      });
      continue;
    }

    if (name === 'create_goal_plan') {
      const validCategories: GoalPlanCategory[] = [
        'weight_loss',
        'muscle_gain',
        'strength',
        'endurance',
        'consistency',
      ];
      const category: GoalPlanCategory = validCategories.includes(
        args.category as GoalPlanCategory
      )
        ? (args.category as GoalPlanCategory)
        : 'consistency';
      const title =
        typeof args.title === 'string' && args.title.trim()
          ? args.title.trim().slice(0, 80)
          : '12-Week Training Plan';

      const rawDelta =
        typeof args.targetWeightDeltaKg === 'number' && Number.isFinite(args.targetWeightDeltaKg)
          ? Math.round(Math.min(12, Math.max(-12, args.targetWeightDeltaKg)) * 10) / 10
          : undefined;

      if (
        isRestrictedHealth &&
        (category === 'weight_loss' ||
          (rawDelta !== undefined && rawDelta < 0) ||
          containsWeightLossIntent(title) ||
          containsWeightLossIntent(latestUserMessage))
      ) {
        errors.push({
          id: call.id,
          name,
          error:
            'Weight-loss and fat-loss goal plans are blocked when under 18 or in Health caution mode. Try a strength or consistency plan instead.',
        });
        continue;
      }

      const startWeightKg =
        rawDelta !== undefined && Math.abs(rawDelta) >= 0.2
          ? profile.bodyStats.weightKg
          : undefined;
      const checkpointNotes = Array.isArray(args.checkpointNotes)
        ? args.checkpointNotes.filter((n): n is string => typeof n === 'string')
        : [];
      const weeklyTargetSummary =
        typeof args.weeklyTargetSummary === 'string' && args.weeklyTargetSummary.trim()
          ? args.weeklyTargetSummary.trim().slice(0, 140)
          : undefined;

      const plan = buildTwelveWeekGoalPlan({
        title,
        category,
        startWeightKg,
        targetWeightDeltaKg: rawDelta,
        weeklyTargetSummary,
        checkpointNotes,
        startDateKey: getLocalDateKey(),
        units: profile.units,
      });

      const warnings: string[] = [];
      if (rawDelta !== undefined && rawDelta < -9) {
        warnings.push(
          'Losing more than 9 kg in 12 weeks can cut into muscle and recovery—keep protein high and pace steady.'
        );
      }

      const diffs: AtlasDiffLine[] = [
        { kind: 'added', label: '12-Week Goal', after: plan.title },
        ...(plan.startWeightKg !== undefined && plan.targetWeightKg !== undefined
          ? [
              {
                kind: 'changed' as const,
                label: 'Target weight',
                before: formatWeightDisplay(plan.startWeightKg, profile.units),
                after: formatWeightDisplay(plan.targetWeightKg, profile.units),
              },
            ]
          : []),
        { kind: 'added', label: 'Weekly pace', after: plan.weeklyTargetSummary },
        ...plan.checkpoints.map((cp) => ({
          kind: 'added' as const,
          label: `Week ${cp.weekNumber}`,
          after: cp.targetMetricLabel,
        })),
      ];

      items.push({
        id: itemId,
        toolName: 'create_goal_plan',
        summary: `Start 12-week plan "${plan.title}"`,
        args: { plan },
        diffs,
        selected: true,
        warnings: warnings.length > 0 ? warnings : undefined,
      });
      continue;
    }

    if (name === 'save_weekly_report') {
      const summary =
        typeof args.summary === 'string' ? args.summary.trim().slice(0, 400) : '';
      const nextWeekFocus =
        typeof args.nextWeekFocus === 'string' ? args.nextWeekFocus.trim().slice(0, 180) : '';
      if (!summary || !nextWeekFocus) {
        errors.push({
          id: call.id,
          name,
          error: 'Weekly report must include a summary and Next Week Focus.',
        });
        continue;
      }

      const plateaus = Array.isArray(args.plateaus)
        ? args.plateaus
            .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
            .map((p) => p.trim().slice(0, 160))
            .slice(0, 5)
        : [];
      const wins = Array.isArray(args.wins)
        ? args.wins
            .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
            .map((w) => w.trim().slice(0, 160))
            .slice(0, 5)
        : [];
      const suggestedAdjustment =
        typeof args.suggestedAdjustment === 'string' && args.suggestedAdjustment.trim()
          ? args.suggestedAdjustment.trim().slice(0, 180)
          : undefined;

      const diffs: AtlasDiffLine[] = [
        { kind: 'added', label: 'Summary', after: summary },
        ...(plateaus.length > 0
          ? [{ kind: 'added' as const, label: 'Plateaus spotted', after: plateaus.join(' · ') }]
          : []),
        { kind: 'added', label: "Next week's focus", after: nextWeekFocus },
      ];

      items.push({
        id: itemId,
        toolName: 'save_weekly_report',
        summary: "Save weekly report & next week's focus",
        args: {
          summary,
          plateaus,
          wins,
          nextWeekFocus,
          ...(suggestedAdjustment ? { suggestedAdjustment } : {}),
        },
        diffs,
        selected: true,
      });
      continue;
    }
  }

  if (items.length === 0) {
    return {
      ok: false,
      shouldRetryWithModel: errors.length > 0,
      toolErrorDetails: errors,
      rejectionReason: errors[0]?.error || 'Could not validate the requested change.',
    };
  }

  const SINGLETON_TOOLS = new Set<AtlasToolName>([
    'log_daily_checkin',
    'create_goal_plan',
    'save_weekly_report',
    'clear_chat',
    'undo_last_change',
  ]);
  const seenSingleton = new Set<AtlasToolName>();
  const seenExact = new Set<string>();
  const dedupedItems: AtlasProposalItem[] = [];

  for (const item of items) {
    if (SINGLETON_TOOLS.has(item.toolName)) {
      if (seenSingleton.has(item.toolName)) continue;
      seenSingleton.add(item.toolName);
    }
    const signature = `${item.toolName}::${JSON.stringify(item.args)}`;
    if (seenExact.has(signature)) continue;
    seenExact.add(signature);
    dedupedItems.push(item);
  }

  // Multiple deletes or deleteAll => strong destructive confirmation
  const totalDeleteCount = dedupedItems.reduce(
    (acc, it) => acc + (it.destructiveTargets ? it.destructiveTargets.length : 0),
    0
  );
  if (totalDeleteCount >= 2) {
    isDestructiveBulk = true;
  }

  const allWarnings = Array.from(
    new Set(dedupedItems.flatMap((it) => it.warnings ?? []))
  );

  const title =
    dedupedItems.length === 1
      ? dedupedItems[0].summary
      : `Review ${dedupedItems.length} Atlas changes`;

  return {
    ok: true,
    proposalCard: {
      id: `card_${Date.now()}`,
      title,
      items: dedupedItems,
      status: 'pending',
      isDestructiveBulk,
      warnings: allWarnings.length > 0 ? allWarnings : undefined,
    },
  };
}
