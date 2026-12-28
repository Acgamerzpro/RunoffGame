export type GeoPoint = { lat: number; lng: number };

export type MapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

export type CircleZone = { type: 'circle'; center: GeoPoint; radiusM: number };
export type PolygonZone = { type: 'polygon'; points: GeoPoint[] };
export type Zone = CircleZone | PolygonZone;

export type PlayerRole = 'hunter' | 'runner';
export type PlayerStatus = 'active' | 'eliminated';
export type EliminationReason = 'boundary' | 'qte';

export type Player = {
  id: string;
  name: string;
  role: PlayerRole | null;
  status: PlayerStatus;
  joinedAt: number;
  spectating: boolean;
  eliminationReason?: EliminationReason | null;
  eliminatedAt?: number | null;
  eliminatedBy?: string | null;
  switchedToHunter?: boolean;
};

export type GameSettings = {
  /** "Close proximity" distance for the runner warning. */
  proximityM: number;
  /** Continuous minutes of proximity before the runner's phone warns. */
  proximityMinutes: number;
  /** Grace period after crossing the boundary before elimination. */
  boundaryGraceSec: number;
  /** How often a runner's position reaches the Hunter, in minutes. */
  broadcastMinutes: number;
  /** Round length. Runners survive if time runs out. */
  durationMinutes: number;
  maxPlayers: number;
};

export type GameStatus = 'lobby' | 'active' | 'ended';
export type Winner = 'hunter' | 'runner';

export type GameEvent = {
  at: number;
  type: 'start' | 'elimination' | 'end' | 'switch';
  text: string;
  playerId?: string;
};

export type Game = {
  code: string;
  hostId: string;
  status: GameStatus;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  winner: Winner | null;
  zone: Zone | null;
  hunterId: string | null;
  settings: GameSettings;
  players: Record<string, Player>;
  qte?: {
    triggeredAt: number;
    results?: Record<string, 'win' | 'lose'>;
    resolved?: boolean;
  };
  events?: Record<string, GameEvent>;
};

export type LiveLocation = {
  lat: number;
  lng: number;
  at: number;
  role: PlayerRole | null;
  status: PlayerStatus;
  accuracy?: number | null;
};

export type FeedEntry = {
  lat: number;
  lng: number;
  at: number;
};

export type Position = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};
