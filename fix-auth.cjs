const fs = require('fs');
let code = fs.readFileSync('src/components/AuthContext.tsx', 'utf8');

if (!code.includes("import { auth } from '../lib/firebase'")) {
  code = code.replace("import { db } from '../lib/firebase';", "import { db, auth } from '../lib/firebase';\nimport { signInAnonymously, onAuthStateChanged } from 'firebase/auth';");
}

let effectCode = `  useEffect(() => {
    let unsubscribe = () => {};
    
    const initAuth = async () => {
      try {
        const userCredential = await signInAnonymously(auth);
        const firebaseUser = userCredential.user;
        const defaultUser = { uid: firebaseUser.uid, email: 'user4', role: 'user' as const, displayName: 'user4' };
        setUser({ uid: firebaseUser.uid, email: 'user4' });
        setUserProfile(defaultUser);
        localStorage.setItem('autotds_custom_user', JSON.stringify(defaultUser));
      } catch (e) {
        console.error("Auth init failed", e);
      } finally {
        setLoading(false);
      }
    };

    initAuth();

    return () => unsubscribe();
  }, []);`;

code = code.replace(/useEffect\(\(\) => \{[\s\S]*?\}, \[\]\);/, effectCode);
fs.writeFileSync('src/components/AuthContext.tsx', code);
