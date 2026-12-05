import { Type, type FunctionDeclaration } from '@google/genai';
import type { AtlasToolName } from '../types/brace';

export const ALLOWED_ATLAS_TOOL_NAMES: readonly AtlasToolName[] = [
  'add_habit',
  'update_habit',
  'pause_habit',
  'resume_habit',
  'delete_habit',
  'create_workout',
  'update_workout',
  'delete_workout',
  'set_active_split',
  'create_custom_split',
  'update_custom_split',
  'move_training_day',
  'regenerate_plan',
  'update_profile',
  'update_setting',
  'open_screen',
  'clear_chat',
  'undo_last_change',
  'log_daily_checkin',
  'create_goal_plan',
  'save_weekly_report',
];

const HABIT_CATEGORIES = [
  'Health & Fitness',
  'Strength',
  'Cardio',
  'Mobility',
  'Nutrition',
  'Recovery',
];

const HABIT_DIFFICULTIES = ['easy', 'medium', 'hard'];
const WORKOUT_CATEGORIES = ['Strength', 'Cardio', 'Mobility', 'HIIT', 'Home'];
const EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced'];
const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const FITNESS_GOALS = [
  'build_muscle',
  'lose_fat',
  'improve_endurance',
  'mobility_recovery',
  'general_consistency',
];
const EQUIPMENT_ACCESS = ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'];
const MUSCLE_GROUPS = [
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

export const ATLAS_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  // ==========================================
  // HABITS
  // ==========================================
  {
    name: 'add_habit',
    description:
      'Propose adding a new daily habit when the user explicitly asks to add or create a habit.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Clear short habit title (2 to 60 chars).' },
        category: { type: Type.STRING, enum: HABIT_CATEGORIES },
        difficulty: { type: Type.STRING, enum: HABIT_DIFFICULTIES },
        trigger: {
          type: Type.STRING,
          description: 'When or after what cue the user does it (e.g. "after lunch").',
        },
      },
      required: ['title', 'category', 'difficulty', 'trigger'],
    },
  },
  {
    name: 'update_habit',
    description: 'Propose editing an existing habit title, category, difficulty, or trigger.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitId: { type: Type.STRING, description: 'Exact ID of the habit if known.' },
        matchTitle: {
          type: Type.STRING,
          description: 'Current habit title to match if habitId is not provided.',
        },
        title: { type: Type.STRING },
        category: { type: Type.STRING, enum: HABIT_CATEGORIES },
        difficulty: { type: Type.STRING, enum: HABIT_DIFFICULTIES },
        trigger: { type: Type.STRING },
      },
    },
  },
  {
    name: 'pause_habit',
    description: 'Temporarily pause an active habit without deleting it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitId: { type: Type.STRING },
        matchTitle: { type: Type.STRING },
      },
    },
  },
  {
    name: 'resume_habit',
    description: 'Resume a paused habit back into daily active habits.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitId: { type: Type.STRING },
        matchTitle: { type: Type.STRING },
      },
    },
  },
  {
    name: 'delete_habit',
    description:
      'Propose deleting a habit (or all habits ONLY if the user explicitly requested deleting all habits).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitId: { type: Type.STRING },
        matchTitle: { type: Type.STRING },
        deleteAll: {
          type: Type.BOOLEAN,
          description: 'Set true ONLY when user explicitly says delete all my habits.',
        },
      },
    },
  },

  // ==========================================
  // WORKOUTS & SPLITS
  // ==========================================
  {
    name: 'create_workout',
    description:
      'Propose creating a custom standalone workout matching the user equipment and limits.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        category: { type: Type.STRING, enum: WORKOUT_CATEGORIES },
        durationMinutes: { type: Type.INTEGER, description: 'Duration in minutes (5 to 180).' },
        difficulty: { type: Type.STRING, enum: EXPERIENCE_LEVELS },
        description: { type: Type.STRING },
        warmup: { type: Type.STRING },
        cooldown: { type: Type.STRING },
        exercises: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              sets: { type: Type.INTEGER, description: '1 to 8 sets.' },
              reps: { type: Type.STRING, description: 'Rep count or range (1 to 50) or time.' },
              restSeconds: { type: Type.INTEGER, description: '15 to 300 seconds.' },
              notes: { type: Type.STRING },
            },
            required: ['name', 'sets', 'reps', 'restSeconds'],
          },
        },
      },
      required: ['title', 'category', 'durationMinutes', 'difficulty', 'exercises'],
    },
  },
  {
    name: 'update_workout',
    description: 'Propose updating an existing custom workout.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        workoutId: { type: Type.STRING },
        matchTitle: { type: Type.STRING },
        title: { type: Type.STRING },
        category: { type: Type.STRING, enum: WORKOUT_CATEGORIES },
        durationMinutes: { type: Type.INTEGER },
        difficulty: { type: Type.STRING, enum: EXPERIENCE_LEVELS },
        description: { type: Type.STRING },
        exercises: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              sets: { type: Type.INTEGER },
              reps: { type: Type.STRING },
              restSeconds: { type: Type.INTEGER },
              notes: { type: Type.STRING },
            },
            required: ['name', 'sets', 'reps', 'restSeconds'],
          },
        },
      },
    },
  },
  {
    name: 'delete_workout',
    description: 'Propose deleting a custom workout created by the user or Atlas.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        workoutId: { type: Type.STRING },
        matchTitle: { type: Type.STRING },
      },
    },
  },
  {
    name: 'set_active_split',
    description:
      'Switch the active training split to a prebuilt split or existing custom split.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        splitId: { type: Type.STRING },
        splitName: {
          type: Type.STRING,
          description:
            'Name like "Upper / Lower", "Full-Body Split", "Push / Pull / Legs (1x)", "Push / Pull / Legs (2x)", "PHUL", etc.',
        },
        chosenWeekdays: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: WEEKDAYS },
        },
      },
    },
  },
  {
    name: 'create_custom_split',
    description:
      'Create and optionally activate a new custom weekly training split (must include at least 1 rest day; max 6 training days).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        daysPerWeek: { type: Type.INTEGER, description: '1 to 6 training days.' },
        description: { type: Type.STRING },
        suits: { type: Type.STRING },
        activateNow: { type: Type.BOOLEAN },
        days: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              weekday: { type: Type.STRING, enum: WEEKDAYS },
              isRest: { type: Type.BOOLEAN },
              sessionName: { type: Type.STRING },
              style: {
                type: Type.STRING,
                enum: ['power', 'hypertrophy', 'full_body', 'accessory'],
              },
              muscleGroups: {
                type: Type.ARRAY,
                items: { type: Type.STRING, enum: MUSCLE_GROUPS },
              },
            },
            required: ['weekday', 'isRest'],
          },
        },
      },
      required: ['name', 'daysPerWeek', 'days'],
    },
  },
  {
    name: 'update_custom_split',
    description:
      'Modify a split session, swap an exercise on a split day (such as swapping squats for leg press on leg day), rename a split, or edit the full set of sessions/exercises/sets/reps/rest in a training split (action="edit_split_sessions").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        splitId: { type: Type.STRING },
        splitName: { type: Type.STRING },
        action: {
          type: Type.STRING,
          enum: ['swap_exercise', 'update_day', 'rename_split', 'edit_split_sessions'],
        },
        summaryTitle: {
          type: Type.STRING,
          description: 'Short clear title for edit_split_sessions (e.g. "Dumbbells-only Upper / Lower").',
        },
        targetDay: {
          type: Type.STRING,
          description: 'Weekday (mon..sun) or session name like "Leg day", "Legs", "Push A".',
        },
        targetExerciseName: {
          type: Type.STRING,
          description: 'Exercise name to replace (e.g. "squats", "Back Squat").',
        },
        newExerciseName: {
          type: Type.STRING,
          description: 'Replacement exercise name (e.g. "Leg Press").',
        },
        newSplitName: { type: Type.STRING },
        sessionName: { type: Type.STRING },
        muscleGroups: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: MUSCLE_GROUPS },
        },
        days: {
          type: Type.ARRAY,
          description: 'Full or updated weekly schedule for edit_split_sessions (include rest days too; max 6 training days).',
          items: {
            type: Type.OBJECT,
            properties: {
              weekday: { type: Type.STRING, enum: WEEKDAYS },
              isRest: { type: Type.BOOLEAN },
              sessionName: { type: Type.STRING },
              style: {
                type: Type.STRING,
                enum: ['power', 'hypertrophy', 'full_body', 'accessory'],
              },
              muscleGroups: {
                type: Type.ARRAY,
                items: { type: Type.STRING, enum: MUSCLE_GROUPS },
              },
              exercises: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    exerciseId: { type: Type.STRING },
                    exerciseName: { type: Type.STRING },
                    sets: { type: Type.INTEGER, description: '1 to 8 sets.' },
                    reps: { type: Type.STRING, description: 'Rep count or range (1 to 50).' },
                    restSeconds: { type: Type.INTEGER, description: '15 to 300 seconds.' },
                  },
                  required: ['exerciseName', 'sets', 'reps', 'restSeconds'],
                },
              },
            },
            required: ['weekday', 'isRest'],
          },
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'move_training_day',
    description: 'Move or swap a scheduled training session from one weekday to another.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fromWeekday: { type: Type.STRING, enum: WEEKDAYS },
        toWeekday: { type: Type.STRING, enum: WEEKDAYS },
      },
      required: ['fromWeekday', 'toWeekday'],
    },
  },
  {
    name: 'regenerate_plan',
    description:
      'Regenerate the recommended training split and/or refresh suggested habits after profile/schedule/equipment changes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        goal: { type: Type.STRING, enum: FITNESS_GOALS },
        daysPerWeek: { type: Type.INTEGER },
        equipment: { type: Type.STRING, enum: EQUIPMENT_ACCESS },
        injuriesOrLimits: { type: Type.STRING },
        includeHabits: { type: Type.BOOLEAN },
      },
    },
  },

  // ==========================================
  // PROFILE & SETTINGS
  // ==========================================
  {
    name: 'update_profile',
    description:
      'Update editable user profile fields (name, goal, experience, daysPerWeek, equipment, injuriesOrLimits, heightCm, weightKg, restingHr, sessionMinutes, diet). NEVER use for ageRange or healthCaution.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        goal: { type: Type.STRING, enum: FITNESS_GOALS },
        experience: { type: Type.STRING, enum: EXPERIENCE_LEVELS },
        daysPerWeek: { type: Type.INTEGER, description: '1 to 6 training days.' },
        weeklyWorkoutTarget: { type: Type.INTEGER },
        equipment: { type: Type.STRING, enum: EQUIPMENT_ACCESS },
        injuriesOrLimits: { type: Type.STRING },
        heightCm: { type: Type.NUMBER },
        weightKg: { type: Type.NUMBER },
        restingHr: { type: Type.NUMBER },
        sessionMinutes: { type: Type.INTEGER, description: '5 to 120 minutes.' },
        diet: { type: Type.STRING },
      },
    },
  },
  {
    name: 'update_setting',
    description:
      'Update app preferences such as units, Atlas coaching tone, sound effects, or reduce motion.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        units: { type: Type.STRING, enum: ['metric', 'imperial'] },
        atlasPersonality: { type: Type.STRING, enum: ['Balanced', 'Tough', 'Gentle'] },
        soundEffectsEnabled: { type: Type.BOOLEAN },
        reduceMotion: { type: Type.BOOLEAN },
      },
    },
  },

  // ==========================================
  // APP HELP & UNDO
  // ==========================================
  {
    name: 'open_screen',
    description: 'Navigate the user to a specific screen or section in BRACE when requested.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        screen: {
          type: Type.STRING,
          enum: ['home', 'workouts', 'atlas', 'progress', 'profile', 'habits', 'levels', 'settings', 'xp_history'],
        },
        section: {
          type: Type.STRING,
          enum: ['general', 'atlas', 'reminders_sound', 'data', 'streak'],
          description: 'Optional sub-section to scroll to (e.g. "streak" on profile, or "atlas" in settings).',
        },
        splitId: {
          type: Type.STRING,
          description: 'Optional split ID when opening workouts to a specific split.',
        },
      },
      required: ['screen'],
    },
  },
  {
    name: 'clear_chat',
    description: 'Clear Atlas chat history when the user explicitly asks to clear chat.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        confirm: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'undo_last_change',
    description: 'Undo the most recent applied Atlas change.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetChangeId: { type: Type.STRING },
      },
    },
  },

  // ==========================================
  // COACHING CHECK-IN, 12-WEEK PLAN & WEEKLY REPORT
  // ==========================================
  {
    name: 'log_daily_checkin',
    description:
      "Record today's morning readiness check-in (sleep quality/hours and soreness) and propose an adjustment to today's workout.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        sleepQuality: {
          type: Type.STRING,
          enum: ['poor', 'fair', 'good', 'great'],
        },
        sleepHours: {
          type: Type.NUMBER,
          description: 'Hours slept last night (2 to 14).',
        },
        soreness: {
          type: Type.STRING,
          enum: ['none', 'mild', 'moderate', 'high'],
        },
        adjustmentMode: {
          type: Type.STRING,
          enum: ['push', 'normal', 'lighter', 'recovery'],
          description: 'Optional override for how to scale today’s session.',
        },
        notes: {
          type: Type.STRING,
          description: 'Optional short check-in note from the user.',
        },
      },
      required: ['sleepQuality', 'soreness'],
    },
  },
  {
    name: 'create_goal_plan',
    description:
      'Create a structured 12-week goal plan with 4 checkpoints (Weeks 3, 6, 9, 12) when the user states a 12-week goal like "I want to lose 6 kg". NEVER use for weight loss when under 18 or healthCaution is true.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Clear goal plan title (e.g. "Lose 6 kg in 12 weeks").',
        },
        category: {
          type: Type.STRING,
          enum: ['weight_loss', 'muscle_gain', 'strength', 'endurance', 'consistency'],
        },
        targetWeightDeltaKg: {
          type: Type.NUMBER,
          description: 'Total 12-week weight change in kg (negative for loss, e.g. -6; positive for gain, e.g. 4). Omit if not weight-based.',
        },
        weeklyTargetSummary: {
          type: Type.STRING,
          description: 'Short weekly execution target (e.g. "4 split sessions, 8k daily steps, ~0.5 kg/week").',
        },
        checkpointNotes: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional 4 milestone notes corresponding to Week 3, Week 6, Week 9, and Week 12.',
        },
      },
      required: ['title', 'category'],
    },
  },
  {
    name: 'save_weekly_report',
    description:
      "Save a Weekly Report summarizing this week's training & habits, spotted plateaus, wins, and Next Week's Focus.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary: {
          type: Type.STRING,
          description: '2-3 sentence summary of the user’s week.',
        },
        plateaus: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Specific lifts or habits that stalled or plateaued (from WEEKLY TRAINING ANALYSIS).',
        },
        wins: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Concrete wins achieved this week.',
        },
        nextWeekFocus: {
          type: Type.STRING,
          description: 'One clear, actionable priority for next week.',
        },
        suggestedAdjustment: {
          type: Type.STRING,
          description: 'Optional specific tweak to load, reps, rest, or sleep.',
        },
      },
      required: ['summary', 'nextWeekFocus'],
    },
  },
];
