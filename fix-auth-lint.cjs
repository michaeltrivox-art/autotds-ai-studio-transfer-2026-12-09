const fs = require('fs');

let code = fs.readFileSync('src/components/AuthContext.tsx', 'utf8');

code = code.replace(
  "let profile = { uid, email, role: 'user' as const, displayName: firebaseUser.displayName || 'User' };",
  "let profile: UserProfile = { uid, email, role: 'user', displayName: firebaseUser.displayName || 'User' };"
);

fs.writeFileSync('src/components/AuthContext.tsx', code);
