import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
import {
  createTestUser,
  deleteTestUser,
  signInUI,
  uniqueEmail,
  uniquePassword,
  DB_URL,
} from "./helpers/users";

/**
 * One client_sessions row per app launch, recorded by the renderer's
 * SessionTracker via the record-session edge function.
 *
 * Needs `supabase functions serve record-session --no-verify-jwt` running
 * against the local stack in addition to the usual e2e environment.
 *
 * Sessions are recorded as soon as consent is resolved, so a signed-out load
 * would record an anonymous row. Tests that need a signed-in send therefore
 * sign in WITHOUT the desktop bridge first, then add the bridge stub and
 * reload (a later launch of an already signed-in app).
 */

const INSTALL_ID_KEY = "touch-typer-install-id";
const AUTH_KEY = "touch-typer-auth";

interface Bridge {
  launchId: string;
  installId: string;
}

async function addBridge(context: BrowserContext, { launchId, installId }: Bridge) {
  await context.addInitScript(
    ({ launchId, installId, INSTALL_ID_KEY }) => {
      try {
        localStorage.setItem(INSTALL_ID_KEY, installId);
      } catch {
        /* ignore */
      }
      // Minimal bridge: getClientInfo plus the no-op listeners the providers
      // call unconditionally at mount when a bridge exists.
      (window as unknown as { electronAPI: unknown }).electronAPI = {
        onDeepLink: () => () => {},
        offDeepLink: () => {},
        onNavigate: () => () => {},
        offNavigate: () => {},
        launchedWithDeepLink: async () => false,
        getClientInfo: async () => ({
          launchId,
          appVersion: "3.0.18",
          platform: "macos",
          osVersion: "15.6.0",
          arch: "arm64",
          releaseChannel: "stable",
          distribution: "direct",
        }),
      };
    },
    { launchId, installId, INSTALL_ID_KEY },
  );
}

function trackRecordRequests(page: Page): { count: () => number } {
  let n = 0;
  page.on("request", (r) => {
    if (r.url().includes("/functions/v1/record-session") && r.method() === "POST") n++;
  });
  return { count: () => n };
}

