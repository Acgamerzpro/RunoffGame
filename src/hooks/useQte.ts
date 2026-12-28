import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/GameProvider';
import { triggerQte, submitQteResult, resolveQte } from '../lib/api';
import { startBleProximity, QTE_TRIGGER_MS } from '../lib/bleProximity';
import type { Player } from '../types';

type Args = {
  enabled: boolean;
  player: Player;
};

export type QteStatus = {
  /** Seconds the closest peer has been near. */
  nearSeconds: number;
  /** True while the QTE overlay should be shown. */
  active: boolean;
  /** True once this player has reported a result. */
  submitted: boolean;
  /** Report this player's QTE result. */
  submitResult: (result: 'win' | 'lose') => void;
  /** Last error, if Bluetooth could not start. */
  error: string | null;
};

export function useQte({ enabled, player }: Args): QteStatus {
  const { game } = useGame();
  const [nearSeconds, setNearSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submittedFor, setSubmittedFor] = useState<number | null>(null);
  const triggeredForRef = useRef<number | null>(null);

  const qte = game?.qte ?? null;
  const active = Boolean(qte && !qte.resolved && qte.results?.[player.id] === undefined);
  const submitted = Boolean(qte && submittedFor === qte.triggeredAt);

  // Start Bluetooth proximity detection.
  useEffect(() => {
    if (!enabled || !game || game.status !== 'active' || !player.role) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      stop = await startBleProximity({
        role: player.role as 'hunter' | 'runner',
        onProgress: (seconds) => {
          if (!cancelled) setNearSeconds(seconds);
        },
        onNear: () => {
          if (cancelled) return;
          const at = Date.now();
          if (triggeredForRef.current !== null && at - triggeredForRef.current < QTE_TRIGGER_MS) {
            return;
          }
          triggeredForRef.current = at;
          void triggerQte(game.code).catch(() => {
            triggeredForRef.current = null;
          });
        },
        onUnavailable: (reason) => {
          if (!cancelled) setError(reason);
        },
      });
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [enabled, game?.code, game?.status, player.role]);

  // Settle the QTE once both sides have reported.
  useEffect(() => {
    if (!game || !qte || qte.resolved) return;
    const results = qte.results ?? {};
    const hunterResult = game.hunterId ? results[game.hunterId] : undefined;
    const runner = Object.values(game.players ?? {}).find(
      (entry) => entry.role === 'runner' && entry.status === 'active' && results[entry.id],
    );
    if (!hunterResult || !runner) return;
    void resolveQte(game.code, game).catch(() => undefined);
  }, [game, qte]);

  const submitResult = (result: 'win' | 'lose') => {
    if (submitted || !game || !qte) return;
    setSubmittedFor(qte.triggeredAt);
    void submitQteResult(game.code, player.id, result).catch(() => {
      setSubmittedFor(null);
    });
  };

  return {
    nearSeconds,
    active,
    submitted,
    submitResult,
    error,
  };
}

export { QTE_TRIGGER_MS };
