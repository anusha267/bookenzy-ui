import { useState } from 'react';
import { Session } from '../api';
import { loadSession, saveSession } from '../session';

export function useSession() {
  const [session, setSession] = useState<Session | null>(loadSession);
  const signIn = (s: Session) => {
    saveSession(s);
    setSession(s);
  };
  const signOut = () => {
    saveSession(null);
    setSession(null);
  };
  return { session, signIn, signOut };
}
