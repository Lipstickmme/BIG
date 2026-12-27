import '@fontsource-variable/outfit/wght.css';
import '@fontsource/bagel-fat-one/latin.css';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';

createRoot(document.getElementById('root')!).render(<App />);
