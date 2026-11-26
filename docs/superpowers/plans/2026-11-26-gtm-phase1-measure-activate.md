# GTM Phase 1: Measure and Activate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close out Phase 0, then make new signups stick: funnel events, a dismissible sign-in nudge after the first test, and three lifecycle emails with one-click unsubscribe.

**Architecture:** The renderer gets a small analytics wrapper over `fathom-client`, a pure nudge-decision module, and a nudge component mounted in `Tracker`. The backend gets one migration (setting, dedupe log, `lifecycle_emails_due()` RPC, hourly cron), two shared modules (unsubscribe token, email rendering) and two edge functions (`lifecycle-emails`, `email-unsubscribe`). Emails ship behind a dry-run flag.

**Tech Stack:** Next.js 16 static export + Electron (renderer), `fathom-client` 3.7, Supabase Postgres + pg_cron + Deno edge functions, Resend via `_shared/email.ts`, Playwright test runner (unit specs), `deno test`.

**Spec:** `touch-type/docs/superpowers/specs/2026-11-26-go-to-market-design.md` (Phase 0 and Phase 1). Phases 2 and 3 get their own plans.

## Global Constraints

- Sign-in is never forced before the first test; the nudge is dismissible and never blocks practice (spec anti-goal: no dark patterns, no forced sign-in).
- Every lifecycle email has an unsubscribe link and a real opt-out; emails must be useful (spec anti-goal).
- Lifecycle emails are welcome, a day-3 nudge for signups with no saved test, and a day-7 progress email.
- Funnel events go through Fathom events (already in both clients), no new analytics tool.
- Renderer is a static export: no dynamic routes, query params instead; `useSearchParams` needs a `<Suspense>` wrapper.
- Use `getSupabaseClient()` from `lib/supabase-client.ts`, never `createClient()`; always optional-chain `window.electronAPI?.`.
- Icons come from FontAwesome Pro only (no inline SVG, no emoji).
- All Supabase artifacts live in `touch-type-backend/supabase/`, never in `touch-type/supabase/`. Merging to backend `main` deploys migrations and functions to production.
- Local installs use `pnpm install --config.blockExoticSubdeps=false`.
- Commit steps below are for the executor; do not push or merge to any `main` without Rob's say-so.

## Review Focus

- The first production run must not email the existing ~861 profiles (back-blast). Pinned in Task 6 (window tests) and Task 9 (dry run).
- Cron overlap or a retry must not send the same email twice. Pinned in Task 6 (log exclusion) and Task 9 (insert-before-send).
- Users with no email, with emails off, or a forged or other-user unsubscribe token must be skipped or rejected without a crash. Pinned in Tasks 6 and 7.
- Private browsing, blocked storage, or a bad stored date must not break practice or hide the nudge forever. Pinned in Task 4.
- Fathom blocked, offline, or opted out must never throw into the typing loop. Pinned in Task 3.
- Privacy policy should mention these emails; `touch-typer.kochie.io/src/app/privacy/privacy_policy.md` already has uncommitted edits by Rob, so do not overwrite them (Task 9).

## File Structure

| Repo | File | Responsibility |
|---|---|---|
| touch-typer.kochie.io | `src/app/pricing/page.tsx` | Trial FAQ fix (already edited, uncommitted) |
| touch-type | `docs/growth/weekly-metrics.sql` | Weekly funnel queries |
| touch-type | `docs/growth/baseline-2026-11-26.md` | Baseline numbers and per-channel download counts |
| touch-type | `renderer/src/lib/analytics.ts` | `trackFunnelEvent` wrapper |
| touch-type | `renderer/src/lib/signin-nudge.ts` | Pure nudge decision and stored-date parsing |
| touch-type | `renderer/src/components/SignInNudge/index.tsx` | Nudge UI, mounted in `components/Tracker/index.tsx` |
| touch-type | `e2e/unit/*.spec.ts`, `e2e/unit/playwright.unit.config.ts` | Unit specs run without the dev server |
| touch-type-backend | `supabase/migrations/20261126100000_lifecycle_emails.sql` | Setting, log table, RPC, cron |
| touch-type-backend | `supabase/tests/lifecycle_emails_due.sql` | SQL assertions for the RPC |
| touch-type-backend | `supabase/functions/_shared/unsubscribe-token.ts` (+ `.test.ts`) | HMAC token |
| touch-type-backend | `supabase/functions/_shared/lifecycle-emails.ts` (+ `.test.ts`) | Subject and HTML per kind |
| touch-type-backend | `supabase/functions/lifecycle-emails/index.ts` | Cron target: select, log, send |
| touch-type-backend | `supabase/functions/email-unsubscribe/index.ts` | One-click opt-out endpoint |

