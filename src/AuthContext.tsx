import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  AppModuleId,
  CrudAction,
  CustomRoleDefinition,
  ModulePermissionMatrix,
  UserPermissions,
  UserRole,
} from '../types';
import {
  deriveAssignedModules,
  deriveLegacyPermissions,
  getDefaultModulePermissionsForRole,
  resolveModulePermissions,
} from './Settings/rbacConfig';
import {
  getRbacHeaders,
  getStoredSessionToken,
  setStoredSessionToken,
} from '../utils/rbacApi';

export interface UserProfile {
  uid: string;
  email: string;
  username?: string;
  role: UserRole;
  displayName?: string;
  assignedModules?: string[];
  modulePermissions?: Partial<ModulePermissionMatrix>;
  status?: 'active' | 'suspended';
  lastLogin?: string;
  lastPasswordChange?: string | null;
  mustChangePassword?: boolean;
  permissions?: UserPermissions | null;
  pin?: string | null;
  password?: string | null;
}

async function connectFirebaseGoogleUser(): Promise<{ uid: string; email: string | null }> {
  if (auth.currentUser) {
    return { uid: auth.currentUser.uid, email: auth.currentUser.email };
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(auth, provider);
  return { uid: credential.user.uid, email: credential.user.email };
}

export async function hashPassword(password: string): Promise<string> {
  if (!password) return '';
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function buildProfileFromServerUser(serverUser: any, rolesList: CustomRoleDefinition[] = []): UserProfile {
  const role = (serverUser?.role as UserRole) || 'user';
  const matrix = resolveModulePermissions({
    role,
    assignedModules: serverUser?.assignedModules,
    modulePermissions: serverUser?.modulePermissions,
    permissions: serverUser?.permissions,
  }, rolesList);

  return {
    uid: serverUser?.id || serverUser?.uid || 'local-admin',
    email: serverUser?.email || 'intern.spogen@gmail.com',
    username: serverUser?.username || 'SpogenTDS',
    role,
    displayName: serverUser?.displayName || serverUser?.username || 'User',
    assignedModules: deriveAssignedModules(matrix, role),
    modulePermissions: matrix,
    status: serverUser?.status === 'suspended' ? 'suspended' : 'active',
    lastLogin: serverUser?.lastLogin || new Date().toISOString(),
    lastPasswordChange: serverUser?.lastPasswordChange || null,
    mustChangePassword: Boolean(serverUser?.mustChangePassword),
    permissions: deriveLegacyPermissions(matrix, role),
  };
}

interface AuthContextType {
  user: { uid: string; email: string } | null;
  userProfile: UserProfile | null;
  loading: boolean;
  isCloudConnected: boolean;
  cloudEmail: string | null;
  connectGoogleCloudSync: () => Promise<boolean>;
  isAdmin: boolean;
  isManager: boolean;
  isRnd: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canSoftDelete: boolean;
  canRestore: boolean;
  canPermanentDelete: boolean;
  modulePermissions: ModulePermissionMatrix;
  roles: CustomRoleDefinition[];
  setRoles: React.Dispatch<React.SetStateAction<CustomRoleDefinition[]>>;
  canAccessModule: (moduleName: string) => boolean;
  hasModulePermission: (moduleId: AppModuleId | string, action: CrudAction) => boolean;
  updateUserProfile: (profile: Partial<UserProfile>) => Promise<void>;
  refreshSessionProfile: () => Promise<void>;
  showAuthModal: boolean;
  setShowAuthModal: (show: boolean) => void;
  signIn: () => Promise<void>;
  signUp: () => Promise<void>;
  logout: () => Promise<void>;
  loginWithUsernameAndPassword: (username: string, password: string, adminSecurityPassword?: string) => Promise<boolean>;
  changeLoginCredentials: (currentPassword: string, username: string, password: string) => Promise<void>;
  changeOwnPassword: (currentPassword: string, newPassword: string, username?: string) => Promise<void>;
}

const DEFAULT_EMPTY_MATRIX = getDefaultModulePermissionsForRole('viewer');

const AuthContext = createContext<AuthContextType>({
  user: null,
  userProfile: null,
  loading: true,
  isCloudConnected: false,
  cloudEmail: null,
  connectGoogleCloudSync: async () => false,
  isAdmin: false,
  isManager: false,
  isRnd: false,
  canAdd: false,
  canEdit: false,
  canSoftDelete: false,
  canRestore: false,
  canPermanentDelete: false,
  modulePermissions: DEFAULT_EMPTY_MATRIX,
  roles: [],
  setRoles: () => {},
  canAccessModule: () => false,
  hasModulePermission: () => false,
  updateUserProfile: async () => {},
  refreshSessionProfile: async () => {},
  showAuthModal: true,
  setShowAuthModal: () => {},
  signIn: async () => {},
  signUp: async () => {},
  logout: async () => {},
  loginWithUsernameAndPassword: async () => false,
  changeLoginCredentials: async () => {},
  changeOwnPassword: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<{ uid: string; email: string } | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [roles, setRoles] = useState<CustomRoleDefinition[]>([]);
  const [isCloudConnected, setIsCloudConnected] = useState<boolean>(false);
  const [cloudEmail, setCloudEmail] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);

  const unsubscribeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser && !fbUser.isAnonymous) {
        setIsCloudConnected(true);
        setCloudEmail(fbUser.email || null);
      } else {
        setIsCloudConnected(false);
        setCloudEmail(null);
      }
    });
    return () => unsub();
  }, []);

  const connectGoogleCloudSync = useCallback(async (): Promise<boolean> => {
    const connected = await connectFirebaseGoogleUser();
    setIsCloudConnected(true);
    setCloudEmail(connected.email);
    return true;
  }, []);

  const refreshSessionProfile = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', {
        credentials: 'same-origin',
        headers: getRbacHeaders(),
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.authenticated === false) {
        localStorage.removeItem('autotds_custom_user');
        setStoredSessionToken(null);
        setUser(null);
        setUserProfile(null);
        setShowAuthModal(true);
        return;
      }
      if (data && data.authenticated && data.user) {
        const nextRoles = Array.isArray(data.roles) ? data.roles : [];
        if (nextRoles.length > 0) setRoles(nextRoles);
        const authoritative = buildProfileFromServerUser(data.user, nextRoles);
        localStorage.setItem('autotds_custom_user', JSON.stringify(authoritative));
        setUser({ uid: authoritative.uid, email: authoritative.email });
        setUserProfile(authoritative);
        setShowAuthModal(false);
      }
    } catch {
      // Preserve offline/local state if server momentarily unreachable
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      const savedCustomSession = localStorage.getItem('autotds_custom_user');
      const storedToken = getStoredSessionToken();

      // Always verify authoritative session with the server on startup
      try {
        const res = await fetch('/api/auth/session', {
          credentials: 'same-origin',
          headers: getRbacHeaders(),
          cache: 'no-store',
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (data && data.authenticated && data.user) {
            const nextRoles = Array.isArray(data.roles) ? data.roles : [];
            if (nextRoles.length > 0) setRoles(nextRoles);
            const authoritative = buildProfileFromServerUser(data.user, nextRoles);
            localStorage.setItem('autotds_custom_user', JSON.stringify(authoritative));
            setUser({ uid: authoritative.uid, email: authoritative.email });
            setUserProfile(authoritative);
            setShowAuthModal(false);
            setLoading(false);
            return;
          }
          // Server explicitly reports unauthenticated -> show login screen
          localStorage.removeItem('autotds_custom_user');
          setStoredSessionToken(null);
          setUser(null);
          setUserProfile(null);
          setShowAuthModal(true);
          setLoading(false);
          return;
        }
      } catch (err) {
        console.warn('Could not reach auth session endpoint:', err);
      }

      // Only fall back to cached session if both user profile & token exist and server was unreachable
      if (savedCustomSession && storedToken && !cancelled) {
        try {
          const parsed = JSON.parse(savedCustomSession);
          const restoredProfile = buildProfileFromServerUser(parsed);
          setUser({ uid: restoredProfile.uid, email: restoredProfile.email });
          setUserProfile(restoredProfile);
          setShowAuthModal(false);
          setLoading(false);
          return;
        } catch {
          localStorage.removeItem('autotds_custom_user');
          setStoredSessionToken(null);
        }
      }

      if (!cancelled) {
        setUser(null);
        setUserProfile(null);
        setShowAuthModal(true);
        setLoading(false);
      }
    };

    restoreSession();

    return () => {
      cancelled = true;
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
      }
    };
  }, []);

  const isActive = Boolean(userProfile && userProfile.status !== 'suspended');
  const isAdmin = isActive && userProfile?.role === 'admin';
  const isManager = isActive && (userProfile?.role === 'manager' || userProfile?.role === 'rnd');
  const isRnd = isActive && userProfile?.role === 'rnd';

  const modulePermissions = useMemo(
    () => resolveModulePermissions(userProfile, roles),
    [userProfile, roles],
  );

  const legacyPerms = useMemo(
    () => deriveLegacyPermissions(modulePermissions, userProfile?.role || 'viewer'),
    [modulePermissions, userProfile?.role],
  );

  const canPermanentDelete = isAdmin;
  const canSoftDelete = isActive && (isAdmin || legacyPerms.canDelete);
  const canRestore = isActive && (isAdmin || legacyPerms.canRestore);
  const canAdd = isActive && (isAdmin || legacyPerms.canAdd);
  const canEdit = isActive && (isAdmin || legacyPerms.canEdit);

  const hasModulePermission = useCallback(
    (moduleId: AppModuleId | string, action: CrudAction): boolean => {
      if (!userProfile || userProfile.status === 'suspended') return false;
      if (userProfile.role === 'admin') return true;
      if (moduleId === 'settings' || moduleId === 'admin') return false;
      const entry = modulePermissions[moduleId as AppModuleId];
      if (!entry) return false;
      return Boolean(entry[action]);
    },
    [userProfile, modulePermissions],
  );

  const canAccessModule = useCallback(
    (moduleName: string): boolean => {
      if (!userProfile || userProfile.status === 'suspended') return false;
      if (userProfile.role === 'admin') return true;
      if (moduleName === 'admin' || moduleName === 'settings') return false;
      return Boolean(modulePermissions[moduleName as AppModuleId]?.view);
    },
    [userProfile, modulePermissions],
  );

  const loginWithUsernameAndPassword = async (
    usernameInput: string,
    passwordInput: string,
    _adminSecurityPassword?: string,
  ): Promise<boolean> => {
    const username = usernameInput.trim();
    const password = passwordInput;

    if (!username || !password) {
      throw new Error('Username and password are required.');
    }

    const response = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
      cache: 'no-store',
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || 'Invalid username or password.');
    }

    if (result.sessionToken) {
      setStoredSessionToken(result.sessionToken);
    }
    if (!result.user) {
      throw new Error('Server did not return a user profile.');
    }

    const nextRoles = Array.isArray(result.roles) ? result.roles : roles;
    if (Array.isArray(result.roles)) setRoles(result.roles);
    const authoritative = buildProfileFromServerUser(result.user, nextRoles);

    localStorage.setItem('autotds_custom_user', JSON.stringify(authoritative));
    setUser({ uid: authoritative.uid, email: authoritative.email });
    setUserProfile(authoritative);
    setShowAuthModal(false);
    return true;
  };

  const changeLoginCredentials = async (
    currentPassword: string,
    username: string,
    password: string,
  ): Promise<void> => {
    if (!userProfile) throw new Error('You must be signed in to change login settings.');
    const response = await fetch('/api/auth/change-credentials', {
      method: 'POST',
      credentials: 'same-origin',
      headers: getRbacHeaders(),
      body: JSON.stringify({ currentPassword, username, password }),
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not update login credentials.');

    localStorage.removeItem('autotds_custom_user');
    setStoredSessionToken(null);
    setUser(null);
    setUserProfile(null);
    setIsCloudConnected(false);
    setShowAuthModal(true);
  };

  const changeOwnPassword = async (
    currentPassword: string,
    newPassword: string,
    username?: string,
  ): Promise<void> => {
    if (!userProfile) throw new Error('You must be signed in to change your password.');
    const response = await fetch('/api/auth/change-password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: getRbacHeaders(),
      body: JSON.stringify({
        currentPassword,
        newPassword,
        username: username || userProfile.username,
      }),
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not update password.');

    if (result.sessionToken) {
      setStoredSessionToken(result.sessionToken);
    }
    if (result.user) {
      const nextRoles = Array.isArray(result.roles) ? result.roles : roles;
      if (Array.isArray(result.roles)) setRoles(result.roles);
      const authoritative = buildProfileFromServerUser(result.user, nextRoles);
      localStorage.setItem('autotds_custom_user', JSON.stringify(authoritative));
      setUser({ uid: authoritative.uid, email: authoritative.email });
      setUserProfile(authoritative);
    }
  };

  const updateUserProfile = async (updates: Partial<UserProfile>) => {
    if (!userProfile) return;
    const updated = { ...userProfile, ...updates };
    setUserProfile(updated);
    localStorage.setItem('autotds_custom_user', JSON.stringify(updated));
    if (user?.uid && auth?.currentUser?.uid) {
      try {
        await setDoc(doc(db, 'users', user.uid), updated, { merge: true });
      } catch (e) {
        console.error('Error updating user profile in Firestore:', e);
      }
    }
  };

  const logout = async () => {
    try {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
      try {
        const response = await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: getRbacHeaders(),
          cache: 'no-store',
        });
        if (!response.ok) {
          console.warn('Server did not confirm logout:', response.status);
        }
      } catch (error) {
        console.error('Could not clear the server login session:', error);
      }
      localStorage.removeItem('autotds_custom_user');
      setStoredSessionToken(null);
      if (auth && auth.currentUser) {
        await signOut(auth);
      }
      setUser(null);
      setUserProfile(null);
      setIsCloudConnected(false);
      setShowAuthModal(true);
    } catch (e) {
      console.error('Logout failed:', e);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        loading,
        isCloudConnected,
        cloudEmail,
        connectGoogleCloudSync,
        isAdmin,
        isManager,
        isRnd,
        canAdd,
        canEdit,
        canSoftDelete,
        canRestore,
        canPermanentDelete,
        modulePermissions,
        roles,
        setRoles,
        canAccessModule,
        hasModulePermission,
        updateUserProfile,
        refreshSessionProfile,
        showAuthModal,
        setShowAuthModal,
        signIn: async () => {},
        signUp: async () => {},
        logout,
        loginWithUsernameAndPassword,
        changeLoginCredentials,
        changeOwnPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
