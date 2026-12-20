import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import MenuPage from './components/MenuPage';
import PosShell from './components/Pos';
import Login from './components/Login';
import { initAuth, authStore } from './lib/auth';
import { navigate, usePath } from './lib/router';
import { useMem } from './lib/mem';
import { BRAND } from './config';
import './styles.css';

document.title = `${BRAND.name} · Jar Cakes`;

initAuth();

function Guarded({ tab }: { tab: 'counter' | 'collect' }) {
  const { status } = useMem(authStore);
  useEffect(() => {
    if (status === 'out') navigate('/', true);
  }, [status]);
  if (status !== 'in') return <p className="gate">Checking sign-in…</p>;
  return <PosShell tab={tab} />;
}

function LoginRoute() {
  const { status } = useMem(authStore);
  useEffect(() => {
    if (status === 'in') navigate('/pos', true);
  }, [status]);
  if (status === 'in') return null;
  return <Login />;
}

function App() {
  const path = usePath();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  if (path === '/pos') return <Guarded tab="counter" />;
  if (path === '/collect') return <Guarded tab="collect" />;
  if (path === '/login') return <LoginRoute />;
  return <MenuPage />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
