import {
  get,
  onDisconnect,
  push,
  ref,
  remove,
  runTransaction,
  set,
  update,
} from 'firebase/database';
import { db, DB_PATHS } from '../firebase';
import type {
  Game,
  GameEvent,
  GameSettings,
  Player,
  PlayerRole,
  PlayerStatus,
  Position,
  Winner,
  Zone,
} from '../types';

export const DEFAULT_SETTINGS: GameSettings = {
  proximityM: 30,
  proximityMinutes: 5,
  boundaryGraceSec: 20,
  broadcastMinutes: 10,
  durationMinutes: 60,
  maxPlayers: 10,
};

async function pushEvent(
  code: string,
  event: { type: GameEvent['type']; text: string; playerId?: string },
): Promise<void> {
  await push(ref(db(), `${DB_PATHS.game(code)}/events`), {
    at: Date.now(),
    type: event.type,
    text: event.text,
    playerId: event.playerId ?? null,
  });
}

export async function createGame(input: {
  code: string;
  hostId: string;
  hostName: string;
  settings?: Partial<GameSettings>;
}): Promise<void> {
  const existing = await get(ref(db(), DB_PATHS.game(input.code)));
  if (existing.exists()) throw new Error('That code is taken. Try hosting again.');

  const now = Date.now();
  const host: Player = {
    id: input.hostId,
    name: input.hostName,
    role: null,
    status: 'active',
    joinedAt: now,
    spectating: false,
  };
  await set(ref(db(), DB_PATHS.game(input.code)), {
    code: input.code,
    hostId: input.hostId,
    status: 'lobby',
    createdAt: now,
    startedAt: null,
    endedAt: null,
    winner: null,
    zone: null,
    hunterId: null,
    settings: { ...DEFAULT_SETTINGS, ...(input.settings ?? {}) },
    players: { [input.hostId]: host },
  });
}

export async function joinGame(code: string, playerId: string, name: string): Promise<Game> {
  const snapshot = await get(ref(db(), DB_PATHS.game(code)));
  if (!snapshot.exists()) throw new Error('No hunt with that code.');
  const game = snapshot.val() as Game;
  if (game.players && game.players[playerId]) return game;
  if (game.status !== 'lobby') throw new Error('That hunt has already started.');
  const count = Object.keys(game.players ?? {}).length;
  if (count >= (game.settings?.maxPlayers ?? 10)) throw new Error('That hunt is full.');
  await set(ref(db(), `${DB_PATHS.game(code)}/players/${playerId}`), {
    id: playerId,
    name,
    role: null,
    status: 'active',
    joinedAt: Date.now(),
    spectating: false,
  });
  return game;
}

export async function setZone(code: string, zone: Zone | null): Promise<void> {
  await update(ref(db(), DB_PATHS.game(code)), { zone });
}

export async function startGame(code: string): Promise<void> {
  const snapshot = await get(ref(db(), DB_PATHS.game(code)));
  if (!snapshot.exists()) throw new Error('That hunt is gone.');
  const game = snapshot.val() as Game;
  if (!game.zone) throw new Error('Set the zone before starting.');
  const entrants = Object.values(game.players ?? {}).filter((p) => p.status === 'active');
  if (entrants.length < 2) throw new Error('You need at least 2 players.');

  const hunter = entrants[Math.floor(Math.random() * entrants.length)];
  const updates: Record<string, unknown> = {
    [`${DB_PATHS.game(code)}/status`]: 'active',
    [`${DB_PATHS.game(code)}/startedAt`]: Date.now(),
    [`${DB_PATHS.game(code)}/hunterId`]: hunter.id,
  };
  for (const player of entrants) {
    updates[`${DB_PATHS.game(code)}/players/${player.id}/role`] =
      player.id === hunter.id ? 'hunter' : 'runner';
  }
  await update(ref(db()), updates);
  await pushEvent(code, {
    type: 'start',
    text: `${hunter.name} is the Hunter. Everyone else: run.`,
  });
}

export async function armDisconnect(code: string, playerId: string): Promise<void> {
  await onDisconnect(ref(db(), `${DB_PATHS.live(code)}/${playerId}`)).remove();
}

export async function writeLive(
  code: string,
  playerId: string,
  role: PlayerRole | null,
  status: PlayerStatus,
  position: Position,
): Promise<void> {
  await set(ref(db(), `${DB_PATHS.live(code)}/${playerId}`), {
    lat: position.latitude,
    lng: position.longitude,
    at: Date.now(),
    role,
    status,
    accuracy: position.accuracy ?? null,
  });
}

/** The 10-minute report a Runner sends to the Hunter. */
export async function broadcastFeed(
  code: string,
  playerId: string,
  position: Position,
): Promise<void> {
  await set(ref(db(), `${DB_PATHS.feed(code)}/${playerId}`), {
    lat: position.latitude,
    lng: position.longitude,
    at: Date.now(),
  });
}

export async function eliminateRunner(
  code: string,
  runner: Player,
  reason: 'boundary' | 'qte',
  by: string | null = null,
): Promise<void> {
  const claim = await runTransaction(
    ref(db(), `${DB_PATHS.game(code)}/players/${runner.id}/status`),
    (current) => (current === 'active' ? 'eliminated' : undefined),
  );
  if (!claim.committed) return;
  await update(ref(db(), `${DB_PATHS.game(code)}/players/${runner.id}`), {
    eliminatedAt: Date.now(),
    eliminatedBy: by,
    eliminationReason: reason,
  });
  await pushEvent(code, {
    type: 'elimination',
    playerId: runner.id,
    text:
      reason === 'qte'
        ? `${runner.name} lost the quick-time event.`
        : `${runner.name} left the zone.`,
  });
}

