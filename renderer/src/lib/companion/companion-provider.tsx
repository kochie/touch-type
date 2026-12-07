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
import {
  claimOnce,
  isRepeat,
  isTypingNow,
  messageKey,
  shouldDismissOnKey,
  TYPING_GRACE_MS,
} from "./gate";
import type { CompanionMessage } from "./types";

const AUTO_DISMISS_MS = 8000;
const RETRY_MS = 500;

interface Shown {
  message: CompanionMessage;
  shownAtMs: number;
}

interface SayOptions {
  /** Say this message at most once per session for this key. */
  onceKey?: string;
  /**
   * The caller is the end of a run, so the keystroke that just finished it
   * must not hold the message back. Everything else waits for the player to
   * stop typing and for any bubble already on screen to go.
   */
  runEnded?: boolean;
}

interface CompanionApi {
  /**
   * Show a message. Ignored when the companion is off or the same rule spoke
   * last. Passing null records a silent run, so the next message is never
   * mistaken for a repeat.
   */
  say(message: CompanionMessage | null, options?: SayOptions): void;
  dismiss(): void;
}

/** What the overlay needs on top of the public API. */
interface CompanionInternal extends CompanionApi {
  message: CompanionMessage | null;
  typing: boolean;
  /** Pause the auto-dismiss timer, e.g. while the pointer is over the bubble. */
  setHovering(hovering: boolean): void;
}

const CompanionContext = createContext<CompanionInternal | null>(null);

export function CompanionProvider({ children }: { children: React.ReactNode }) {
  const settings = useSettings();
  const enabled = settings.companion;
  const [shown, setShown] = useState<Shown | null>(null);
  const [hovering, setHovering] = useState(false);
  const [typing, setTyping] = useState(false);
  const shownRef = useRef<Shown | null>(null);
  const lastKeyRef = useRef<string | null>(null);
  const lastTypedAtRef = useRef<number | null>(null);
  const claimedRef = useRef<Set<string>>(new Set());
  const pendingRef = useRef<{ message: CompanionMessage; onceKey?: string } | null>(null);
  const retryTimerRef = useRef<number | null>(null);

  const dismiss = useCallback(() => {
    if (!shownRef.current) return;
    shownRef.current = null;
    metrics.count("companion.dismissed");
    setShown(null);
  }, []);

  const showNow = useCallback((message: CompanionMessage, onceKey?: string) => {
    if (onceKey && !claimOnce(claimedRef.current, onceKey)) return;
    lastKeyRef.current = messageKey(message);
    const next = { message, shownAtMs: Date.now() };
    shownRef.current = next;
    setShown(next);
    metrics.count("companion.shown", 1, {
      tone: message.tone,
      source: message.source,
    });
  }, []);

  const flushPending = useCallback(() => {
    retryTimerRef.current = null;
    const pending = pendingRef.current;
    if (!pending) return;
    if (isTypingNow(lastTypedAtRef.current, Date.now()) || shownRef.current) {
      retryTimerRef.current = window.setTimeout(flushPending, RETRY_MS);
      return;
    }
    pendingRef.current = null;
    showNow(pending.message, pending.onceKey);
  }, [showNow]);

  const say = useCallback<CompanionApi["say"]>(
    (message, options) => {
      if (!message) {
        lastKeyRef.current = null;
        return;
      }
      if (!enabled) return;
      if (isRepeat(lastKeyRef.current, messageKey(message))) return;
      const mustWait =
        !options?.runEnded &&
        (isTypingNow(lastTypedAtRef.current, Date.now()) || shownRef.current);
      if (mustWait) {
        pendingRef.current = { message, onceKey: options?.onceKey };
        if (retryTimerRef.current === null) {
          retryTimerRef.current = window.setTimeout(flushPending, RETRY_MS);
        }
        return;
      }
      showNow(message, options?.onceKey);
    },
    [enabled, flushPending, showNow],
  );

  // Know when the player is typing, so nothing but a run's own result speaks mid-run.
  useEffect(() => {
    if (!enabled) {
      setTyping(false);
      return;
    }
    let timer: number | undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      lastTypedAtRef.current = Date.now();
      if (
        event.metaKey || event.ctrlKey || event.altKey ||
        (event.key.length !== 1 && event.key !== "Backspace")
      ) return;
      setTyping(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setTyping(false), TYPING_GRACE_MS);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.clearTimeout(timer);
    };
  }, [enabled]);

  useEffect(
    () => () => {
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
    },
    [],
  );

  // A bubble that disappears under the pointer never sends mouseleave.
  useEffect(() => {
    setHovering(false);
  }, [shown]);

  // Turning the companion off clears whatever it was saying or about to say.
  useEffect(() => {
    if (enabled) return;
    pendingRef.current = null;
    shownRef.current = null;
    setShown(null);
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
      typing,
      setHovering,
    }),
    [say, dismiss, shown, typing],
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