---

### Task 1: Close out Phase 0

**Files:**
- Modify (commit only): `touch-typer.kochie.io/src/app/pricing/page.tsx`
- Create: `touch-type/docs/growth/baseline-2026-11-26.md`

**Interfaces:**
- Produces: the baseline doc that later tasks compare against.

- [ ] **Step 1: Commit the pricing FAQ fix** in `touch-typer.kochie.io` (only that file; leave `privacy_policy.md` unstaged). Message: `fix(pricing): FAQ structured data says 7-day trial`.
- [ ] **Step 2: Verify checkout shows the new prices.** Run the website, start a monthly and a yearly checkout, and confirm the form shows $2.99/month and $28.68/year with "Free for 7 days". Do not complete a live payment; stop at the form.
- [ ] **Step 3: Write `baseline-2026-11-26.md`** from the spec's baseline table, plus rows for Mac App Store, Snap and Flathub downloads. Rob supplies those three from App Store Connect, the Snap dashboard and Flathub; leave a visible `TODO(Rob)` for any missing.
- [ ] **Step 4: Commit** the baseline doc in `touch-type`.

### Task 2: Weekly metrics queries

**Files:**
- Create: `touch-type/docs/growth/weekly-metrics.sql`

**Interfaces:**
- Produces: read-only queries returning, per week: new signups, signups with a saved test within 7 days (activation rate), signed-in actives (distinct `results.user_id`), trials and active premium from `subscriptions`. Aggregates only, no personal data.

- [ ] **Step 1: Write the queries** against `profiles`, `results`, `subscriptions` (columns as in the spec baseline). Group by `date_trunc('week', ...)`.
- [ ] **Step 2: Run them** with the Supabase MCP `execute_sql` on project `oqwnfhsfttcurxfwpjdp`. Expected: profiles total 861 or slightly more, "ever saved a test" about 162, matching the baseline doc.
- [ ] **Step 3: Commit.**

### Task 3: Funnel analytics wrapper

**Files:**
- Create: `touch-type/renderer/src/lib/analytics.ts`, `touch-type/e2e/unit/analytics.spec.ts`, `touch-type/e2e/unit/playwright.unit.config.ts`
- Modify: `touch-type/package.json` (script `test:unit`), `touch-type/renderer/src/components/Tracker/index.tsx` (after `putResult(results)`, ~line 395)

**Interfaces:**
- Produces: `export type FunnelEvent = 'first_test_completed' | 'signin_nudge_shown' | 'signin_nudge_accepted' | 'signin_nudge_dismissed'` and `export function trackFunnelEvent(name: FunnelEvent, tracker?: (name: string) => void): void`. Default tracker is `fathom-client`'s `trackEvent`. Never throws.
- Produces: `pnpm test:unit` runs Playwright specs under `e2e/unit/` with a config that has no `webServer` (the existing `e2e/playwright.config.ts` boots Next and needs Supabase keys).

- [ ] **Step 1: Write the failing spec** `e2e/unit/analytics.spec.ts` importing `../../renderer/src/lib/analytics` (no `@/` imports in that module): `calls the tracker with the event name` (assert the stub received `'first_test_completed'`), `swallows tracker errors` (stub throws; `trackFunnelEvent` returns without throwing).
- [ ] **Step 2: Add `playwright.unit.config.ts`** (`testDir: "."`, `testMatch: /.*\.spec\.ts$/`, no `webServer`, no browser use) and the `test:unit` script. Run `pnpm test:unit`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `analytics.ts`.** First confirm `trackEvent` is exported by the installed `fathom-client` (check `node_modules/fathom-client` types or Context7); if only `trackGoal` exists, use it and note it. Wrap the call in try/catch.
- [ ] **Step 4: Run `pnpm test:unit`.** Expected: PASS.
- [ ] **Step 5: Fire `first_test_completed`** in `Tracker` when the result being saved is the viewer's first: capture the prior count of saved results before calling `putResult`, and call `trackFunnelEvent('first_test_completed')` only when it was 0. Run `pnpm type-check`. Expected: no errors.
- [ ] **Step 6: Commit.**

### Task 4: Sign-in nudge decision logic

**Files:**
- Create: `touch-type/renderer/src/lib/signin-nudge.ts`, `touch-type/e2e/unit/signin-nudge.spec.ts`

