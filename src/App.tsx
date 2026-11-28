import { useEffect } from 'react';
import { FloatingXpToast } from './components/FloatingXpToast';
import { LevelUpModal } from './components/LevelUpModal';
import { NavigationShell } from './components/NavigationShell';
import { AtlasScreen } from './screens/AtlasScreen';
import { HabitsScreen } from './screens/HabitsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LevelsScreen } from './screens/LevelsScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { WorkoutsScreen } from './screens/WorkoutsScreen';
import { soundService } from './services/soundService';
import { useBraceStore } from './store/useBraceStore';

export default function App() {
  const onboardingCompleted = useBraceStore((s) => s.profile.onboardingCompleted);
  const activeTab = useBraceStore((s) => s.activeTab);
  const activeSubView = useBraceStore((s) => s.activeSubView);
  const setActiveTab = useBraceStore((s) => s.setActiveTab);
  const loadSampleProfile = useBraceStore((s) => s.loadSampleProfile);

  useEffect(() => {
    soundService.attachUnlockListeners();
  }, []);

  // Support ?autostart=1 even if localStorage already held an incomplete profile
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !onboardingCompleted) {
      loadSampleProfile();
    }
  }, [onboardingCompleted, loadSampleProfile]);

  if (!onboardingCompleted) {
    return (
      <>
        <OnboardingScreen />
        <FloatingXpToast />
        <LevelUpModal />
      </>
    );
  }

  const renderMainContent = () => {
    if (activeSubView === 'habits') return <HabitsScreen />;
    if (activeSubView === 'levels') return <LevelsScreen />;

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
    <div className="min-h-screen bg-[#0B0B0B] text-white flex flex-col lg:flex-row">
      <NavigationShell activeTab={activeTab} onSelectTab={setActiveTab} />

      <main
        className={`flex-1 min-w-0 px-4 sm:px-6 lg:px-10 ${
          activeTab === 'atlas' && activeSubView === 'none'
            ? 'pt-4 pb-20 lg:py-8 overflow-hidden'
            : 'pt-6 pb-24 lg:py-8'
        }`}
      >
        <div className="max-w-5xl mx-auto">{renderMainContent()}</div>
      </main>

      <FloatingXpToast />
      <LevelUpModal />
    </div>
  );
}
