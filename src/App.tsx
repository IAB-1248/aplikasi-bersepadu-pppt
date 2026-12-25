/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { DashboardView, ServerStatus } from './components/DashboardView';
import { LoginView } from './components/LoginView';
import { recordAuditLog } from './lib/auditLog';
import {
  auth,
  isAllowedGoogleEmail,
  isGoogleOnlyUser,
} from './lib/firebase';

const RENDER_HEALTH_URL = 'https://dashboard-staff-h4bz.onrender.com/health';
const ACTIVE_AUDIT_UID_KEY = 'pppt_active_audit_uid';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<ServerStatus>('waking');
  const loggedUidRef = useRef<string | null>(null);

  const wakeRenderServer = useCallback(async () => {
    setServerStatus('waking');
    try {
      await fetch(RENDER_HEALTH_URL, {
        mode: 'no-cors',
        cache: 'no-store',
      });
      setServerStatus('ready');
    } catch {
      setServerStatus('error');
    }
  }, []);

  // Pre-warm the Render backend immediately on mount, before login completes
  useEffect(() => {
    void wakeRenderServer();
  }, [wakeRenderServer]);

  // Listen for Firebase authentication state changes, enforce allowed Google domain, and record login audit
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (
        currentUser &&
        isGoogleOnlyUser(currentUser) &&
        !isAllowedGoogleEmail(currentUser.email)
      ) {
        loggedUidRef.current = null;
        try {
          sessionStorage.removeItem(ACTIVE_AUDIT_UID_KEY);
        } catch {
          // ignore storage errors
        }
        setUnauthorizedEmail(currentUser.email ?? '');
        setUser(null);
        setAuthLoading(false);
        void signOut(auth);
        return;
      }

      if (!currentUser) {
        loggedUidRef.current = null;
        try {
          sessionStorage.removeItem(ACTIVE_AUDIT_UID_KEY);
        } catch {
          // ignore storage errors
        }
      } else {
        let alreadyRecordedInTab = loggedUidRef.current === currentUser.uid;
        try {
          if (sessionStorage.getItem(ACTIVE_AUDIT_UID_KEY) === currentUser.uid) {
            alreadyRecordedInTab = true;
          } else {
            sessionStorage.setItem(ACTIVE_AUDIT_UID_KEY, currentUser.uid);
          }
        } catch {
          // ignore storage errors
        }

        if (!alreadyRecordedInTab) {
          loggedUidRef.current = currentUser.uid;
          void recordAuditLog(currentUser, 'Log masuk');
        }
      }

      setUser(currentUser);
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-[#0F294A]" aria-hidden="true" />
          <span>Memuatkan sesi...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        unauthorizedEmail={unauthorizedEmail}
        onUnauthorizedEmail={(rejectedEmail) => setUnauthorizedEmail(rejectedEmail)}
        onClearUnauthorizedEmail={() => setUnauthorizedEmail(null)}
      />
    );
  }

  return (
    <DashboardView
      user={user}
      serverStatus={serverStatus}
      onRefreshServer={wakeRenderServer}
    />
  );
}