**Interfaces:**
- Produces: `export const NUDGE_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000`; `export interface NudgeInput { isSignedIn: boolean; isAuthLoading: boolean; localResultCount: number; dismissedAtMs: number | null; nowMs: number }`; `export function shouldShowSignInNudge(input: NudgeInput): boolean`; `export function parseDismissedAt(raw: string | null): number | null`. No imports.

- [ ] **Step 1: Write the failing spec** with these tests and assertions: hidden while `isAuthLoading`; hidden when `isSignedIn`; hidden when `localResultCount` is 0; shown when signed out with 1 result and never dismissed; hidden when dismissed 6 days ago; shown when dismissed 8 days ago; shown when `dismissedAtMs` is in the future (clock change must not hide it forever); `parseDismissedAt(null)`, `('')`, `('abc')` return `null`, `('1700000000000')` returns `1700000000000`.
- [ ] **Step 2: Run `pnpm test:unit`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement both functions** exactly per the signatures; snooze compares `nowMs - dismissedAtMs < NUDGE_SNOOZE_MS` only when `dismissedAtMs <= nowMs`.
- [ ] **Step 4: Run `pnpm test:unit`.** Expected: all PASS.
- [ ] **Step 5: Commit.**

### Task 5: Sign-in nudge component

**Files:**
- Create: `touch-type/renderer/src/components/SignInNudge/index.tsx`
- Modify: `touch-type/renderer/src/components/Tracker/index.tsx` (mount point)

**Interfaces:**
- Consumes: `shouldShowSignInNudge`, `parseDismissedAt`, `NUDGE_SNOOZE_MS` (Task 4); `trackFunnelEvent` (Task 3); `useUser()` from `lib/supabase-provider`; `useResults()` from `lib/result-provider`; `useModal()` / `ModalType.SIGN_IN` / `ModalType.SIGN_UP` from `lib/modal-provider`.
- Produces: `export default function SignInNudge(): JSX.Element | null`. Dismissal is stored in `localStorage` key `signinNudgeDismissedAt`; every storage access is in try/catch and a failure behaves as "never dismissed".

- [ ] **Step 1: Implement the component.** Copy: "Sign in to save your {n} sessions and keep your streak" (n = local result count), with Sign in, Sign up and Dismiss controls using FontAwesome icons. Fire `signin_nudge_shown` once per mount when visible, `signin_nudge_accepted` when Sign in or Sign up is pressed (then open that modal), `signin_nudge_dismissed` on dismiss (write `Date.now()` to storage).
- [ ] **Step 2: Mount it in `Tracker`** below the typing area. It must not take keyboard focus, overlay the words, or shift the typing layout.
- [ ] **Step 3: Run `pnpm type-check`.** Expected: no errors.
- [ ] **Step 4: Verify in the running app** (`pnpm dev`, or `pnpm dev:next` with `window.electronAPI` undefined). Check: signed out, finish one test, nudge appears; dismiss, reload, nudge stays hidden; sign in, nudge gone and the local sessions sync. This UI is not covered by automated tests, so say so in the hand-off if you could not run it.
- [ ] **Step 5: Commit.**

### Task 6: Lifecycle email selection (migration, RPC, cron)

**Files:**
- Create: `touch-type-backend/supabase/migrations/20261126100000_lifecycle_emails.sql`, `touch-type-backend/supabase/tests/lifecycle_emails_due.sql`

