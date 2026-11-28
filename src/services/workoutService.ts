import type {
  EquipmentAccess,
  UserProfile,
  Workout,
  WorkoutCategory,
} from '../types/brace';

export interface CustomWeeklyPlan {
  headline: string;
  rationale: string;
  schedule: Array<{
    dayLabel: string;
    focus: string;
    workout: Workout | null;
  }>;
}

export interface WorkoutService {
  getAllWorkouts(): Workout[];
  getWorkoutsByCategory(category: WorkoutCategory | 'All'): Workout[];
  getWorkoutById(id: string): Workout | undefined;
  buildCustomPlan(profile: UserProfile): CustomWeeklyPlan;
}

export const WORKOUT_LIBRARY: Workout[] = [
  // STRENGTH (5)
  {
    id: 'str-full-body-foundation',
    title: 'Full-Body Foundation',
    category: 'Strength',
    durationMinutes: 35,
    difficulty: 'beginner',
    equipment: ['dumbbells', 'home_gym', 'full_gym'],
    description: 'Balanced compound push, pull, hinge, and squat pattern at RPE 7–8.',
    warmup: '3 min brisk march + 10 world’s greatest stretches + 10 scapular push-ups.',
    cooldown: '3 min deep nasal breathing + thoracic & hip flexor stretch.',
    exercises: [
      { id: 'e1', name: 'Goblet Squat', sets: 3, reps: '10', restSeconds: 90, notes: 'Controlled 2s descent' },
      { id: 'e2', name: 'Dumbbell Floor or Bench Press', sets: 3, reps: '10', restSeconds: 90 },
      { id: 'e3', name: 'One-Arm Dumbbell Row', sets: 3, reps: '10 / side', restSeconds: 75 },
      { id: 'e4', name: 'Romanian Deadlift', sets: 3, reps: '10', restSeconds: 90 },
      { id: 'e5', name: 'Dead Bug Brace', sets: 2, reps: '12 total', restSeconds: 45 },
    ],
  },
  {
    id: 'str-upper-push-pull',
    title: 'Upper Push & Pull Density',
    category: 'Strength',
    durationMinutes: 40,
    difficulty: 'intermediate',
    equipment: ['dumbbells', 'home_gym', 'full_gym'],
    description: 'Clean upper-body hypertrophy pairing horizontal push/pull with vertical stability.',
    warmup: '3 min arm circles, band pull-aparts, and 2 light warm-up sets of press.',
    cooldown: '3 min doorway pec stretch + lat hang.',
    exercises: [
      { id: 'e1', name: 'Incline Dumbbell Press', sets: 4, reps: '8–10', restSeconds: 105 },
      { id: 'e2', name: 'Chest-Supported Row', sets: 4, reps: '10', restSeconds: 90 },
      { id: 'e3', name: 'Half-Kneeling Overhead Press', sets: 3, reps: '8 / side', restSeconds: 90 },
      { id: 'e4', name: 'Hammer Curl to Rear Delt Fly', sets: 3, reps: '12', restSeconds: 60 },
    ],
  },
  {
    id: 'str-lower-power-hinge',
    title: 'Lower Strength & Posterior Chain',
    category: 'Strength',
    durationMinutes: 48,
    difficulty: 'intermediate',
    equipment: ['home_gym', 'full_gym'],
    description: 'Heavy hinge and unilateral leg strength with generous recovery between sets.',
    warmup: '4 min glute bridges, ankle rocks, and bodyweight split squats.',
    cooldown: '4 min hamstring floss + pigeon stretch 45s/side.',
    exercises: [
      { id: 'e1', name: 'Barbell or Trap-Bar Deadlift', sets: 4, reps: '6', restSeconds: 150, notes: 'Leave 2 reps in reserve' },
      { id: 'e2', name: 'Rear-Foot Elevated Split Squat', sets: 3, reps: '8 / leg', restSeconds: 90 },
      { id: 'e3', name: 'Leg Curl or Swiss Ball Curl', sets: 3, reps: '12', restSeconds: 75 },
      { id: 'e4', name: 'Standing Calf Raise', sets: 3, reps: '15', restSeconds: 60 },
    ],
  },
  {
    id: 'str-heavy-compound-split',
    title: 'Barbell 5x5 Benchmark',
    category: 'Strength',
    durationMinutes: 52,
    difficulty: 'advanced',
    equipment: ['full_gym', 'home_gym'],
    description: 'Classic three-lift progressive overload session built around submaximal speed.',
    warmup: '5 min ramp sets working up to 70% working weight.',
    cooldown: '4 min decompression hang + 90/90 hip switches.',
    exercises: [
      { id: 'e1', name: 'Back Squat', sets: 5, reps: '5', restSeconds: 180 },
      { id: 'e2', name: 'Barbell Bench Press', sets: 5, reps: '5', restSeconds: 150 },
      { id: 'e3', name: 'Pendlay Row', sets: 4, reps: '6', restSeconds: 120 },
      { id: 'e4', name: 'Hanging Knee Raise', sets: 3, reps: '12', restSeconds: 60 },
    ],
  },
  {
    id: 'str-express-dumbbell-30',
    title: 'Dumbbell Total-Body 30',
    category: 'Strength',
    durationMinutes: 28,
    difficulty: 'beginner',
    equipment: ['dumbbells', 'home_gym', 'full_gym'],
    description: 'Efficient 30-minute strength hit using only one pair of dumbbells.',
    warmup: '3 min bodyweight squats, inchworms, and shoulder taps.',
    cooldown: '2 min child’s pose breathing.',
    exercises: [
      { id: 'e1', name: 'Dumbbell Front Squat', sets: 3, reps: '10', restSeconds: 75 },
      { id: 'e2', name: 'Push-Up or Floor Press', sets: 3, reps: '10–12', restSeconds: 75 },
      { id: 'e3', name: 'Bent-Over Dumbbell Row', sets: 3, reps: '12', restSeconds: 75 },
      { id: 'e4', name: 'Farmer Carry', sets: 3, reps: '40 sec', restSeconds: 60 },
    ],
  },

  // CARDIO (4)
  {
    id: 'car-zone2-aerobic-base',
    title: 'Zone 2 Aerobic Base Builder',
    category: 'Cardio',
    durationMinutes: 35,
    difficulty: 'beginner',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Conversational steady-state pace (65–75% max HR) to grow mitochondrial capacity.',
    warmup: '5 min gradual pace build.',
    cooldown: '5 min easy walk + calf stretch.',
    exercises: [
      { id: 'e1', name: 'Brisk Incline Walk / Bike / Jog', sets: 1, reps: '25 min steady', restSeconds: 30, notes: 'Speak in full sentences' },
      { id: 'e2', name: 'Nasal Cooldown Pace', sets: 1, reps: '5 min easy', restSeconds: 30 },
    ],
  },
  {
    id: 'car-tempo-cruise-intervals',
    title: 'Tempo Cruise Intervals',
    category: 'Cardio',
    durationMinutes: 32,
    difficulty: 'intermediate',
    equipment: ['bodyweight', 'home_gym', 'full_gym'],
    description: 'Lactate threshold intervals that improve repeatable speed without redlining.',
    warmup: '6 min easy jog/spin + 3 strides.',
    cooldown: '5 min slow walk.',
    exercises: [
      { id: 'e1', name: 'Threshold Effort Block', sets: 4, reps: '4 min @ RPE 8', restSeconds: 90 },
      { id: 'e2', name: 'Easy Recovery Spin/Walk', sets: 3, reps: '90 sec', restSeconds: 30 },
    ],
  },
  {
    id: 'car-norwegian-4x4',
    title: 'VO2 Max 4x4 Endurance',
    category: 'Cardio',
    durationMinutes: 46,
    difficulty: 'advanced',
    equipment: ['home_gym', 'full_gym', 'bodyweight'],
    description: 'Four structured 4-minute high-aerobic intervals with 3-minute active recovery.',
    warmup: '8 min progressive build.',
    cooldown: '6 min easy spin or walk.',
    exercises: [
      { id: 'e1', name: '4-Minute Hard Aerobic Interval', sets: 4, reps: '4 min @ 85–90% HR', restSeconds: 180 },
      { id: 'e2', name: 'Active Recovery Pace', sets: 4, reps: '3 min light', restSeconds: 30 },
    ],
  },
  {
    id: 'car-18min-morning-flush',
    title: '18-Min Morning Cardio Flush',
    category: 'Cardio',
    durationMinutes: 18,
    difficulty: 'beginner',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Low-impact brisk movement to elevate alertness and daily step count.',
    warmup: '2 min easy march.',
    cooldown: '2 min hamstring sweep.',
    exercises: [
      { id: 'e1', name: 'Alternating Brisk March & Step-Jack', sets: 4, reps: '3 min', restSeconds: 30 },
      { id: 'e2', name: 'Shadow Boxing Tempo', sets: 2, reps: '90 sec', restSeconds: 30 },
    ],
  },

  // MOBILITY (4)
  {
    id: 'mob-morning-joint-car',
    title: 'Morning Joint Reset',
    category: 'Mobility',
    durationMinutes: 15,
    difficulty: 'beginner',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Controlled articular rotations for neck, shoulders, spine, hips, and ankles.',
    warmup: '2 min deep diaphragmatic breathing.',
    cooldown: '1 min supine spinal twist.',
    exercises: [
      { id: 'e1', name: 'Cat-Cow Segmental Spine', sets: 2, reps: '8 slow reps', restSeconds: 20 },
      { id: 'e2', name: '90/90 Hip Switches', sets: 2, reps: '10 total', restSeconds: 30 },
      { id: 'e3', name: 'Thoracic Open Books', sets: 2, reps: '8 / side', restSeconds: 20 },
      { id: 'e4', name: 'Wall Ankle Dorsiflexion', sets: 2, reps: '10 / side', restSeconds: 20 },
    ],
  },
  {
    id: 'mob-desk-posture-unlock',
    title: 'Desk & Spine Decompression',
    category: 'Mobility',
    durationMinutes: 22,
    difficulty: 'beginner',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Counteracts hours of sitting by opening hip flexors, chest, and upper back.',
    warmup: '2 min shoulder rolls & march.',
    cooldown: '2 min legs-up-wall breathing.',
    exercises: [
      { id: 'e1', name: 'Half-Kneeling Couch Stretch', sets: 2, reps: '45 sec / side', restSeconds: 20 },
      { id: 'e2', name: 'Prone Y-T-W Scapular Raises', sets: 3, reps: '10', restSeconds: 30 },
      { id: 'e3', name: 'World’s Greatest Stretch', sets: 2, reps: '6 / side', restSeconds: 30 },
      { id: 'e4', name: 'Deep Squat Pry', sets: 2, reps: '45 sec', restSeconds: 30 },
    ],
  },
  {
    id: 'mob-squat-hip-depth',
    title: 'Hip & Squat Depth Flow',
    category: 'Mobility',
    durationMinutes: 25,
    difficulty: 'intermediate',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'End-range hip internal/external rotation and ankle prep for cleaner squats.',
    warmup: '3 min light cycling or march.',
    cooldown: '2 min frog pose breathing.',
    exercises: [
      { id: 'e1', name: 'Cossack Squat Shift', sets: 3, reps: '8 / side', restSeconds: 45 },
      { id: 'e2', name: 'Pigeon Hover PAILs/RAILs', sets: 2, reps: '40 sec / side', restSeconds: 30 },
      { id: 'e3', name: 'Jefferson Curl (Bodyweight)', sets: 2, reps: '6 slow', restSeconds: 45 },
      { id: 'e4', name: 'Paused Goblet Hold', sets: 3, reps: '30 sec', restSeconds: 45 },
    ],
  },
  {
    id: 'mob-evening-downshift',
    title: 'Evening Recovery & Downshift',
    category: 'Mobility',
    durationMinutes: 16,
    difficulty: 'beginner',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Parasympathetic recovery flow designed to lower heart rate before sleep.',
    warmup: '60 sec box breathing.',
    cooldown: '2 min savasana nasal exhale.',
    exercises: [
      { id: 'e1', name: 'Child’s Pose Lat Reach', sets: 2, reps: '45 sec / side', restSeconds: 15 },
      { id: 'e2', name: 'Supine Hamstring Strap Stretch', sets: 2, reps: '45 sec / side', restSeconds: 15 },
      { id: 'e3', name: 'Thread the Needle', sets: 2, reps: '8 / side', restSeconds: 20 },
    ],
  },

  // HIIT (4)
  {
    id: 'hiit-15min-metabolic-spark',
    title: '15-Min Metabolic Spark',
    category: 'HIIT',
    durationMinutes: 15,
    difficulty: 'beginner',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Crisp 30s work / 30s rest circuit for busy schedules with zero equipment.',
    warmup: '2 min jumping jacks & torso twists.',
    cooldown: '2 min slow walk & quad stretch.',
    exercises: [
      { id: 'e1', name: 'Air Squat to Reach', sets: 3, reps: '30 sec', restSeconds: 30 },
      { id: 'e2', name: 'Incline or Floor Push-Up', sets: 3, reps: '30 sec', restSeconds: 30 },
      { id: 'e3', name: 'Mountain Climbers', sets: 3, reps: '30 sec', restSeconds: 30 },
      { id: 'e4', name: 'Reverse Lunge Alternating', sets: 3, reps: '30 sec', restSeconds: 30 },
    ],
  },
  {
    id: 'hiit-emom-24-engine',
    title: '24-Min EMOM Engine',
    category: 'HIIT',
    durationMinutes: 24,
    difficulty: 'intermediate',
    equipment: ['dumbbells', 'home_gym', 'full_gym'],
    description: 'Every Minute On the Minute conditioning pairing kettlebell/dumbbell power with core.',
    warmup: '3 min hip hinges & plank walkouts.',
    cooldown: '3 min nasal recovery breathing.',
    exercises: [
      { id: 'e1', name: 'Dumbbell Swing or Thruster', sets: 6, reps: '12 reps / min', restSeconds: 30 },
      { id: 'e2', name: 'Burpee Step-Back', sets: 6, reps: '10 reps / min', restSeconds: 30 },
      { id: 'e3', name: 'Renegade Row', sets: 6, reps: '10 total / min', restSeconds: 30 },
      { id: 'e4', name: 'Forearm Plank Hold', sets: 6, reps: '40 sec / min', restSeconds: 20 },
    ],
  },
  {
    id: 'hiit-tabata-sprint-ladder',
    title: 'Tabata Conditioning Ladder',
    category: 'HIIT',
    durationMinutes: 22,
    difficulty: 'advanced',
    equipment: ['bodyweight', 'home_gym', 'full_gym'],
    description: 'High-output 20s sprint / 10s rest blocks separated by 90s full recovery.',
    warmup: '4 min dynamic warm-up + 2 build sprints.',
    cooldown: '3 min walk-down.',
    exercises: [
      { id: 'e1', name: 'Block 1: Skater Bounds', sets: 6, reps: '20 sec max', restSeconds: 15 },
      { id: 'e2', name: 'Block 2: Squat Thrusts', sets: 6, reps: '20 sec max', restSeconds: 15 },
      { id: 'e3', name: 'Block 3: Hollow Body Hold', sets: 6, reps: '20 sec', restSeconds: 15 },
    ],
  },
  {
    id: 'hiit-low-impact-burn',
    title: 'Joint-Friendly Low-Impact HIIT',
    category: 'HIIT',
    durationMinutes: 20,
    difficulty: 'beginner',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Zero-jumping conditioning intervals ideal for knees, apartments, and active recovery.',
    warmup: '3 min march & arm swings.',
    cooldown: '2 min calf & hip stretch.',
    exercises: [
      { id: 'e1', name: 'Tempo Bodyweight Squat', sets: 4, reps: '40 sec', restSeconds: 20 },
      { id: 'e2', name: 'Bear Crawl Shoulder Taps', sets: 4, reps: '35 sec', restSeconds: 25 },
      { id: 'e3', name: 'Fast Shadow Boxing Punches', sets: 4, reps: '40 sec', restSeconds: 20 },
      { id: 'e4', name: 'Glute Bridge March', sets: 4, reps: '40 sec', restSeconds: 20 },
    ],
  },

  // HOME (5)
  {
    id: 'home-bodyweight-strength-25',
    title: 'Home Bodyweight Strength',
    category: 'Home',
    durationMinutes: 26,
    difficulty: 'beginner',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Living-room friendly strength circuit covering push, squat, core, and posture.',
    warmup: '3 min torso rotations + scapular push-ups.',
    cooldown: '2 min child’s pose & chest stretch.',
    exercises: [
      { id: 'e1', name: 'Tempo Push-Up (or Knee/Incline)', sets: 3, reps: '8–12', restSeconds: 75 },
      { id: 'e2', name: 'Split Squat', sets: 3, reps: '10 / leg', restSeconds: 75 },
      { id: 'e3', name: 'Prone Towel Lat Pull', sets: 3, reps: '12', restSeconds: 60 },
      { id: 'e4', name: 'Side Plank', sets: 2, reps: '30 sec / side', restSeconds: 45 },
    ],
  },
  {
    id: 'home-15min-morning-wake',
    title: '15-Min Living Room Wake-Up',
    category: 'Home',
    durationMinutes: 15,
    difficulty: 'beginner',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Short morning strength & mobility primer to lock in early momentum.',
    warmup: '2 min neck & shoulder circles.',
    cooldown: '1 min standing forward fold.',
    exercises: [
      { id: 'e1', name: 'Prisoner Squat', sets: 3, reps: '12', restSeconds: 45 },
      { id: 'e2', name: 'Incline Push-Up', sets: 3, reps: '10', restSeconds: 45 },
      { id: 'e3', name: 'Bird Dog Hold', sets: 3, reps: '8 / side', restSeconds: 30 },
    ],
  },
  {
    id: 'home-dumbbell-upper-sculpt',
    title: 'Home Dumbbell Upper Builder',
    category: 'Home',
    durationMinutes: 34,
    difficulty: 'intermediate',
    equipment: ['dumbbells', 'home_gym', 'full_gym'],
    description: 'No bench needed—floor press, rows, and overhead control with dumbbells.',
    warmup: '3 min band or towel dislocates + push-ups.',
    cooldown: '3 min forearm & doorway pec stretch.',
    exercises: [
      { id: 'e1', name: 'Dumbbell Floor Press', sets: 4, reps: '10', restSeconds: 90 },
      { id: 'e2', name: 'Single-Arm Supported Row', sets: 4, reps: '10 / side', restSeconds: 75 },
      { id: 'e3', name: 'Z-Press or Seated Arnold Press', sets: 3, reps: '10', restSeconds: 75 },
      { id: 'e4', name: 'Lateral Raise + Curl Superset', sets: 3, reps: '12 + 10', restSeconds: 60 },
    ],
  },
  {
    id: 'home-core-posture-anchor',
    title: 'Core & Posture Anchor',
    category: 'Home',
    durationMinutes: 20,
    difficulty: 'intermediate',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Anti-extension, anti-rotation, and lower-back resilience in 20 focused minutes.',
    warmup: '2 min cat-cow & pelvic tilts.',
    cooldown: '2 min cobra breathing.',
    exercises: [
      { id: 'e1', name: 'Hollow Body Rock or Hold', sets: 3, reps: '30 sec', restSeconds: 45 },
      { id: 'e2', name: 'Copenhagen or Side Plank', sets: 3, reps: '30 sec / side', restSeconds: 45 },
      { id: 'e3', name: 'Single-Leg Glute Bridge', sets: 3, reps: '12 / side', restSeconds: 45 },
      { id: 'e4', name: 'Superman Pull', sets: 3, reps: '12', restSeconds: 45 },
    ],
  },
  {
    id: 'home-athletic-legs-no-gear',
    title: 'Bodyweight Athletic Lower',
    category: 'Home',
    durationMinutes: 30,
    difficulty: 'intermediate',
    equipment: ['bodyweight', 'dumbbells', 'home_gym', 'full_gym'],
    description: 'Unilateral leg endurance and glute control without needing a rack.',
    warmup: '3 min hip circles & leg swings.',
    cooldown: '3 min quad & pigeon stretch.',
    exercises: [
      { id: 'e1', name: '1.5-Rep Bodyweight Squat', sets: 3, reps: '12', restSeconds: 75 },
      { id: 'e2', name: 'Deficit or Reverse Lunge', sets: 3, reps: '10 / leg', restSeconds: 75 },
      { id: 'e3', name: 'Single-Leg RDL Reach', sets: 3, reps: '10 / leg', restSeconds: 60 },
      { id: 'e4', name: 'Wall Sit', sets: 2, reps: '45 sec', restSeconds: 60 },
    ],
  },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function matchesEquipment(w: Workout, eq: EquipmentAccess): boolean {
  return w.equipment.includes(eq);
}

export const workoutService: WorkoutService = {
  getAllWorkouts() {
    return WORKOUT_LIBRARY;
  },

  getWorkoutsByCategory(category) {
    if (category === 'All') return WORKOUT_LIBRARY;
    return WORKOUT_LIBRARY.filter((w) => w.category === category);
  },

  getWorkoutById(id) {
    return WORKOUT_LIBRARY.find((w) => w.id === id);
  },

  buildCustomPlan(profile) {
    const eligible = WORKOUT_LIBRARY.filter((w) => {
      if (!matchesEquipment(w, profile.equipment)) return false;
      if (profile.experience === 'beginner' && w.difficulty === 'advanced') return false;
      const limits = profile.injuriesOrLimits.toLowerCase();
      if ((limits.includes('knee') || limits.includes('impact')) && w.id === 'hiit-tabata-sprint-ladder') {
        return false;
      }
      return true;
    });

    const pool = eligible.length > 0 ? eligible : WORKOUT_LIBRARY.filter((w) => w.equipment.includes('bodyweight'));

    const pickByCategory = (cats: WorkoutCategory[], offset = 0): Workout => {
      const filtered = pool.filter((w) => cats.includes(w.category));
      const source = filtered.length > 0 ? filtered : pool;
      return source[offset % source.length];
    };

    const days = Math.max(2, Math.min(6, profile.daysPerWeek || 3));
    const trainingIndices =
      days === 2
        ? [0, 3]
        : days === 3
        ? [0, 2, 4]
        : days === 4
        ? [0, 1, 3, 4]
        : days === 5
        ? [0, 1, 2, 4, 5]
        : [0, 1, 2, 3, 4, 5];

    const preferredCats: WorkoutCategory[] =
      profile.goal === 'build_muscle'
        ? ['Strength', 'Home', 'Mobility']
        : profile.goal === 'lose_fat'
        ? ['Strength', 'HIIT', 'Cardio']
        : profile.goal === 'improve_endurance'
        ? ['Cardio', 'Strength', 'Mobility']
        : profile.goal === 'mobility_recovery'
        ? ['Mobility', 'Home', 'Cardio']
        : ['Strength', 'Cardio', 'Home', 'Mobility'];

    let sessionCursor = 0;
    const schedule = DAYS.map((dayLabel, idx) => {
      if (!trainingIndices.includes(idx)) {
        return {
          dayLabel,
          focus: 'Recovery & Steps',
          workout: null,
        };
      }
      const cat = preferredCats[sessionCursor % preferredCats.length];
      const workout = pickByCategory([cat], sessionCursor);
      sessionCursor += 1;
      return {
        dayLabel,
        focus: workout.category,
        workout,
      };
    });

    const goalText = profile.goal.replace(/_/g, ' ');
    return {
      headline: `${days}-Day ${profile.experience.charAt(0).toUpperCase() + profile.experience.slice(1)} Split`,
      rationale: `Built for ${goalText} with ${profile.equipment.replace(/_/g, ' ')} access${
        profile.injuriesOrLimits ? ` and adjusted for ${profile.injuriesOrLimits}` : ''
      }.`,
      schedule,
    };
  },
};
