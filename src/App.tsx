import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { FloatingXpToast } from './components/FloatingXpToast';
import { LevelUpModal } from './components/LevelUpModal';
import { NavigationShell } from './components/NavigationShell';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AtlasScreen } from './screens/AtlasScreen';
import { HabitsScreen } from './screens/HabitsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LevelsScreen } from './screens/LevelsScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { WorkoutsScreen } from './screens/WorkoutsScreen';
import { XpHistoryScreen } from './screens/XpHistoryScreen';
import { soundService } from './services/soundService';
import { useBraceStore } from './store/useBraceStore';
import type { SettingsSectionId, TabId } from './types/brace';
import { preloadSplitImages } from './utils/splitMetadata';

export default function App() {
  const onboardingCompleted = useBraceStore((s) => s.profile.onboardingCompleted);
  const editingOnboarding = useBraceStore((s) => s.editingOnboarding);
  const cancelEditingOnboarding = useBraceStore((s) => s.cancelEditingOnboarding);
  const activeTab = useBraceStore((s) => s.activeTab);
  const activeSubView = useBraceStore((s) => s.activeSubView);
  const xpHistoryReturnTo = useBraceStore((s) => s.xpHistoryReturnTo);
  const profileFocusTarget = useBraceStore((s) => s.profileFocusTarget);
  const splitDetailId = useBraceStore((s) => s.splitDetailId);
  const editingSplitState = useBraceStore((s) => s.editingSplitState);
  const atlasSplitSheetOpen = useBraceStore((s) => s.atlasSplitSheetOpen);
  const builderModalState = useBraceStore((s) => s.builderModalState);
  const activeWorkoutId = useBraceStore((s) => s.activeWorkoutId);
  const activeSplitSession = useBraceStore((s) => s.activeSplitSession);
  const reduceMotion = useBraceStore((s) => s.reduceMotion);

  const setActiveTab = useBraceStore((s) => s.setActiveTab);
  const loadSampleProfile = useBraceStore((s) => s.loadSampleProfile);
  const openSettings = useBraceStore((s) => s.openSettings);
  const openXpHistory = useBraceStore((s) => s.openXpHistory);
  const openProfileStreak = useBraceStore((s) => s.openProfileStreak);
  const openSplitDetail = useBraceStore((s) => s.openSplitDetail);

  const appliedDeepLinkRef = useRef(false);
  const handlingPopStateRef = useRef(false);
  const prevDepthRef = useRef(0);
  const profileScrollYRef = useRef(0);
  const workoutsScrollYRef = useRef(0);
  const prevScreenKeyRef = useRef('');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    soundService.attachUnlockListeners();
    const timer = window.setTimeout(() => {
      preloadSplitImages();
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  // Support ?autostart=1 even if localStorage already held an incomplete profile
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !onboardingCompleted) {
      loadSampleProfile();
    }
  }, [onboardingCompleted, loadSampleProfile]);

  // Apply cold-start URL deep links once onboarding is ready
  useEffect(() => {
    if (!onboardingCompleted || appliedDeepLinkRef.current) return;
    appliedDeepLinkRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const screen = params.get('screen');
    const section = params.get('section');
    const splitId = params.get('splitId');
    const hash = window.location.hash;

    if (screen === 'settings') {
      const validSec: SettingsSectionId | undefined =
        section === 'general' ||
        section === 'atlas' ||
        section === 'reminders_sound' ||
        section === 'data'
          ? section
          : undefined;
      openSettings(validSec);
    } else if (screen === 'xp-history' || screen === 'xp_history') {
      openXpHistory('profile');
    } else if (
      (screen === 'profile' && (hash === '#streak' || section === 'streak')) ||
      (!screen && hash === '#streak')
    ) {
      openProfileStreak();
    } else if (screen === 'split' && splitId) {
      openSplitDetail(splitId);
    }
  }, [
    onboardingCompleted,
    openSettings,
    openXpHistory,
    openProfileStreak,
    openSplitDetail,
  ]);

  // Compute current stack depth & stable transition key
  let stackDepth = 0;
  if (activeSubView === 'xp_history') {
    stackDepth = xpHistoryReturnTo === 'settings' ? 2 : 1;
  } else if (activeSubView !== 'none') {
    stackDepth = 1;
  } else if (activeTab === 'workouts') {
    if (editingSplitState || atlasSplitSheetOpen) {
      stackDepth = 2;
    } else if (splitDetailId || builderModalState.open) {
      stackDepth = 1;
    }
  }

  const screenKey =
    activeSubView !== 'none'
      ? `sub:${activeSubView}`
      : activeTab === 'workouts'
      ? editingSplitState
        ? 'workouts:edit'
        : builderModalState.open
        ? 'workouts:builder'
        : splitDetailId
        ? `workouts:split:${splitDetailId}`
        : 'workouts:root'
      : `tab:${activeTab}`;

  // Scroll memory tracking while on Profile root or Workouts root
  const isOnProfileRoot = activeTab === 'profile' && activeSubView === 'none';
  const isOnWorkoutsRoot =
    activeTab === 'workouts' &&
    activeSubView === 'none' &&
    !splitDetailId &&
    !editingSplitState &&
    !builderModalState.open &&
    !activeWorkoutId &&
    !activeSplitSession;

  useEffect(() => {
    const onScroll = () => {
      if (isOnProfileRoot) {
        profileScrollYRef.current = window.scrollY;
      } else if (isOnWorkoutsRoot) {
        workoutsScrollYRef.current = window.scrollY;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isOnProfileRoot, isOnWorkoutsRoot]);

  // Restore scroll positions when returning from Settings / XP history / Split detail
  useEffect(() => {
    const prevKey = prevScreenKeyRef.current;
    prevScreenKeyRef.current = screenKey;
    if (!prevKey || prevKey === screenKey) return;

    if (
      screenKey === 'tab:profile' &&
      (prevKey === 'sub:settings' || prevKey === 'sub:xp_history') &&
      profileFocusTarget !== 'streak'
    ) {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: profileScrollYRef.current, behavior: 'auto' });
      });
    } else if (
      screenKey === 'workouts:root' &&
      prevKey.startsWith('workouts:split:')
    ) {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: workoutsScrollYRef.current, behavior: 'auto' });
      });
    } else if (screenKey !== prevKey && profileFocusTarget !== 'streak') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [screenKey, profileFocusTarget]);

  // Push browser history entries for stack navigation & handle popstate cleanly
  useEffect(() => {
    if (handlingPopStateRef.current) {
      handlingPopStateRef.current = false;
      prevDepthRef.current = stackDepth;
      return;
    }
    if (stackDepth > prevDepthRef.current) {
      window.history.pushState({ braceStack: true, depth: stackDepth, screenKey }, '');
    }
    prevDepthRef.current = stackDepth;
  }, [stackDepth, screenKey]);

  useEffect(() => {
    const onPopState = () => {
      const s = useBraceStore.getState();
      handlingPopStateRef.current = true;
      if (s.editingSplitState) {
        s.closeSplitEditor();
      } else if (s.atlasSplitSheetOpen) {
        s.setAtlasSplitSheetOpen(false);
      } else if (s.builderModalState.open) {
        s.closeSplitBuilder();
      } else if (s.splitDetailId) {
        s.closeSplitDetail();
      } else if (s.activeSubView === 'xp_history') {
        s.goBackProfileSubView();
      } else if (s.activeSubView !== 'none') {
        s.setActiveSubView('none');
      } else {
        handlingPopStateRef.current = false;
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleSelectTab = (tab: TabId) => {
    if (tab === 'profile') {
      profileScrollYRef.current = 0;
    } else if (tab === 'workouts') {
      workoutsScrollYRef.current = 0;
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSwipeBack = () => {
    const s = useBraceStore.getState();
    if (s.activeSubView !== 'none') {
      s.goBackProfileSubView();
      return;
    }
    if (s.activeTab === 'workouts') {
      if (s.atlasSplitSheetOpen) {
        s.setAtlasSplitSheetOpen(false);
      } else if (s.splitDetailId && !s.editingSplitState) {
        s.closeSplitDetail();
      }
    }
  };

  if (!onboardingCompleted) {
    return (
      <div className={reduceMotion ? 'reduce-motion-active' : undefined}>
        <OnboardingScreen />
        <FloatingXpToast />
        <LevelUpModal />
      </div>
    );
  }

  if (editingOnboarding) {
    return (
      <div className={reduceMotion ? 'reduce-motion-active' : undefined}>
        <OnboardingScreen mode="edit" onCancel={cancelEditingOnboarding} />
        <FloatingXpToast />
        <LevelUpModal />
      </div>
    );
  }

  const renderMainContent = () => {
    if (activeSubView === 'habits') return <HabitsScreen />;
    if (activeSubView === 'levels') return <LevelsScreen />;
    if (activeSubView === 'settings') return <SettingsScreen />;
    if (activeSubView === 'xp_history') return <XpHistoryScreen />;

    switch (activeTab) {
      case 'home':
        return <HomeScreen />;
      case 'workouts':
        return <WorkoutsScreen />;
      case 'atlas':
        return <AtlasScreen />;
      case 'progress':
        return <ProgressScreen />;
      case 'profile':
        return <ProfileScreen />;
      default:
        return <HomeScreen />;
    }
  };

  return (
    <div
      className={`min-h-screen bg-[#0B0B0B] text-white flex flex-col lg:flex-row ${
        reduceMotion ? 'reduce-motion-active' : ''
      }`}
    >
      <NavigationShell
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        hideMobileTabBar={Boolean(editingSplitState)}
      />

      <main
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t && t.clientX <= 36) {
            touchStartRef.current = { x: t.clientX, y: t.clientY };
          } else {
            touchStartRef.current = null;
          }
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          touchStartRef.current = null;
          if (!start) return;
          const t = e.changedTouches[0];
          if (!t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (dx > 64 && Math.abs(dy) < 48) {
            handleSwipeBack();
          }
        }}
        className={`flex-1 min-w-0 px-4 sm:px-6 lg:px-10 ${
          activeTab === 'atlas' && activeSubView === 'none'
            ? 'pt-4 pb-20 lg:py-8 overflow-hidden'
            : editingSplitState
            ? 'pt-4 pb-10 lg:py-8'
            : 'pt-6 pb-24 lg:py-8'
        }`}
      >
        <div className="max-w-5xl mx-auto">
          <motion.div
            key={screenKey}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 14 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
            transition={{
              duration: reduceMotion ? 0.08 : 0.2,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {renderMainContent()}
          </motion.div>
        </div>
      </main>

      <FloatingXpToast />
      <LevelUpModal />
      <OfflineIndicator />
    </div>
  );
}
