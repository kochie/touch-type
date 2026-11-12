"use client";

import { useEffect, useRef } from "react";
import { getSupabaseClient } from "./supabase-client";
import { useAnalyticsConsent } from "./settings_hook";

export const INSTALL_ID_KEY = "touch-typer-install-id";
/** Remembers the last launch we attempted to record, so renderer reloads in the same launch do not resend. */
export const LAST_LAUNCH_KEY = "touch-typer-last-session-launch";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readInstallId(): string {
  try {
    const existing = localStorage.getItem(INSTALL_ID_KEY);
    // A corrupted or tampered value is replaced, not sent.
    if (existing && UUID_RE.test(existing)) return existing;
    const created = crypto.randomUUID();
    localStorage.setItem(INSTALL_ID_KEY, created);
    return created;
  } catch {
    // Storage unavailable: per-load random id (never a hardware id).
    return crypto.randomUUID();
  }
}

/**
 * Records one `client_sessions` row per app launch via the `record-session`
 * edge function. Sends nothing until the analytics preference is resolved and
 * enabled, nothing without the desktop bridge, and never retries or surfaces
 * failures. The Supabase client attaches the user's access token when there is
 * a session, otherwise the anon key. Sign-in later does not trigger a resend.
 */
export function SessionTracker(): null {
  const { resolved, enabled } = useAnalyticsConsent();
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (!resolved || attemptedRef.current) return;
    if (!enabled) {
      // Opted out when the preference resolved: this launch is decided. A later
      // flip (e.g. cloud settings loading after sign-in) must not send.
      attemptedRef.current = true;
      return;
    }
    const getClientInfo = window.electronAPI?.getClientInfo;
    if (!getClientInfo) return;
    attemptedRef.current = true;

    void (async () => {
      try {
        const info = await window.electronAPI?.getClientInfo?.();
        if (!info?.launchId) return;
        try {
          if (localStorage.getItem(LAST_LAUNCH_KEY) === info.launchId) return;
          localStorage.setItem(LAST_LAUNCH_KEY, info.launchId);
        } catch {
          // Storage unavailable: fall back to the per-mount guard only.
        }
        const { error } = await getSupabaseClient().functions.invoke("record-session", {
          body: {
            sessionId: info.launchId,
            installId: readInstallId(),
            appVersion: info.appVersion,
            platform: info.platform,
            osVersion: info.osVersion,
            arch: info.arch,
            releaseChannel: info.releaseChannel,
            distribution: info.distribution,
          },
        });
        // invoke() reports failures in `error` rather than throwing.
        if (error) console.debug("session-tracker: record failed", error);
      } catch (err) {
        console.debug("session-tracker: record failed", err);
      }
    })();
  }, [resolved, enabled]);

  return null;
}
