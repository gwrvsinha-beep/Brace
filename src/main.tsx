import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .then(() => {
        if ('caches' in window) {
          return caches.keys().then((keys) =>
            Promise.all(
              keys
                .filter((k) => k.includes('workbox') || k.includes('brace-'))
                .map((k) => caches.delete(k))
            )
          );
        }
      })
      .catch(() => {
        // Ignore cleanup failures
      });
  } else {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        const legacyDevRegs = regs.filter((r) =>
          (r.active?.scriptURL || r.waiting?.scriptURL || r.installing?.scriptURL || '').includes(
            'dev-sw.js'
          )
        );
        return Promise.all(legacyDevRegs.map((r) => r.unregister()));
      })
      .catch(() => {});

    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloading) {
        reloading = true;
        window.location.reload();
      }
    });

    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        let lastCheck = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60_000) {
            lastCheck = Date.now();
            void registration.update().catch(() => {});
          }
        });
      },
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
