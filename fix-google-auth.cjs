const fs = require('fs');

// 1. Update AuthContext.tsx
let contextCode = fs.readFileSync('src/components/AuthContext.tsx', 'utf8');

contextCode = contextCode.replace(
  "import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';",
  "import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut } from 'firebase/auth';"
);

let effectCode = `
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const uid = firebaseUser.uid;
        const email = firebaseUser.email || '';
        
        let profile = { uid, email, role: 'user' as const, displayName: firebaseUser.displayName || 'User' };
        
        try {
          const docSnap = await getDoc(doc(db, 'users', uid));
          if (docSnap.exists()) {
            profile = docSnap.data() as UserProfile;
          } else {
            await setDoc(doc(db, 'users', uid), profile, { merge: true });
          }
        } catch (e) {
          console.error("Failed to fetch/create user profile in Firestore", e);
        }
        
        setUser({ uid, email });
        setUserProfile(profile);
      } else {
        setUser(null);
        setUserProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);
`;

contextCode = contextCode.replace(/useEffect\(\(\) => \{[\s\S]*?\}, \[\]\);/, effectCode.trim());

let signinCode = `
  const signIn = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (e) {
      console.error(e);
      throw e;
    }
  };

  const signUp = async () => {
    await signIn();
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (e) {
      console.error(e);
    }
  };
`;

contextCode = contextCode.replace(/const signIn = async \([\s\S]*?setUserProfile\(null\);\n\s*\};/, signinCode.trim());
contextCode = contextCode.replace("signIn: (username: string, pass: string) => Promise<void>;", "signIn: () => Promise<void>;");
contextCode = contextCode.replace("signUp: (username: string, pass: string, role?: 'admin' | 'user') => Promise<void>;", "signUp: () => Promise<void>;");

fs.writeFileSync('src/components/AuthContext.tsx', contextCode);

// 2. Update AuthModal.tsx
let modalCode = fs.readFileSync('src/components/AuthModal.tsx', 'utf8');

let newModalCode = `
import React, { useState } from 'react';
import { useAuth } from './AuthContext';
import { Shield } from 'lucide-react';

export const AuthModal: React.FC = () => {
  const { signIn } = useAuth();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signIn();
    } catch (err: any) {
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-neutral-200">
        <div className="bg-emerald-900 px-6 py-8 text-white text-center">
          <div className="w-14 h-14 bg-emerald-800 rounded-xl mx-auto flex items-center justify-center mb-4 shadow-inner">
            <Shield className="w-7 h-7 text-emerald-300" />
          </div>
          <h2 className="text-2xl font-bold tracking-wide">AutoTDS Enterprise</h2>
          <p className="text-sm text-emerald-300 mt-2">Secure Cloud Workspace</p>
        </div>
        
        <div className="p-8 space-y-6 text-center">
          {error && (
            <div className="bg-red-50 text-red-700 p-3 rounded-lg text-xs font-medium border border-red-200">
              {error}
            </div>
          )}
          
          <p className="text-neutral-600 text-sm">
            Sign in with your Google account to securely access your Technical Data Sheets, materials, and processes across all your devices.
          </p>

          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 bg-white border-2 border-neutral-200 hover:border-emerald-500 hover:bg-emerald-50 text-neutral-800 font-semibold py-3 px-4 rounded-xl transition-all shadow-sm disabled:opacity-50"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            {loading ? 'Connecting...' : 'Sign in with Google'}
          </button>
        </div>
      </div>
    </div>
  );
};
`;

fs.writeFileSync('src/components/AuthModal.tsx', newModalCode.trim());
