# Go-to-market: grow downloads and MAU

Date: 2026-11-26. Status: draft for approval. Owner: Rob.

## Intent

Grow Touch Typer downloads and monthly active users. The product is solid and
shipping (v3.1.x: PvP, AI coach, stats, avatars) but almost nobody knows it
exists, and most people who find it never come back.

## Baseline (pulled 2026-11-26)

| Measure | Value | Source |
|---|---|---|
| Profiles ever | 861 | Supabase `profiles` |
| Ever saved a test | 162 (19%) | Supabase `results` |
| Signed-in active, last 30 days / 7 days | 36 / 11 | Supabase `results` |
| Signed-in MAU by month | 25 (Jun), 41 (Aug), 44 (Sep), 42 (Oct), 29 (Nov so far) | Supabase `results` |
| New signups per month | about 30 (Jun-Jul), 136 (Aug), 126 (Oct), 146 (Nov so far) | Supabase `profiles` |
| App property uniques per month | 1,259 to 1,892, flat since May | Fathom `touch-typer` |
| Marketing site visits per month | 17 to 115; 55 in Nov | Fathom `touch-typer.kochie.io` |
| Site referrers, last 90 days | Direct 77, Organic 63, AI 27, Social 1 | Fathom |
| Paying subscribers | 1 Apple, 0 Stripe (plus 1 comp account) | Supabase `subscriptions`, Stripe |
| GitHub downloads | v3.1.3: 140 on first day; v3.0.18: 3,125 (includes auto-updates) | GitHub releases |

Not visible: Mac App Store, Snap and Flathub download counts. Signed-in MAU
undercounts people who type while signed out.

## Goals, non-goals, anti-goals

Goals (targets are proposals, adjust them):

- Activation: signups who save a first test within 7 days, 19% -> 40%.
- Signed-in MAU: about 40 -> 150 within roughly 12 weeks.
- Marketing site: 55 -> 500 visits per month.
- Downloads: establish a real per-channel baseline, then grow it.

Non-goals: paid advertising, mobile apps, changing Premium feature split or
price structure, building a browser version of the typing test.

Anti-goals (a failure even if numbers rise):

- Forced sign-in before the first test, or any dark pattern. The pricing page
  promises "no trial games, no manipulative pricing tactics".
- Emails people can't turn off, or emails that aren't useful.
- Rewards that break Mac App Store rules or invite abuse.

## Constraints

- Solo developer; assume about 4 to 6 hours a week for marketing work. This is
  my assumption, not something Rob confirmed.
- Renderer is a static export: no dynamic routes; use query params
  (`/pvp/invite?code=`), wrap `useSearchParams` in Suspense.
- Supabase backend lives in `touch-type-backend/`; Stripe and email logic go
  through edge functions. Icons come from FontAwesome Pro only.
- Mac App Store builds cannot link to external purchase flows.
- Existing email infrastructure has only three transactional templates
  (trial ending, payment failed, canceled). No welcome or reactivation email.

## Findings that shape the design

1. Most visitors never become signed-in users: about 1,500 app visitors a month
   against about 42 signed-in actives.
2. PvP invite links are `touchtyper://pvp/invite/CODE` (renderer
   `app/pvp/challenge/page.tsx:74`). A custom scheme only works if the app is
   already installed, so invites to non-users dead-end. `PvPHub.tsx` documents
   a web link (`https://touch-typer.kochie.io/pvp/invite?code=CODE`) but the
   website has no `pvp` route.
3. The marketing site gets almost no traffic, but AI assistants already send
   about 20% of what it does get.
4. Fixed during this work: Stripe prices ($2.00 / $20) were out of sync with
   the site and email copy ($2.99 / $28.68); the pricing-page FAQ JSON-LD said
   "no trial" while checkout grants 7 days.

## Approaches considered

- A. Fix activation first: cheap, fast, but doesn't bring downloads alone.
- B. Top-of-funnel push (launch posts, SEO pages, store listings): brings
  downloads, but with 81% of signups never saving a test, much is wasted.
- C. Viral loop (PvP invites, share cards, referral reward): compounds and
  reuses what is built, but is slow to show results.

Chosen (by Rob): A and C first, then B as a launch burst. Reason: the launch
lands on a product that retains people and has a working share loop.

## Plan

### Phase 0: housekeeping (this week)

- Done: Stripe prices set to $2.99/mo and $28.68/yr via lookup keys; pricing
  FAQ JSON-LD fixed (uncommitted, `touch-typer.kochie.io`).
- Test a real checkout to confirm the new amounts display.
- Record per-channel download baselines: Mac App Store (App Store Connect),
  Snap, Flathub (confirm whether it is live), GitHub.

### Phase 1: measure and activate (weeks 1-2)

- Instrument funnel events (Fathom events in the renderer): first test
  completed, sign-in prompt shown/accepted/dismissed, invite created, invite
  opened, invite accepted. Builder picks names.
- Non-blocking sign-in nudge after the first completed test, explaining what
  signing in unlocks (saved stats, streaks, PvP, leaderboard). Dismissible;
  never blocks practice.
- Lifecycle email through the existing edge-function email path: welcome, a
  day-3 nudge for signups with no saved test, a day-7 streak/progress email.
  Each has an unsubscribe and respects existing notification settings.
- Weekly metrics queries saved in the repo (Supabase counts above, no PII).

### Phase 2: viral loop (weeks 2-4)

- Website route `touch-typer.kochie.io/pvp/invite?code=`: shows who challenged
  you (name, avatar, score to beat), detects OS, offers the right download,
  and opens the app via the `touchtyper://` link when installed.
- Change the shared link from the custom scheme to the https link.
- Shareable result card (image via an OG image route) for personal bests and
  PvP wins.
- Referral reward: both people get one free streak freeze once the invited
  person completes their first PvP match. Non-monetary, so MAS-safe. Needs
  caps per user and per day to limit abuse.

### Phase 3: launch burst (weeks 4-8)

- SEO and AI-search landing pages on the site per layout, language and Code
  Mode (for example Dvorak, Colemak, Python typing practice), with
  structured data.
- Store listing refresh: Mac App Store screenshots and keywords, Snap page,
  Flathub submission if not live.
- One coordinated launch: Show HN, Product Hunt, r/typing and
  r/MechanicalKeyboards, outreach to typing and keyboard creators.
- Reuse the dormant `TOUCH14` style promo only if the 7-day trial proves
  insufficient; don't stack promo and trial by default.

### Gates

- After Phase 2: if activation is below 30% or invites aren't being accepted,
  fix before spending launch effort on Phase 3.

## Measurement

Weekly review of: new signups, activation rate, signed-in MAU, invites
created/accepted, site visits by referrer, downloads per channel, trials
started, paid conversions.

## Left to the builder

Event names, email copy and timing, landing-page and share-card design,
the reward abuse caps, and where the metrics queries live.

## Calls I made (Rob can overrule)

- Time budget of 4 to 6 hours a week.
- Numeric targets above.
- Referral reward is a streak freeze for both sides.
- No promo code alongside the trial by default.
- Fathom events (already in both clients) rather than adding a new analytics tool.