test.describe("session tracking", () => {
  const password = uniquePassword();
  const userIds: string[] = [];
  const installIds: string[] = [];
  let db: Client;

  test.beforeAll(async () => {
    db = new Client({ connectionString: DB_URL });
    await db.connect();
  });

  test.afterAll(async () => {
    if (installIds.length) {
      await db.query("DELETE FROM public.client_sessions WHERE install_id = ANY($1)", [installIds]);
    }
    await db.end();
    for (const id of userIds) await deleteTestUser(id);
  });

  async function newUser(prefix: string) {
    const email = uniqueEmail(prefix);
    const user = await createTestUser(email, password);
    userIds.push(user.id);
    return { id: user.id, email };
  }

  function newIds(): Bridge {
    const installId = randomUUID();
    installIds.push(installId);
    return { launchId: randomUUID(), installId };
  }

  async function countRows(installId: string): Promise<number> {
    const { rows } = await db.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM public.client_sessions WHERE install_id = $1",
      [installId],
    );
    return Number(rows[0].n);
  }

  /** Sign in with no desktop bridge (records nothing), then register the bridge for later loads. */
  async function signInThenAddBridge(page: Page, context: BrowserContext, email: string, ids: Bridge) {
    await page.goto("/");
    await signInUI(page, email, password);
    await addBridge(context, ids);
  }

  test("records the launch once settings resolve", async ({ page, context }) => {
    const user = await newUser("e2e-sess");
    const ids = newIds();
    await signInThenAddBridge(page, context, user.email, ids);
    await page.reload();

    await expect
      .poll(() => countRows(ids.installId), { timeout: 15_000 })
      .toBe(1);
    const { rows } = await db.query(
      "SELECT user_id, app_version, platform, distribution, release_channel FROM public.client_sessions WHERE install_id = $1",
      [ids.installId],
    );
    expect(rows).toEqual([
      {
        user_id: user.id,
        app_version: "3.0.18",
        platform: "macos",
        distribution: "direct",
        release_channel: "stable",
      },
    ]);
  });

  test("sends nothing when analytics is off", async ({ page, context, browser }) => {
    const user = await newUser("e2e-sess-off");
    const ids = newIds();
    await db.query(
      `INSERT INTO public.settings (user_id, analytics) VALUES ($1, false)
       ON CONFLICT (user_id) DO UPDATE SET analytics = false`,
      [user.id],
    );

    // Signed in, cloud opt-out, localStorage still carries the default.
    await signInThenAddBridge(page, context, user.email, ids);
    const requests = trackRecordRequests(page);
    await page.reload();
    await page.waitForTimeout(5_000);
    expect(await countRows(ids.installId)).toBe(0);
    expect(requests.count()).toBe(0);

    // Fresh browser context: empty localStorage except the auth session, so the
    // cloud row is the only source of the opt-out (pins the opt-out race).
    const authValue = await page.evaluate((k) => localStorage.getItem(k), AUTH_KEY);
    expect(authValue).toBeTruthy();
    const fresh = await (browser as Browser).newContext({ timezoneId: "Australia/Melbourne" });
    try {
      await fresh.addInitScript(
        ({ k, v }) => {
          try {
            if (!localStorage.getItem(k)) localStorage.setItem(k, v);
            sessionStorage.setItem("firstTimeOpen", "seen");
          } catch {
            /* ignore */
          }
        },
        { k: AUTH_KEY, v: authValue as string },
      );
      await addBridge(fresh, ids);
      const freshPage = await fresh.newPage();
      const freshRequests = trackRecordRequests(freshPage);
      await freshPage.goto("/");
      await expect(freshPage.getByTitle("Account")).toBeVisible({ timeout: 15_000 });
      await freshPage.waitForTimeout(5_000);
      expect(await countRows(ids.installId)).toBe(0);
      expect(freshRequests.count()).toBe(0);
    } finally {
      await fresh.close();
    }

    // Local opt-out while signed out.
    const local = await (browser as Browser).newContext({ timezoneId: "Australia/Melbourne" });
    try {
      await local.addInitScript(() => {
        try {
          localStorage.setItem("settings", JSON.stringify({ analytics: false }));
          sessionStorage.setItem("firstTimeOpen", "seen");
        } catch {
          /* ignore */
        }
      });
      await addBridge(local, ids);
      const localPage = await local.newPage();
      const localRequests = trackRecordRequests(localPage);
      await localPage.goto("/");
      await localPage.waitForTimeout(5_000);
      expect(await countRows(ids.installId)).toBe(0);
      expect(localRequests.count()).toBe(0);
    } finally {
      await local.close();
    }
  });

  test("reload does not add a row", async ({ page, context }) => {
    const user = await newUser("e2e-sess-reload");
    const ids = newIds();
    await signInThenAddBridge(page, context, user.email, ids);
    await page.reload();
    await expect.poll(() => countRows(ids.installId), { timeout: 15_000 }).toBe(1);

    // Same launch, renderer reloaded: the client must not even attempt a resend.
    const requests = trackRecordRequests(page);
    await page.reload();
    await page.waitForTimeout(5_000);
    expect(requests.count()).toBe(0);
    expect(await countRows(ids.installId)).toBe(1);
  });

  test("a signed-out opt-out survives an in-session sign-in", async ({ page, context }) => {
    const user = await newUser("e2e-sess-signin-off");
    const ids = newIds();
    // New accounts get a settings row with analytics defaulting to true.
    const before = await db.query<{ analytics: boolean }>(
      "SELECT analytics FROM public.settings WHERE user_id = $1",
      [user.id],
    );
    expect(before.rows).toEqual([{ analytics: true }]);

    // Local opt-out while signed out, with the bridge present for this launch.
    await context.addInitScript(() => {
      try {
        if (localStorage.getItem("settings") === null) {
          localStorage.setItem("settings", JSON.stringify({ analytics: false }));
        }
      } catch {
        /* ignore */
      }
    });
    await addBridge(context, ids);
    const requests = trackRecordRequests(page);
    await page.goto("/");
    await signInUI(page, user.email, password);

    // Cloud settings loaded after sign-in: the opt-out wins and is pushed up.
    // Soft, so a regression still reports the send assertions below.
    await expect
      .configure({ soft: true })
      .poll(
        async () => {
          const { rows } = await db.query<{ analytics: boolean }>(
            "SELECT analytics FROM public.settings WHERE user_id = $1",
            [user.id],
          );
          return rows[0]?.analytics;
        },
        { timeout: 15_000 },
      )
      .toBe(false);
    await page.waitForTimeout(5_000);
    expect(await countRows(ids.installId)).toBe(0);
    expect(requests.count()).toBe(0);
    const local = await page.evaluate(() => JSON.parse(localStorage.getItem("settings") || "{}").analytics);
    expect(local).toBe(false);
  });

  test("does nothing without the desktop bridge", async ({ page }) => {
    const user = await newUser("e2e-sess-nobridge");
    const installId = randomUUID();
    installIds.push(installId);
    await page.context().addInitScript(
      ({ k, v }) => {
        try {
          localStorage.setItem(k, v);
        } catch {
          /* ignore */
        }
      },
      { k: INSTALL_ID_KEY, v: installId },
    );
    const requests = trackRecordRequests(page);
    await page.goto("/");
    await signInUI(page, user.email, password);
    await page.waitForTimeout(5_000);
    expect(await countRows(installId)).toBe(0);
    expect(requests.count()).toBe(0);
  });
});
