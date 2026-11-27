"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useCallback, useRef, type ReactNode } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/**
 * Cloudflare Turnstile for Supabase Auth's captcha protection. With no site
 * key configured this is inert: no widget renders and getToken() is undefined,
 * so auth calls behave exactly as they did before captcha was enabled.
 *
 * Tokens are single use. Call reset() after every auth request that consumed one.
 */
export function useCaptcha() {
  const ref = useRef<TurnstileInstance>(null);

  const captcha: ReactNode = SITE_KEY ? (
    <Turnstile
      ref={ref}
      siteKey={SITE_KEY}
      options={{ appearance: "interaction-only", theme: "auto" }}
    />
  ) : null;

  const getToken = useCallback(async (): Promise<string | undefined> => {
    if (!SITE_KEY) return undefined;
    try {
      return await ref.current?.getResponsePromise();
    } catch {
      // Widget errored or timed out. Let the request go out without a token so
      // Supabase returns its own captcha error rather than the form hanging.
      return undefined;
    }
  }, []);

  const reset = useCallback(() => ref.current?.reset(), []);

  return { captcha, getToken, reset };
}
