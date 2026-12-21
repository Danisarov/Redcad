import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  ALLOWED_WORK_DOMAIN,
  OperationType,
  auth,
  db,
  googleWorkProvider,
  handleFirestoreError,
  isAuthorizedWorkEmail,
} from '../lib/firebase';

export type AuditAction =
  | 'login'
  | 'logout'
  | 'plan_create'
  | 'plan_update'
  | 'plan_delete'
  | 'plan_import'
  | 'body_edit'
  | 'cad_edit'
  | 'pdf_export';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  isSigningIn: boolean;
  isAdmin: boolean;
  signInWithWorkGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  recordAuditEvent: (params: {
    action: AuditAction;
    summary: string;
    planId?: string;
    planName?: string;
    details?: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const recordAuditEvent = useCallback(
    async (params: {
      action: AuditAction;
      summary: string;
      planId?: string;
      planName?: string;
      details?: string;
    }) => {
      const current = auth.currentUser;
      if (!current || !current.email || !isAuthorizedWorkEmail(current.email)) {
        return;
      }
      if (!current.emailVerified) return;

      const payload: Record<string, unknown> = {
        companyDomain: ALLOWED_WORK_DOMAIN,
        userId: current.uid,
        userName: (current.displayName || current.email.split('@')[0]).slice(0, 120),
        userEmail: current.email.slice(0, 160),
        action: params.action,
        summary: params.summary.slice(0, 240),
        createdAt: serverTimestamp(),
      };
      if (params.planId) payload.planId = params.planId.slice(0, 128);
      if (params.planName) payload.planName = params.planName.slice(0, 160);
      if (params.details) payload.details = params.details.slice(0, 400);

      try {
        await addDoc(collection(db, 'audit_logs'), payload);
      } catch (error) {
        // Don't crash UX when offline; log structured error for diagnostics
        console.warn('No se pudo sincronizar evento de auditoría (¿sin conexión?):', error);
      }
    },
    []
  );

  const syncUserProfile = useCallback(async (current: User) => {
    if (!current.email || !isAuthorizedWorkEmail(current.email) || !current.emailVerified) {
      return;
    }
    const userRef = doc(db, 'users', current.uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        await updateDoc(userRef, {
          displayName: (current.displayName || current.email.split('@')[0]).slice(0, 120),
          photoUrl: (current.photoURL || '').slice(0, 500),
          lastLoginAt: serverTimestamp(),
        });
      } else {
        await setDoc(userRef, {
          uid: current.uid,
          companyDomain: ALLOWED_WORK_DOMAIN,
          displayName: (current.displayName || current.email.split('@')[0]).slice(0, 120),
          email: current.email.slice(0, 160),
          photoUrl: (current.photoURL || '').slice(0, 500),
          lastLoginAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      // Allow offline sessions to continue smoothly
      if (navigator.onLine) {
        try {
          handleFirestoreError(error, OperationType.WRITE, `users/${current.uid}`);
        } catch {
          // surfaced via console
        }
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const emailOk =
          firebaseUser.emailVerified && isAuthorizedWorkEmail(firebaseUser.email);
        if (!emailOk) {
          setAuthError(
            `Acceso restringido. La cuenta "${firebaseUser.email ?? 'desconocida'}" no pertenece al dominio laboral @${ALLOWED_WORK_DOMAIN} o no está verificada.`
          );
          await signOut(auth);
          setUser(null);
          setAuthReady(true);
          return;
        }
        setUser(firebaseUser);
        setAuthError(null);
      } else {
        setUser(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithWorkGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleWorkProvider);
      const signedUser = cred.user;
      if (!signedUser.emailVerified || !isAuthorizedWorkEmail(signedUser.email)) {
        setAuthError(
          `Acceso denegado: "${signedUser.email ?? 'desconocida'}" no es una cuenta verificada @${ALLOWED_WORK_DOMAIN}.`
        );
        await signOut(auth);
        setUser(null);
        return;
      }
      setUser(signedUser);
      await syncUserProfile(signedUser);
      await recordAuditEvent({
        action: 'login',
        summary: 'Ingreso al sistema con cuenta laboral Google',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Se cerró la ventana de acceso antes de completar el inicio de sesión.');
      } else if (msg.includes('unauthorized-domain')) {
        setAuthError('Este dominio aún no está autorizado en Firebase Auth. Verifica la configuración del proyecto.');
      } else {
        setAuthError(`No se pudo iniciar sesión: ${msg}`);
      }
    } finally {
      setIsSigningIn(false);
    }
  }, [syncUserProfile, recordAuditEvent]);

  const signOutUser = useCallback(async () => {
    await recordAuditEvent({
      action: 'logout',
      summary: 'Cierre de sesión del usuario',
    });
    await signOut(auth);
    setUser(null);
  }, [recordAuditEvent]);

  const isAdmin =
    !!user?.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authError,
        isSigningIn,
        isAdmin,
        signInWithWorkGoogle,
        signOutUser,
        clearAuthError: () => setAuthError(null),
        recordAuditEvent,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
