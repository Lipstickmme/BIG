import '@fontsource-variable/outfit/wght.css';
import '@fontsource/bagel-fat-one/latin.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';

// After an update the old page may ask for a file that is gone. One refresh gets the new version.
addEventListener('vite:preloadError', () => {
  try { if (Date.now() - Number(sessionStorage.getItem('gibisbig-refreshed')) < 60_000) return; sessionStorage.setItem('gibisbig-refreshed', String(Date.now())); } catch { return; }
  location.reload();
});

createRoot(document.getElementById('root')!).render(<App />);
