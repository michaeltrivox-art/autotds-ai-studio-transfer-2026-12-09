import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './components/AuthContext';
import { AuthModal } from './components/AuthModal';
import { useAuth } from './components/AuthContext';
import './index.css';

function MainApp() {
  const { loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-900 flex items-center justify-center text-white">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs font-bold text-neutral-400">Loading AutoTDS Enterprise Workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <App />
      <AuthModal />
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  </StrictMode>,
);