**Interfaces:**
- Produces: column `public.settings.lifecycle_emails BOOLEAN NOT NULL DEFAULT true`; table `public.lifecycle_email_log (user_id UUID REFERENCES auth.users ON DELETE CASCADE, kind TEXT CHECK (kind IN ('welcome','day3_nudge','day7_progress')), sent_at TIMESTAMPTZ DEFAULT now(), PRIMARY KEY (user_id, kind))`; function `public.lifecycle_emails_due() RETURNS TABLE (user_id UUID, email TEXT, name TEXT, kind TEXT, sessions BIGINT, best_cpm NUMERIC)`, executable by `service_role` only.
- Rules (my calls, from the spec's Phase 1): `welcome` = profile created in the last 24 hours; `day3_nudge` = created 3 to 7 days ago with zero `results`; `day7_progress` = created 7 to 14 days ago with at least one result (`sessions` = count, `best_cpm` = max `cpm`). All kinds require a non-null `profiles.email`, `settings.lifecycle_emails` true (missing settings row counts as true), no matching `lifecycle_email_log` row, and the user's local time between 09:00 and 20:59 (`profiles.timezone`, UTC if missing or not in `pg_timezone_names`, same pattern as `ai_insights_due()`).
- Cron: `lifecycle-emails-hourly`, `0 * * * *`, posts to `/functions/v1/lifecycle-emails` only when `EXISTS (SELECT 1 FROM public.lifecycle_emails_due())`, same vault secrets and shape as `ai-insights-daily` in `20261125110000_ai_insights_daily_schedule.sql`.

- [ ] **Step 1: Write the failing SQL test** `supabase/tests/lifecycle_emails_due.sql`: a transaction that inserts fixture users (check the `auth.users` to `profiles` FK and any signup trigger first, and adapt), asserts each case below with `RAISE EXCEPTION` on mismatch, prints `ALL LIFECYCLE_EMAILS_DUE CHECKS PASSED`, then rolls back. Cases: created 2 hours ago returns `welcome`; created 40 days ago returns no rows (no back-blast); created 4 days ago, no results, returns `day3_nudge`; created 4 days ago with a result returns nothing; created 8 days ago with 3 results returns `day7_progress` with `sessions = 3` and the max `cpm`; `lifecycle_emails = false` excluded; null email excluded; existing log row `(user, 'welcome')` excluded; a user whose timezone puts local time at 03:00 excluded.
- [ ] **Step 2: Run it against the pre-migration schema:** `cd touch-type-backend && supabase db reset` then `psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/lifecycle_emails_due.sql`. Expected: FAIL, `lifecycle_emails_due` does not exist.
- [ ] **Step 3: Write the migration** per the Interfaces block (`REVOKE ALL ... FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role`, as `ai_insights_due()` does).
- [ ] **Step 4: Re-run `supabase db reset` and the psql command.** Expected: `ALL LIFECYCLE_EMAILS_DUE CHECKS PASSED`.
- [ ] **Step 5: Commit** (do not merge to `main`; the cron goes live on merge, and the function it calls does not exist until Task 9).

### Task 7: Unsubscribe token

**Files:**
- Create: `touch-type-backend/supabase/functions/_shared/unsubscribe-token.ts`, `touch-type-backend/supabase/functions/_shared/unsubscribe-token.test.ts`

**Interfaces:**
- Produces: `export async function signUnsubscribeToken(userId: string, secret: string): Promise<string>` (hex HMAC-SHA256 of `unsubscribe:${userId}`); `export async function verifyUnsubscribeToken(userId: string, token: string, secret: string): Promise<boolean>` (constant-time compare via `crypto.subtle.verify`; returns `false`, never throws, on malformed hex).

- [ ] **Step 1: Write the failing test** (style of `temporal-utils.test.ts`): `round trip verifies`; `token for another user is rejected`; `wrong secret is rejected`; `tampered token is rejected`; `empty and non-hex tokens return false`.
- [ ] **Step 2: Run** `cd touch-type-backend && deno test --allow-env supabase/functions/_shared/unsubscribe-token.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** with Web Crypto HMAC.
- [ ] **Step 4: Re-run.** Expected: all PASS.
- [ ] **Step 5: Commit.**

### Task 8: Email rendering

**Files:**
- Create: `touch-type-backend/supabase/functions/_shared/lifecycle-emails.ts`, `touch-type-backend/supabase/functions/_shared/lifecycle-emails.test.ts`, and templates `_shared/email-templates/welcome.ts`, `day3-nudge.ts`, `day7-progress.ts` (same shape as `trial-ending.ts`, using `{{var}}` placeholders)

**Interfaces:**
- Consumes: `fillTemplate` from `_shared/email.ts` (it HTML-escapes values).
- Produces: `export type LifecycleKind = 'welcome' | 'day3_nudge' | 'day7_progress'`; `export function renderLifecycleEmail(kind: LifecycleKind, vars: { name: string; sessions: number; bestCpm: number; unsubscribeUrl: string; downloadUrl: string }): { subject: string; html: string }`. Every template includes `unsubscribeUrl` as a link.

- [ ] **Step 1: Write the failing test:** each kind returns a non-empty subject; each HTML contains the `unsubscribeUrl` string; `day7_progress` HTML contains the session count and best CPM; a name of `<script>alert(1)</script>` appears escaped and not raw; `welcome` and `day3_nudge` do not claim any sessions.
- [ ] **Step 2: Run** `deno test --allow-env supabase/functions/_shared/lifecycle-emails.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the templates and `renderLifecycleEmail`.** Copy rules: welcome points to the first test and PvP; day-3 is one friendly nudge to try a first test; day-7 shows the user's own numbers and invites a streak. No urgency tricks.
- [ ] **Step 4: Re-run.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 9: Edge functions and rollout

**Files:**
- Create: `touch-type-backend/supabase/functions/lifecycle-emails/index.ts`, `touch-type-backend/supabase/functions/email-unsubscribe/index.ts`
- Modify: `touch-type-backend/supabase/config.toml` (only if the existing functions are listed there; mirror how `stripe-webhook` is configured so `email-unsubscribe` is reachable without a user JWT, since it is opened from an email)

**Interfaces:**
- Consumes: `lifecycle_emails_due()` and `lifecycle_email_log` (Task 6), `signUnsubscribeToken` / `verifyUnsubscribeToken` (Task 7), `renderLifecycleEmail` (Task 8), `sendEmail` (`_shared/email.ts`), `createSupabaseAdmin` (`_shared/supabase.ts`).
- Produces: `lifecycle-emails` accepts POST with the same service-key or `CRON_SECRET` auth as `send-notifications/index.ts`, and returns `{ sent: number, skipped: number, dryRun: boolean }`. `email-unsubscribe` accepts GET `?u=<userId>&t=<token>`, verifies against `UNSUBSCRIBE_SECRET`, sets `settings.lifecycle_emails = false`, and returns a small HTML confirmation; a bad token returns 400 and changes nothing.
- Env: `UNSUBSCRIBE_SECRET` (required), `LIFECYCLE_EMAILS_DRY_RUN` (when `'true'`, log each would-be email and neither send nor write the log).

- [ ] **Step 1: Implement `lifecycle-emails`.** For each due row: insert `(user_id, kind)` into `lifecycle_email_log` with `onConflict: 'user_id,kind'` and `ignoreDuplicates: true`, selecting the inserted row; send only if a row came back (insert-before-send means an overlapping run or retry cannot double-send). Build `unsubscribeUrl` as `${SUPABASE_URL}/functions/v1/email-unsubscribe?u=...&t=...`.
- [ ] **Step 2: Implement `email-unsubscribe`** per the Interfaces block.
- [ ] **Step 3: Local check.** `supabase start`, `supabase functions serve`, set the two env vars locally, insert one due fixture user, then POST to `lifecycle-emails` with `LIFECYCLE_EMAILS_DRY_RUN=true`. Expected: `{ sent: 0, skipped: 1, dryRun: true }` and a log line naming the kind; log table still empty. Then open a generated unsubscribe URL. Expected: confirmation page, `settings.lifecycle_emails = false`, and the user no longer appears in `lifecycle_emails_due()`. A URL with an altered token returns 400.
- [ ] **Step 4: Privacy policy.** Check `touch-typer.kochie.io/src/app/privacy/privacy_policy.md` for a statement about product emails. If missing, tell Rob and propose wording; do not edit that file without his go-ahead (it has uncommitted changes of his).
- [ ] **Step 5: Commit** the function and config changes.
- [ ] **Step 6: Rollout (needs Rob).** Set `UNSUBSCRIBE_SECRET` and `LIFECYCLE_EMAILS_DRY_RUN=true` as Supabase secrets, confirm `RESEND_API_KEY` and `EMAIL_FROM` are already set, then merge the backend branch. After about 24 hours read the function logs: confirm the would-send list contains only recent signups and no existing users. Then set `LIFECYCLE_EMAILS_DRY_RUN` to `false`.

---

## Self-Review

- **Spec coverage:** Phase 0 (Task 1 plus baseline); funnel events (Task 3, nudge events in Task 5); first-test-completed instrumentation (Task 3); non-blocking nudge (Tasks 4 and 5); welcome, day-3 and day-7 emails with unsubscribe (Tasks 6 to 9); weekly metrics queries (Task 2). Referral reward, invite page and share card are Phase 2 and are not in this plan.
- **Calls made that the spec left open:** event names; 7-day nudge snooze; email windows (welcome within 24h, day-3 at 3 to 7 days, day-7 at 7 to 14 days) and the 09:00 to 20:59 local send window; a separate `lifecycle_emails` setting (not tied to the push `notifications_enabled` setting, because the spec's "respects existing notification settings" does not say which; confirm with Rob); dry-run flag and insert-before-send.
- **Type consistency:** `LifecycleKind` values match the `kind` CHECK constraint and the RPC output; `NudgeInput` fields are used identically in Tasks 4 and 5; `trackFunnelEvent` signature is the same in Tasks 3 and 5.
- **Open dependency:** Task 1 step 3 and Task 9 step 6 need Rob (store numbers, secrets, merge).
