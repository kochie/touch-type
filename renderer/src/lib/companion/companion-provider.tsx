"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSettings } from "@/lib/settings_hook";
import { metrics } from "@/lib/metrics";
import { claimOnce, isRepeat, shouldDismissOnKey } from "./gate";
import type { CompanionMessage } from "./types";

const AUTO_DISMISS_MS = 8000;

interface Shown {
  message: CompanionMessage;
  shownAtMs: number;
}

interface CompanionApi {
  /** Show a message. Ignored when the companion is off or the line repeats. */
  say(message: CompanionMessage, options?: { onceKey?: string }): void;
  dismiss(): void;
}

/** What the overlay needs on top of the public API. */
interface CompanionInternal extends CompanionApi {
  message: CompanionMessage | null;
  /** Pause the auto-dismiss timer, e.g. while the pointer is over the bubble. */
  setHovering(hovering: boolean): void;
}

const CompanionContext = createContext<CompanionInternal | null>(null);

export function CompanionProvider({ children }: { children: React.ReactNode }) {
  const settings = useSettings();
  const enabled = settings.companion;
  const [shown, setShown] = useState<Shown | null>(null);
  const [hovering, setHovering] = useState(false);
  const lastTextRef = useRef<string | null>(null);
  const claimedRef = useRef<Set<string>>(new Set());

  const shownRef = useRef<Shown | null>(null);
  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  const dismiss = useCallback(() => {
    if (!shownRef.current) return;
    shownRef.current = null;
    metrics.count("companion.dismissed");
    setShown(null);
  }, []);

  const say = useCallback<CompanionApi["say"]>(
    (message, options) => {
      if (!enabled) return;
      if (isRepeat(lastTextRef.current, message.text)) return;
      if (options?.onceKey && !claimOnce(claimedRef.current, options.onceKey)) return;
      lastTextRef.current = message.text;
      setShown({ message, shownAtMs: Date.now() });
      metrics.count("companion.shown", 1, {
        tone: message.tone,
        source: message.source,
      });
    },
    [enabled],
  );

  // A bubble that disappears under the pointer never sends mouseleave.
  useEffect(() => {
    setHovering(false);
  }, [shown]);

  // Turning the companion off clears whatever it was saying.
  useEffect(() => {
    if (!enabled) setShown(null);
  }, [enabled]);

  // The next keystroke after a run starts the next one, so the bubble goes.
  useEffect(() => {
    if (!shown) return;
    const { shownAtMs } = shown;
    const onKeyDown = () => {
      if (shouldDismissOnKey(shownAtMs, Date.now())) dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shown, dismiss]);

  // Auto-dismiss, paused while the pointer is over the bubble.
  useEffect(() => {
    if (!shown || hovering) return;
    const timer = window.setTimeout(dismiss, AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [shown, hovering, dismiss]);

  const value = useMemo<CompanionInternal>(
    () => ({
      say,
      dismiss,
      message: shown?.message ?? null,
      setHovering,
    }),
    [say, dismiss, shown],
  );

  return (
    <CompanionContext.Provider value={value}>{children}</CompanionContext.Provider>
  );
}

function useCompanionInternal(): CompanionInternal {
  const ctx = useContext(CompanionContext);
  if (!ctx) throw new Error("useCompanion must be used inside CompanionProvider");
  return ctx;
}

export function useCompanion(): CompanionApi {
  const { say, dismiss } = useCompanionInternal();
  return useMemo(() => ({ say, dismiss }), [say, dismiss]);
}

/** For the overlay component only. */
export { useCompanionInternal };
