import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

try {
  if (
    import.meta.env.PROD &&
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator
  ) {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Ignore SecurityError in restricted or sandboxed iframe previews
      },
    });
  }
} catch {
  // Ignore SecurityError when accessing serviceWorker in restricted contexts
}

createRoot(document.getElementById('root')!).render(<App />);

