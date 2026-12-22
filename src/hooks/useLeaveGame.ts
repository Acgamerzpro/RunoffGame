import { router } from 'expo-router';
import { useCallback } from 'react';
import { leaveGame } from '../lib/api';
import { useGame } from '../state/GameProvider';
import { useSession } from '../state/SessionProvider';

/** Leaves the game, clears the stored code and returns home. */
export function useLeaveGame(): () => Promise<void> {
  const { session, setProfile } = useSession();
  const { game } = useGame();

  return useCallback(async () => {
    if (game) {
      await leaveGame(game.code, session.playerId).catch(() => undefined);
    }
    await setProfile({ gameCode: null });
    router.replace('/');
  }, [game, session.playerId, setProfile]);
}