export type QteState = {
  triggeredAt: number;
  results?: Record<string, 'win' | 'lose'>;
  resolved?: boolean;
};

/** Starts the QTE for the whole hunt. Safe to call from both phones. */
export async function triggerQte(code: string): Promise<void> {
  const claim = await runTransaction(ref(db(), `${DB_PATHS.game(code)}/qte`), (current) => {
    if (current) return;
    return { triggeredAt: Date.now() };
  });
  if (!claim.committed) return;
  await pushEvent(code, {
    type: 'start',
    text: 'Two phones found each other. Quick-time event!',
  });
}

/** Records this player's QTE result. */
export async function submitQteResult(
  code: string,
  playerId: string,
  result: 'win' | 'lose',
): Promise<void> {
  await set(ref(db(), `${DB_PATHS.game(code)}/qte/results/${playerId}`), result);
}

/**
 * Settles the QTE once both the Hunter and a Runner have a result. The Runner
 * wins ties. If the Hunter wins, the Runner is eliminated.
 */
export async function resolveQte(code: string, game: Game): Promise<void> {
  const qte = game.qte;
  if (!qte || qte.resolved || !game.hunterId) return;
  const results = qte.results ?? {};
  const hunterResult = results[game.hunterId];
  if (!hunterResult) return;

  const runner = Object.values(game.players ?? {}).find(
    (entry) => entry.role === 'runner' && entry.status === 'active' && results[entry.id],
  );
  if (!runner) return;
  const runnerResult = results[runner.id];

  const claim = await runTransaction(
    ref(db(), `${DB_PATHS.game(code)}/qte/resolved`),
    (current) => (current ? undefined : true),
  );
  if (!claim.committed) return;

  if (runnerResult === 'win') {
    await pushEvent(code, {
      type: 'switch',
      playerId: runner.id,
      text: `${runner.name} won the quick-time event and slipped away.`,
    });
  } else {
    await eliminateRunner(code, runner, 'qte', game.hunterId);
  }
  await remove(ref(db(), `${DB_PATHS.game(code)}/qte`)).catch(() => undefined);
}

export async function joinTheHunt(code: string, playerId: string, name: string): Promise<void> {
  await update(ref(db(), `${DB_PATHS.game(code)}/players/${playerId}`), {
    role: 'hunter',
    status: 'active',
    spectating: false,
    switchedToHunter: true,
    eliminationReason: null,
    eliminatedAt: null,
    eliminatedBy: null,
  });
  await pushEvent(code, {
    type: 'switch',
    playerId,
    text: `${name} was out, and joined the Hunt.`,
  });
}

export async function setSpectating(
  code: string,
  playerId: string,
  spectating: boolean,
): Promise<void> {
  await update(ref(db(), `${DB_PATHS.game(code)}/players/${playerId}`), { spectating });
}

export async function evaluateEnd(code: string, game: Game): Promise<void> {
  if (game.status !== 'active') return;
  const players = Object.values(game.players ?? {});
  const runners = players.filter((p) => p.role === 'runner' && p.status === 'active');
  const startedAt = game.startedAt ?? game.createdAt;
  const timeUp = Date.now() >= startedAt + game.settings.durationMinutes * 60_000;
  if (runners.length > 0 && !timeUp) return;

  const winner: Winner = runners.length === 0 ? 'hunter' : 'runner';
  const claim = await runTransaction(ref(db(), `${DB_PATHS.game(code)}/status`), (current) =>
    current === 'active' ? 'ended' : undefined,
  );
  if (!claim.committed) return;

  await update(ref(db(), DB_PATHS.game(code)), { endedAt: Date.now(), winner });
  await pushEvent(code, {
    type: 'end',
    text:
      winner === 'hunter'
        ? 'The Hunter cleared the zone.'
        : 'Time ran out. The Runners survived.',
  });
}

export async function leaveGame(code: string, playerId: string): Promise<void> {
  await remove(ref(db(), `${DB_PATHS.live(code)}/${playerId}`)).catch(() => undefined);
  await remove(ref(db(), `${DB_PATHS.feed(code)}/${playerId}`)).catch(() => undefined);
  await remove(ref(db(), `${DB_PATHS.game(code)}/players/${playerId}`)).catch(() => undefined);

  const snapshot = await get(ref(db(), DB_PATHS.game(code))).catch(() => null);
  if (!snapshot || !snapshot.exists()) return;

  const game = snapshot.val() as Game;
  const remaining = Object.values(game.players ?? {}).sort(
    (a, b) => a.joinedAt - b.joinedAt,
  );

  if (remaining.length === 0) {
    if (game.status === 'lobby') {
      await remove(ref(db(), DB_PATHS.game(code))).catch(() => undefined);
    }
    return;
  }

  // A lobby with no host can never start; hand the controls to the next player.
  if (game.status === 'lobby' && game.hostId === playerId) {
    await update(ref(db(), DB_PATHS.game(code)), { hostId: remaining[0].id }).catch(
      () => undefined,
    );
  }
}

export async function savePushToken(playerId: string, token: string): Promise<void> {
  await set(ref(db(), DB_PATHS.pushToken(playerId)), { token, at: Date.now() });
}
