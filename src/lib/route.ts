import type { Game, Player } from '../types';

export type AppRoute = '/' | '/lobby' | '/reveal' | '/game' | '/spectator' | '/end';

/**
 * Resolve where a player should be, given the current game state.
 * Screens call this through `useRouteGuard` so a phone always lands on the
 * screen that matches the hunt.
 */
export function resolveRoute(
  game: Game | null,
  player: Player | null,
  revealed: boolean,
): AppRoute {
  if (!game || !player) return '/';
  if (game.status === 'lobby') return '/lobby';
  if (game.status === 'ended') return '/end';
  if (player.status === 'eliminated') return '/spectator';
  if (!player.role) return '/';
  if (!revealed) return '/reveal';
  return '/game';
}
