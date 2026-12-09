const fs = require('fs');
let code = fs.readFileSync('src/components/AuthContext.tsx', 'utf8');

let signinCode = `const signIn = async (username: string, pass: string) => {
    const cleanName = username.trim().toLowerCase() || 'user4';
    const role = cleanName.includes('admin') ? 'admin' : 'user';
    
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    const uid = auth.currentUser.uid;

    const profile: UserProfile = {
      uid,
      email: cleanName,
      role,
      displayName: username.trim()
    };

    try {
      await setDoc(doc(db, 'users', uid), profile, { merge: true });
    } catch (e) { console.error(e) }

    localStorage.setItem('autotds_custom_user', JSON.stringify(profile));
    setUser({ uid, email: cleanName });
    setUserProfile(profile);
  };`;

code = code.replace(/const signIn = async \([\s\S]*?setUserProfile\(profile\);\n\s*\};/, signinCode);
fs.writeFileSync('src/components/AuthContext.tsx', code);
