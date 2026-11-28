# Brace

Brace is a dark, minimal fitness, habit, and coaching application. It is 100% free—no paywalls, no ads, no locked tiers, and unlimited Atlas coaching.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Run unit tests for XP, level boundaries, anti-cheat rules, and Atlas coach behavior:
   ```bash
   npx --yes tsx --test src/utils/xp.test.ts src/services/atlasService.test.ts
   ```
4. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   ```

## Architecture & Service Layer

All data access and coaching logic sit behind typed service modules so a real backend or AI API can be plugged in later without touching UI components:

- `server.ts` — Express server hosting `/api/atlas/chat` (streaming Gemini `gemini-4-hydrogen` responses via `@google/genai` using server-side `GEMINI_API_KEY`) and mounting Vite middleware in development.
- `src/services/atlasService.ts` — Builds the live `AtlasContextBlock` (profile, rank, XP, streak, active habits, 7-day completions, recent workouts, rolling summary of older chat) and streams responses from `/api/atlas/chat` with the last 20 messages.
- `src/services/habitService.ts` — Generates initial custom habits from onboarding and manages habit templates/suggestions. Swap methods here to sync habits with a remote database.
- `src/services/workoutService.ts` — Houses the 22-workout library across `Strength`, `Cardio`, `Mobility`, `HIIT`, and `Home`, plus `buildCustomPlan(profile)`. Swap here to fetch remote workout programs.
- `src/services/notificationService.ts` — Wraps local browser notifications and haptic vibration feedback.
- `src/store/useBraceStore.ts` — Persists profile, habits, completions, workouts, XP events, and full chat history locally via Zustand + `localStorage`.

## XP & Level Curve

- Centralized numbers in `src/config/xp.config.ts` and pure calculations in `src/utils/xp.ts`:
  - Habits: `easy` = 10 XP, `medium` = 20 XP, `hard` = 30 XP (once per habit per local day).
  - All daily habits completed: +25 XP bonus.
  - Workouts: `< 20 min` = 50 XP, `20–45 min` = 100 XP, `> 45 min` = 150 XP (minimum 5 minutes; max 2 XP-eligible sessions per local day).
  - Streak milestones: 7 days (+50 XP), 15 days (+100 XP), 30 days (+250 XP).
  - Weekly workout goal: +100 XP.
  - Levels (initial gap 500, alternating +70 / +45): Recruit (0), Guardian (500), Sentinel (1,070), Reaper (1,685), Warlord (2,370), Champion (3,100), Immortal (3,900).
