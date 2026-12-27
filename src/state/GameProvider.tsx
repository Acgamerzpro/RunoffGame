import { onValue, ref } from 'firebase/database';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { isFirebaseConfigured } from '../config';
import { db, DB_PATHS } from '../firebase';
import { evaluateEnd, savePushToken } from '../lib/api';
import { registerPushToken, prepareNotifications } from '../lib/notifications';
import type { FeedEntry, Game, LiveLocation, Player } from '../types';
import { useSession } from './SessionProvider';

type GameValue = {
  game: Game | null;
  player: Player | null;
  live: Record<string, LiveLocation>;
  feed: Record<string, FeedEntry>;
  loading: boolean;
  error: string | null;
  isHost: boolean;
  revealed: boolean;
  acknowledgeReveal: () => void;
};

const GameContext = createContext<GameValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const code = session.gameCode;

  const [game, setGame] = useState<Game | null>(null);
  const [live, setLive] = useState<Record<string, LiveLocation>>({});
  const [feed, setFeed] = useState<Record<string, FeedEntry>>({});
  // The code whose first snapshot has arrived. `loading` is derived from it so
  // a new code counts as loading on the very first render, before effects run.
  const [loadedCode, setLoadedCode] = useState<string | null>(null);
  const loading = Boolean(code) && loadedCode !== code;
  const [error, setError] = useState<string | null>(null);
  const [revealedFor, setRevealedFor] = useState<string | null>(null);

  useEffect(() => {
    setGame(null);
    setLive({});
    setFeed({});
    setError(null);
    setLoadedCode(null);

    if (!code || !isFirebaseConfigured) {
      return;
    }

    const database = db();
    const unsubscribers = [
      onValue(
        ref(database, DB_PATHS.game(code)),
        (snapshot) => {
          setGame(snapshot.exists() ? (snapshot.val() as Game) : null);
          setLoadedCode(code);
        },
        (err) => {
          setError(err.message);
          setLoadedCode(code);
        },
      ),
      onValue(ref(database, DB_PATHS.live(code)), (snapshot) => {
        setLive((snapshot.val() as Record<string, LiveLocation> | null) ?? {});
      }),
      onValue(ref(database, DB_PATHS.feed(code)), (snapshot) => {
        setFeed((snapshot.val() as Record<string, FeedEntry> | null) ?? {});
      }),
    ];

    return () => {
      for (const unsubscribe of unsubscribers) unsubscribe();
    };
  }, [code]);

  useEffect(() => {
    if (!code) return;
    void prepareNotifications();
  }, [code]);

  useEffect(() => {
    if (!code || game?.status !== 'active') return;
    let cancelled = false;
    (async () => {
      const token = await registerPushToken();
      if (!cancelled && token) {
        await savePushToken(session.playerId, token).catch(() => undefined);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, game?.status, session.playerId]);

  const isHost = Boolean(game && game.hostId === session.playerId);

  useEffect(() => {
    if (!game || !isHost) return;
    void evaluateEnd(game.code, game).catch(() => undefined);
  }, [game, isHost]);

  const player = game ? game.players?.[session.playerId] ?? null : null;
  const revealKey = game ? `${game.code}:${game.startedAt ?? 0}` : null;
  const revealed = Boolean(revealKey && revealedFor === revealKey);

  const acknowledgeReveal = useCallback(() => {
    if (revealKey) setRevealedFor(revealKey);
  }, [revealKey]);

  const value = useMemo<GameValue>(
    () => ({ game, player, live, feed, loading, error, isHost, revealed, acknowledgeReveal }),
    [game, player, live, feed, loading, error, isHost, revealed, acknowledgeReveal],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameValue {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGame must be used inside GameProvider');
  return value;
}
