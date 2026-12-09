import React, { useState } from 'react';
import { useAuth } from './AuthContext';
import { Lock, User, Eye, EyeOff, AlertCircle } from 'lucide-react';

export const AuthModal: React.FC = () => {
  const { loginWithUsernameAndPassword, showAuthModal, setShowAuthModal, userProfile } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!showAuthModal) return null;

  // If there is no authenticated profile, we enforce full screen block mode
  const isMandatory = !userProfile;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const u = username.trim();
    const p = password;
    if (!u || !p) {
      setError('Both username and password are required.');
      return;
    }

    setLoading(true);
    try {
      const success = await loginWithUsernameAndPassword(u, p);
      if (success) {
        setUsername('');
        setPassword('');
        setError('');
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${isMandatory ? 'bg-neutral-950/95 backdrop-blur-md' : 'bg-black/60 backdrop-blur-xs'}`}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-neutral-200 relative animate-in fade-in zoom-in duration-200">
        
        {/* If not mandatory (i.e., user is already logged in and just triggered the login modal), show Close button */}
        {!isMandatory && (
          <button
            onClick={() => setShowAuthModal(false)}
            className="absolute top-4 right-4 text-neutral-400 hover:text-neutral-600 p-1.5 rounded-full hover:bg-neutral-100 transition-colors z-10"
            title="Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}

        <div className="bg-emerald-900 px-6 py-8 text-white text-center select-none relative">
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-500" />
          <div className="w-14 h-14 bg-emerald-800 rounded-2xl mx-auto flex items-center justify-center mb-4 shadow-inner border border-emerald-700">
            <span className="text-2xl font-black tracking-tighter text-white">s</span>
          </div>
          <h2 className="text-2xl font-black tracking-tight flex items-center justify-center gap-1.5">
            Spogen
            <svg className="w-5 h-5 text-emerald-400 fill-current shrink-0" viewBox="0 0 24 24">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
            </svg>
          </h2>
          <p className="text-xs text-emerald-300 font-semibold tracking-wider uppercase mt-1">TDS DASHBOARD</p>
        </div>

        <div className="p-8 space-y-6">
          {error && (
            <div className="bg-rose-50 text-rose-800 p-3.5 rounded-xl text-xs font-semibold border border-rose-150 text-left flex items-start gap-2.5 animate-in fade-in slide-in-from-top-1">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="space-y-4 text-left">
            <div>
              <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-widest mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Enter username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loading}
                  required
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-xs text-neutral-800 font-bold bg-neutral-50"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black text-neutral-500 uppercase tracking-widest mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  required
                  className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-xs text-neutral-800 font-bold bg-neutral-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 focus:outline-none"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-2.5 px-4 rounded-xl transition-all shadow-md active:scale-[0.98] disabled:opacity-50 mt-4 text-xs cursor-pointer select-none"
            >
              {loading ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>

          <div className="pt-2 text-center select-none">
            <span className="text-[10px] text-neutral-400 font-medium">
              Enterprise Secure Login Core. No unsolicited tracking or public oauth.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
