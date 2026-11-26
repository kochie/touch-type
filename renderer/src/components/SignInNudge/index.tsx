"use client";

import React, { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/pro-regular-svg-icons";
import { useUser } from "@/lib/supabase-provider";
import { useResults } from "@/lib/result-provider";
import { ModalType, useModal } from "@/lib/modal-provider";
import { trackFunnelEvent } from "@/lib/analytics";
import { parseDismissedAt, shouldShowSignInNudge } from "@/lib/signin-nudge";

const STORAGE_KEY = "signinNudgeDismissedAt";

function readDismissedAt(): number | null {
  try {
    return parseDismissedAt(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function writeDismissedAt(ms: number) {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(ms));
  } catch {
    // Storage blocked (private mode etc.): the nudge is hidden for this mount only.
  }
}

/**
 * Keyboard safety: the typing area listens for keydown on `window` and the
 * user types Space and Enter, which activate a focused button. These buttons
 * therefore never keep focus: mousedown's default (which focuses) is
 * prevented, and any focus that still arrives is blurred immediately.
 */
const noFocus = {
  tabIndex: -1,
  onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
  onFocus: (e: React.FocusEvent<HTMLElement>) => e.currentTarget.blur(),
};

export default function SignInNudge(): React.JSX.Element | null {
  const { user, isLoading } = useUser();
  const { results } = useResults();
  const { setModal } = useModal();

  // Render nothing until mounted: storage and the clock only exist on the client.
  const [mounted, setMounted] = useState(false);
  const [dismissedAtMs, setDismissedAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const shownTracked = useRef(false);

  useEffect(() => {
    setDismissedAtMs(readDismissedAt());
    setNowMs(Date.now());
    setMounted(true);
  }, []);

  const localResultCount = results.length;
  const visible =
    mounted &&
    shouldShowSignInNudge({
      isSignedIn: !!user,
      isAuthLoading: isLoading,
      localResultCount,
      dismissedAtMs,
      nowMs,
    });

  useEffect(() => {
    if (visible && !shownTracked.current) {
      shownTracked.current = true;
      trackFunnelEvent("signin_nudge_shown");
    }
  }, [visible]);

  if (!visible) return null;

  const accept = (modal: ModalType.SIGN_IN | ModalType.SIGN_UP) => {
    trackFunnelEvent("signin_nudge_accepted");
    setModal(modal, "signin_nudge");
  };

  const dismiss = () => {
    const now = Date.now();
    writeDismissedAt(now);
    setDismissedAtMs(now);
    setNowMs(now);
    trackFunnelEvent("signin_nudge_dismissed");
  };

  const noun = localResultCount === 1 ? "session" : "sessions";

  // Zero-height anchor sitting at the bottom edge of the canvas: the nudge is
  // absolutely positioned inside it, so it takes no layout space (the page is a
  // vertically centred, height-bounded column) and cannot move the words or
  // keyboard. It occupies the empty strip under the keyboard drawing.
  return (
    <div className="relative h-0">
      <div
        role="status"
        className="absolute inset-x-0 bottom-3 mx-auto flex w-fit max-w-[calc(100vw-2rem)] flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-xl border border-slate-300 bg-white/80 px-4 py-2 text-sm text-slate-700 shadow-sm backdrop-blur dark:border-white/10 dark:bg-slate-900/80 dark:text-slate-200"
      >
        <span>
          Sign in to save your {localResultCount} {noun} and keep your streak
        </span>
        <button
          type="button"
          {...noFocus}
          onClick={() => accept(ModalType.SIGN_IN)}
          className="rounded-md bg-sky-600 px-3 py-1 font-medium text-white hover:bg-sky-500"
        >
          Sign in
        </button>
        <button
          type="button"
          {...noFocus}
          onClick={() => accept(ModalType.SIGN_UP)}
          className="rounded-md border border-slate-300 px-3 py-1 font-medium hover:bg-slate-100 dark:border-white/20 dark:hover:bg-white/10"
        >
          Sign up
        </button>
        <button
          type="button"
          {...noFocus}
          onClick={dismiss}
          aria-label="Dismiss"
          className="rounded-md px-2 py-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
        >
          <FontAwesomeIcon icon={faXmark} />
        </button>
      </div>
    </div>
  );
}
