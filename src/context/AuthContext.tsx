import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, createGoogleSheetsProvider, db, googleProvider, testConnection } from '../lib/firebase';
import {
  BOOTSTRAPPED_OWNER_EMAIL,
  PermissionKey,
  SystemBootstrap,
  UserAccount,
  UserRole,
} from '../types/ffa';
import { bootstrapSuperAdmin, ensureBootstrappedOwnerProfile } from '../lib/dbService';

interface AuthContextValue {
  user: User | null;
  userProfile: UserAccount | null;
  authReady: boolean;
  connectionOk: boolean;
  bootstrap: SystemBootstrap | null;
  bootstrapLoading: boolean;
  role: UserRole | 'public';
  permissions: PermissionKey[];
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isModerator: boolean;
  isStaff: boolean;
  hasPermission: (perm: PermissionKey) => boolean;
  signInWithGoogle: () => Promise<void>;
  connectGoogleSheets: () => Promise<string | null>;
  getSheetsAccessToken: () => string | null;
  clearSheetsAccessToken: () => void;
  sheetsTokenReady: boolean;
  logout: () => Promise<void>;
  claimFirstSuperAdmin: (name: string) => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

// Strict in-memory token cache (never stored in localStorage/sessionStorage)
let cachedSheetsAccessToken: string | null = null;

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [connectionOk, setConnectionOk] = useState(true);
  const [bootstrap, setBootstrap] = useState<SystemBootstrap | null>(null);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sheetsTokenReady, setSheetsTokenReady] = useState(false);

  useEffect(() => {
    testConnection().then((ok) => setConnectionOk(ok));

    const bootRef = doc(db, 'systemConfig', 'bootstrap');
    getDoc(bootRef)
      .then((snap) => {
        setBootstrap(snap.exists() ? (snap.data() as SystemBootstrap) : null);
      })
      .catch(() => {
        setBootstrap(null);
      })
      .finally(() => setBootstrapLoading(false));

    let unsubUserDoc: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }

      setUser(firebaseUser);

      if (!firebaseUser) {
        cachedSheetsAccessToken = null;
        setSheetsTokenReady(false);
        setUserProfile(null);
        setAuthReady(true);
        return;
      }

      if (
        firebaseUser.email &&
        firebaseUser.emailVerified &&
        firebaseUser.email.toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL.toLowerCase()
      ) {
        try {
          await ensureBootstrappedOwnerProfile(
            firebaseUser.uid,
            firebaseUser.displayName || 'Super Admin',
            firebaseUser.email
          );
        } catch (err) {
          console.error('Owner profile check failed:', err);
        }
      }

      unsubUserDoc = onSnapshot(
        doc(db, 'users', firebaseUser.uid),
        (snap) => {
          if (snap.exists()) {
            setUserProfile(snap.data() as UserAccount);
          } else {
            setUserProfile(null);
          }
          setAuthReady(true);
        },
        () => {
          setUserProfile(null);
          setAuthReady(true);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubUserDoc) unsubUserDoc();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (cred?.accessToken) {
        cachedSheetsAccessToken = cred.accessToken;
        setSheetsTokenReady(true);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in failed.';
      setAuthError(msg);
      throw error;
    }
  }, []);

  const connectGoogleSheets = useCallback(async (): Promise<string | null> => {
    setAuthError(null);
    try {
      const provider = createGoogleSheetsProvider(auth.currentUser?.email);
      const result = await signInWithPopup(auth, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (!cred?.accessToken) {
        throw new Error('Could not obtain Google Sheets permission token. Please try again.');
      }
      cachedSheetsAccessToken = cred.accessToken;
      setSheetsTokenReady(true);
      return cred.accessToken;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google Sheets authorization failed.';
      setAuthError(msg);
      throw error;
    }
  }, []);

  const getSheetsAccessToken = useCallback(() => cachedSheetsAccessToken, []);

  const clearSheetsAccessToken = useCallback(() => {
    cachedSheetsAccessToken = null;
    setSheetsTokenReady(false);
  }, []);

  const logout = useCallback(async () => {
    cachedSheetsAccessToken = null;
    setSheetsTokenReady(false);
    await signOut(auth);
  }, []);

  const claimFirstSuperAdmin = useCallback(
    async (name: string) => {
      if (!user || !user.email || !user.emailVerified) {
        throw new Error('Please sign in with a verified Google account first.');
      }
      await bootstrapSuperAdmin({
        uid: user.uid,
        name: name.trim() || user.displayName || 'Super Admin',
        email: user.email,
      });
      const bootSnap = await getDoc(doc(db, 'systemConfig', 'bootstrap'));
      setBootstrap(bootSnap.exists() ? (bootSnap.data() as SystemBootstrap) : null);
    },
    [user]
  );

  const isVerifiedOwner =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL.toLowerCase();

  const effectiveRole: UserRole | 'public' = userProfile
    ? userProfile.status === 'active'
      ? userProfile.role
      : 'member'
    : isVerifiedOwner
      ? 'super_admin'
      : 'public';

  const isSuperAdmin = effectiveRole === 'super_admin';
  const isAdmin = isSuperAdmin || effectiveRole === 'admin';
  const isModerator = effectiveRole === 'moderator';
  const isStaff = isAdmin || isModerator;

  const permissions: PermissionKey[] = isSuperAdmin
    ? [
        'manage_members',
        'add_deposits',
        'approve_payments',
        'add_expenses',
        'manage_finances',
        'manage_activities',
        'manage_gallery',
        'manage_events',
        'manage_notices',
        'manage_reports',
        'manage_settings',
        'manage_payment_settings',
        'view_audit_logs',
        'manage_roles',
      ]
    : userProfile?.status === 'active'
      ? userProfile.permissions || []
      : [];

  const hasPermission = useCallback(
    (perm: PermissionKey) => {
      if (isSuperAdmin) return true;
      if (!isStaff) return false;
      return permissions.includes(perm);
    },
    [isSuperAdmin, isStaff, permissions]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        authReady,
        connectionOk,
        bootstrap,
        bootstrapLoading,
        role: effectiveRole,
        permissions,
        isSuperAdmin,
        isAdmin,
        isModerator,
        isStaff,
        hasPermission,
        signInWithGoogle,
        connectGoogleSheets,
        getSheetsAccessToken,
        clearSheetsAccessToken,
        sheetsTokenReady,
        logout,
        claimFirstSuperAdmin,
        authError,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
