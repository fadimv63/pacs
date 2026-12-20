import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import MenuPage from './components/MenuPage';
import PosShell from './components/Pos';
import './styles.css';

function useRoute() {
  const [h, setH] = useState(() => window.location.hash);
  useEffect(() => {
    const f = () => setH(window.location.hash);
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return h.replace(/^#\/?/, '') || 'home';
}

function App() {
  const route = useRoute();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);
  if (route.startsWith('pos')) return <PosShell tab="counter" />;
  if (route.startsWith('collect')) return <PosShell tab="collect" />;
  return <MenuPage />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
