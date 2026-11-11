import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { connectRealtime, disconnectRealtime } from '../api/socket';
import { tokenStorage, pendingOtpStorage, PendingOtp } from './tokenStorage';
import { getMe } from '../api/auth';
import { ApiError, setUnauthorizedHandler } from '../api/client';

type Status = 'loading' | 'signedOut' | 'signedIn';
type Ctx = {
  status: Status;
  pending: PendingOtp | null;
  /** Signed in but no name yet (a brand-new account): the app shows "Create your account" before Home. */
  needsProfile: boolean;
  signIn: (token: string, opts?: { needsProfile?: boolean }) => Promise<void>;
  completeProfile: () => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);
export const useAuth = () => {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [pending, setPending] = useState<PendingOtp | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);

  const signOut = useCallback(async () => {
    await tokenStorage.clear();
    setNeedsProfile(false);
    setStatus('signedOut');
  }, []);

  const signIn = useCallback(async (token: string, opts?: { needsProfile?: boolean }) => {
    await tokenStorage.set(token);
    await pendingOtpStorage.clear();
    setNeedsProfile(!!opts?.needsProfile);
    setStatus('signedIn');
  }, []);

  const completeProfile = useCallback(() => setNeedsProfile(false), []);

  useEffect(() => {
    setUnauthorizedHandler(() => { void signOut(); });
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  // Restore session on launch (min splash time so it doesn't flash).
  useEffect(() => {
    (async () => {
      const minDelay = new Promise((r) => setTimeout(r, 900));
      let next: Status = 'signedOut';
      const token = await tokenStorage.get();
      if (token) {
        try {
          const { user } = await getMe();
          setNeedsProfile(user.profileComplete === false); // left the app before finishing sign-up
          next = 'signedIn';
        } catch (e) {
          // Keep the session through network failures; drop it only if the server rejects it.
          if (e instanceof ApiError && e.status === 0) next = 'signedIn';
          else await tokenStorage.clear();
        }
      } else {
        setPending(await pendingOtpStorage.get());
      }
      await minDelay;
      setStatus(next);
    })();
  }, []);

  useEffect(() => {
    if (status === 'signedIn') void connectRealtime();
    else disconnectRealtime();
  }, [status]);

  const value = useMemo(
    () => ({ status, pending, needsProfile, signIn, completeProfile, signOut }),
    [status, pending, needsProfile, signIn, completeProfile, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
