import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

try {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    if (import.meta.env.PROD && window.isSecureContext) {
      let didReloadForSwUpdate = false;
      const hadExistingController = Boolean(navigator.serviceWorker.controller);

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadExistingController && !didReloadForSwUpdate) {
          didReloadForSwUpdate = true;
          window.location.reload();
        }
      });

      registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            void registration.update();
          }
        },
        onRegisterError() {
          // Ignore SecurityError in restricted or sandboxed iframe previews
        },
      });
    } else if (import.meta.env.DEV) {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          registrations.forEach((registration) => {
            void registration.unregister();
          });
        })
        .catch(() => {
          // Ignore SecurityError in restricted contexts
        });
    }
  }
} catch {
  // Ignore SecurityError when accessing serviceWorker in restricted contexts
}

createRoot(document.getElementById('root')!).render(<App />);

