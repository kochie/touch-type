"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

// Cloudflare Turnstile rejects the packaged app's app:// origin (error 110200),
// so the widget runs on the website (src/app/turnstile/route.ts in
// touch-typer.kochie.io) inside an iframe and posts the token back to us.
//
// The site key is only the on/off switch here: the key itself lives with the
// hosted page. With it unset this is inert: no iframe renders and getToken()
// is undefined, so auth calls behave as they did before captcha was enabled.
const ENABLED = !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const EMBED_URL =
  process.env.NEXT_PUBLIC_TURNSTILE_EMBED_URL ??
  "https://touch-typer.kochie.io/turnstile";
const EMBED_ORIGIN = new URL(EMBED_URL).origin;

// Don't leave the form hanging if the widget can't produce a token, but give
// the user time to finish a challenge when Cloudflare asks for one.
const TOKEN_TIMEOUT_MS = 5000;
const CHALLENGE_TIMEOUT_MS = 60000;

type EmbedMessage = {
  source: "tt-turnstile";
  type: "token" | "interactive" | "expired" | "error";
  token?: string;
};

/**
 * Turnstile for Supabase Auth's captcha protection.
 *
 * Tokens are single use. Call reset() after every auth request that consumed one.
 */
export function useCaptcha() {
  const frame = useRef<HTMLIFrameElement>(null);
  const token = useRef<string | null>(null);
  const failed = useRef(false);
  const interactive = useRef(false);
  const waiters = useRef<Array<() => void>>([]);
  const [showChallenge, setShowChallenge] = useState(false);

  useEffect(() => {
    if (!ENABLED) return;
    const onMessage = (e: MessageEvent<EmbedMessage>) => {
      // Only trust our own iframe, served from the expected origin.
      if (e.origin !== EMBED_ORIGIN) return;
      if (e.source !== frame.current?.contentWindow) return;
      if (e.data?.source !== "tt-turnstile") return;

      switch (e.data.type) {
        case "token":
          token.current = e.data.token ?? null;
          failed.current = false;
          interactive.current = false;
          setShowChallenge(false);
          break;
        case "interactive":
          interactive.current = true;
          setShowChallenge(true);
          break;
        case "expired":
          token.current = null;
          break;
        case "error":
          failed.current = true;
          setShowChallenge(false);
          break;
      }
      waiters.current.splice(0).forEach((wake) => wake());
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const getToken = useCallback(async (): Promise<string | undefined> => {
    if (!ENABLED) return undefined;
    const started = Date.now();
    while (!token.current && !failed.current) {
      const limit = interactive.current
        ? CHALLENGE_TIMEOUT_MS
        : TOKEN_TIMEOUT_MS;
      const remaining = limit - (Date.now() - started);
      // Let the request go out without a token so Supabase returns its own
      // captcha error rather than the form hanging.
      if (remaining <= 0) return undefined;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, remaining);
        waiters.current.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    return token.current ?? undefined;
  }, []);

  const reset = useCallback(() => {
    token.current = null;
    failed.current = false;
    interactive.current = false;
    setShowChallenge(false);
    frame.current?.contentWindow?.postMessage(
      { source: "tt-turnstile-parent", type: "reset" },
      EMBED_ORIGIN,
    );
  }, []);

  // Invisible unless Cloudflare needs the user to interact, then it expands.
  const captcha: ReactNode = ENABLED ? (
    <iframe
      ref={frame}
      src={EMBED_URL}
      title="Human verification"
      aria-hidden={!showChallenge}
      tabIndex={showChallenge ? 0 : -1}
      className={
        showChallenge
          ? "h-[70px] w-full border-0"
          : "pointer-events-none absolute h-0 w-0 border-0"
      }
    />
  ) : null;

  return { captcha, getToken, reset };
}
