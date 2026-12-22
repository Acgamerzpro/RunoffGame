import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { newPlayerId } from '../lib/ids';

const STORAGE_KEY = 'runoff.session.v1';

export type Session = {
  playerId: string;
  name: string;
  gameCode: string | null;
};

type SessionValue = {
  session: Session;
  loading: boolean;
  setProfile: (patch: Partial<Pick<Session, 'name' | 'gameCode'>>) => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

function emptySession(): Session {
  return { playerId: newPlayerId(), name: '', gameCode: null };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(emptySession);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!cancelled && raw) {
          const parsed = JSON.parse(raw) as Partial<Session>;
          setSession({
            playerId: parsed.playerId || newPlayerId(),
            name: typeof parsed.name === 'string' ? parsed.name : '',
            gameCode: typeof parsed.gameCode === 'string' ? parsed.gameCode : null,
          });
        }
      } catch {
        // A corrupt blob just means a fresh identity.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session)).catch(() => undefined);
  }, [session, loading]);

  const setProfile = useCallback<SessionValue['setProfile']>(async (patch) => {
    setSession((current) => ({ ...current, ...patch }));
  }, []);

  const value = useMemo<SessionValue>(
    () => ({ session, loading, setProfile }),
    [session, loading, setProfile],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
