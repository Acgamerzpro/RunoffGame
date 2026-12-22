import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { resolveRoute, type AppRoute } from '../lib/route';
import { useGame } from '../state/GameProvider';

/** Keeps a phone on the screen that matches the current hunt state. */
export function useRouteGuard(current: AppRoute): void {
  const { game, player, revealed, loading } = useGame();

  useEffect(() => {
    if (loading) return;
    const target = resolveRoute(game, player, revealed);
    if (target !== current) router.replace(target as Href);
  }, [current, game, player, revealed, loading]);
}
