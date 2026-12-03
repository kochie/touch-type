"use client";

import { useEffect, useState } from "react";
import { useSupabase } from "./supabase-provider";
import { ghostFrame, parseGhost, type GhostPoint } from "./pvp-ghost";

export function useOpponentGhost(
  roundId: string | undefined,
  opponentId: string | null,
  passageLength: number,
  startedAt: number | null,
  visible: boolean,
) {
  const { supabase } = useSupabase();
  const [replay, setReplay] = useState<{ roundId: string; points: GhostPoint[] } | null>(null);
  const [frame, setFrame] = useState<{ roundId: string; position: number } | null>(null);
  const points = replay && replay.roundId === roundId ? replay.points : null;

  useEffect(() => {
    if (!roundId || !opponentId || !passageLength) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const { data, error } = await supabase.from("pvp_round_ghosts")
          .select("points").eq("round_id", roundId).eq("player_id", opponentId)
          .abortSignal(controller.signal).maybeSingle();
        if (error || controller.signal.aborted || !data) return;
        const trace = parseGhost(data.points, passageLength);
        if (trace) setReplay({ roundId, points: trace });
      } catch {
        // Old backend, network unavailable, or no replay: normal challenge.
      }
    })();
    return () => controller.abort();
  }, [supabase, roundId, opponentId, passageLength]);

  useEffect(() => {
    if (!roundId || !points || startedAt === null || !visible) return;
    let timeout: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = performance.now() - startedAt;
      const { position, nextAt } = ghostFrame(points, now);
      setFrame({ roundId, position });
      // Use the absolute clock so sleep/backgrounding can't accumulate drift.
      if (nextAt !== undefined) timeout = setTimeout(tick, Math.max(1, Math.ceil(nextAt - now)));
    };
    tick();
    return () => clearTimeout(timeout);
  }, [roundId, points, startedAt, visible]);

  return {
    available: points !== null,
    position: visible && points
      ? (startedAt === null ? 0 : frame?.roundId === roundId ? frame?.position ?? 0 : 0)
      : null,
  };
}
