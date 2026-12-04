# zurp — Credit Card Benefits Tracker

## Project Overview

A credit card benefits tracker that syncs transactions via Plaid, matches them against card-specific benefit rulesets, and shows users which credits they've used, which are expiring, and whether each card is paying for itself. Supports Chase Sapphire Reserve, Chase Sapphire Preferred, Chase Freedom Flex, Chase Freedom Unlimited, Amex Gold, Amex Blue Cash Preferred, Amex Platinum, Citi Strata Elite, Citi Strata Premier, Capital One Venture X, Capital One Venture, Robinhood Gold, Bilt Palladium, Amex Blue Cash Everyday, Citi Custom Cash, Citi Double Cash, Discover it Cash Back, US Bank Altitude Connect, Wells Fargo Active Cash, Wells Fargo Autograph Journey, Amex Business Platinum, Apple Card, Capital One SavorOne, Delta SkyMiles Platinum, Hilton Honors Aspire, IHG One Rewards Premier, Chase Ink Business Preferred, Southwest Rapid Rewards Priority, United Explorer, and World of Hyatt.

## Tech Stack

- **Framework**: Next.js 16 (App Router, `src/` dir)
- **ORM**: Drizzle (`drizzle-orm/neon-http`)
- **Database**: PostgreSQL on Neon
- **Auth**: NextAuth v5 beta (`next-auth@5`) + Resend (magic link)
- **Styling**: Tailwind CSS v4 (CSS-based config, NOT `tailwind.config.ts`)
- **Icons**: Lucide React
- **Bank Link**: Plaid (sandbox mode)
- **Testing**: Vitest
- **Hosting**: Vercel

## Key Commands

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run test:run     # Run all tests
npm run db:push      # Push schema to Neon
npm run db:seed      # Seed cards + benefits + competitor map from registry
npm run db:studio    # Open Drizzle Studio
```

## Architecture

### The App Is One Screen (December 2026 pivot)

zurp is a benefit tracker for premium cards: what are my benefits, which have I used, what is about to expire. Trip planning and other reasoning happen in the user's AI model through the MCP server, not in the app, so there are no tabs.

- **Benefits** (`/dashboard`, `BenefitsList`): every benefit on every card in one list, filtered To use / Used / All, soonest deadline first. Built by `buildBenefitsView` (`src/lib/benefits-view.ts`, pure) from `loadCards` (`src/lib/mcp/data.ts`), the same data the MCP tools serve, so the app and Claude cannot disagree.
- **Benefit page** (`/dashboard/benefit/[benefitId]`): what is left, "I used it" / undo, "Not for me", the reminder switch (the only place reminders are controlled; the list shows a bell-off mark when one is off), then What it is, Activate, How to use, Need to know, Fine print, Links from the card registry. `BenefitDetails.needToKnow` (the conditions that trip people up) and `finePrint` (caps and end dates) are optional; they are written for Sapphire Reserve and Amex Platinum, from the audited copy only, and `get_benefit` returns both. Other cards fall back to `notes`.
- **Chrome** is `PageShell` (wordmark + Settings link, one 640px column, phone first). `AppShell`, the card selector, Rewards (`RewardsTab`), Verdict, points and Spending are out of the navigation; their code and routes remain (`/dashboard/verdict` still loads by URL). The sections below describe that older code.
- Manual sync moved to a per-account button in Settings.

### Page Philosophy — Two Pages, Two Questions (older pages, hidden)

The dashboard is two pages for one card. Each has its own question and time window; don't mix them.

| Page | Time Window | Intent |
|------|------------|--------|
| **Rewards** (`/dashboard`) | Current card year (anniversary → day before next; calendar year when unknown) | "What have I earned from this card so far, and what am I not using?" Earned = credits used + points (no fee comparison). Not using yet = credits left through card-year end (every remaining period, not just the current one), one-time activations, points missed on the same spending (P2), expired credits. |
| **Verdict** (`/dashboard/verdict`) | Rolling 365 days (or all available), annualized | "Is this still the right card for next year?" KEEP / SWITCH / TOSS-UP / NOT YET against the best alternative, with reasons, a robustness check across assumptions, and issuer-grounded next steps. |

**Key rules:**
- Rewards never judges the fee. Keep/switch judgments live only on Verdict (and the `renewal_verdict` alert, which uses the same logic), so the two can't disagree.
- Verdict tie band: a gap under max($100, 5%) is a toss-up in either direction; among alternatives tied with the best, compare against the lowest-fee one. Below 6 months of data every outcome shows NOT YET (the raw lean is still shown).
- Old routes redirect: `/dashboard/track`, `/insights`, `/alerts` → Rewards; `/dashboard/compare` → Verdict.

### Design System (Tailwind v4)

Tailwind v4 uses CSS-based config via `@theme inline` in `src/app/globals.css` — there is NO `tailwind.config.ts`. All design tokens (colors, typography, spacing, shadows, motion) are CSS custom properties defined in `globals.css`.

See `docs/styling/style-guide.md` for full brand reference and `docs/styling/logo-guide.md` for logomark specs.

#### Color Palette

Dark-first. Never pure black or pure white.

**Backgrounds**: Deep `#0a0e17` (page bg), Card `#111827` (surfaces), Card Hover `#1a2236`, Elevated `#1e293b` (modals/dropdowns)

**Text**: Primary `#f0f2f5` (headlines, key values), Secondary `#7a8ba8` (body, descriptions), Dim `#7282a0` (captions; the lowest contrast that still passes WCAG AA on page and card backgrounds — never go dimmer for text)

**Accents** — each color has a strict semantic role:
- Cyan `#22d3ee` — CTAs, links, interactive elements, brand. If it's clickable, use cyan.
- Blue `#60a5fa` — Points earned, data values, earning rates. If it's a number, use blue.
- Green `#34d399` — Net positive (#1 card ONLY), "Best fit" tag, success. Green means "this is your best option" — loses meaning if every row is green.
- Purple `#a78bfa` — Benefits value, perks, credits, benefit bar segments.
- Red `#f87171` — Fees, costs, negative values, fee bar segments.

**Borders**: Subtle `rgba(255,255,255,0.06)`, Medium `rgba(255,255,255,0.10)`. Glows: Blue `rgba(96,165,250,0.15)`, Cyan `rgba(34,211,238,0.10)`.

**Formula color mapping** (stacked bars): Points (blue) + Benefits (purple) − Fees (red) = Net (green on #1 only)

**Color rules**:
1. Green net value → #1 card only. All other rows use `--text-secondary`.
2. Card names in headlines → white (`--text-primary`). Only the savings amount gets green.
3. Cyan for interactive, blue for data. Never swap them.

#### Gradients

- **Primary**: `linear-gradient(135deg, #22d3ee, #60a5fa)` — CTAs, brand highlights
- **Hero**: `linear-gradient(135deg, #60a5fa 0%, #22d3ee 50%, #34d399 100%)` — headline gradient text
- **Success**: `linear-gradient(135deg, #34d399, #22d3ee)` — button hover, positive confirmations
- **Top Bar**: `linear-gradient(90deg, transparent, rgba(52,211,153,0.3), rgba(96,165,250,0.3), transparent)` — 1px card top edge glow

#### Typography

Two fonts: **DM Sans** (display + body) and **Space Mono** (data + labels + logo).

| Role | Font | Weights |
|------|------|---------|
| Display + Body | DM Sans | 300, 400, 500, 600, 700 |
| Data + Labels | Space Mono | 400, 700 |

**DM Sans weights**: 400 body, 500 nav/buttons, 600 card names/labels, 700 headlines

**Space Mono usage**: All dollar values (`$1,273`), percentages (`3%`), section labels (`COMPARE` — 11px, 700, uppercase, 2.5px tracking), brand logo (`zurp`), sub-labels (`net / year`, `$95/yr fee`), bar segment labels, footnotes.

**Type scale**: Hero headline `clamp(42px, 5.5vw, 76px)` 700, Section title `clamp(32px, 4vw, 52px)` 700, Personalized headline 22px 700, Body 19px 400, Card name 15px 600, Nav/button 14px 500, Caption 12-13px, Data values 17px Space Mono 700, Data cells 11-13px Space Mono 700, Mono label 10-11px Space Mono 700

#### Components

**Buttons**: Primary = gradient bg (cyan→blue), dark text, 16px 36px padding, 14px radius, 600 weight. Secondary = `rgba(34,211,238,0.1)` bg, cyan border, cyan text, 10px radius. Ghost = transparent, medium border, secondary text, 10px radius.

**Badges**: Pill (`border-radius: 100px`), `5px 14px` padding, 12px DM Sans 500. Variants: cyan/green/purple/red with 0.08-0.1 bg opacity, 0.12-0.15 border opacity.

**Tags**: Compact inline labels. `2px 8px` padding, 5px radius, 9-10px 700 uppercase 0.8px tracking. Green = "BEST FIT", Cyan = "YOUR CARD".

**Cards**: `--bg-card` bg, subtle border, 16px radius (containers 20px), 1px top edge gradient, 24-32px padding.

**Stacked Bars**: 30px height, 7px radius, flex segments proportional to amounts. Space Mono 11px 700. Fee segment uses white text on red.

**Simulation Row**: 3-col grid `32px 1fr 90px`. 20px 16px padding, 14px radius. #1 card: green tinted bg `rgba(52,211,153,0.035)` + green border. Others: subtle row dividers. Locked: `opacity: 0.3`, blur(5px) text.

#### Effects

- **Noise overlay**: SVG fractalNoise `opacity: 0.03`, fixed, `z-index: 1000`, `pointer-events: none`
- **Ambient glow**: Two radial gradients — top-left blue `rgba(96,165,250,0.08)`, bottom-right cyan `rgba(34,211,238,0.06)`, 800px, blur(120px)
- **Nav blur**: `rgba(10,14,23,0.8)` bg, `backdrop-filter: blur(20px)`, subtle bottom border
- **Top edge glow**: 1px `--gradient-top-bar` pseudo-element on card top
- **Entry animation**: `fadeUp` 0.7s ease, stagger 0.1-0.15s per element
- **Pulse dot**: Status indicator breathing, 2s infinite

#### Voice & Copy

- Terse data labels (Space Mono): `net / year`, `$95/yr fee`, `~$170 simulated`
- Confident, not salesy. Let math speak. Technical but scannable.
- Personalized headline: card name in white, savings amount in green only
- CTA: `zurp your card →` (lowercase brand, action verb)
- Methodology footnotes: 12px dim, always present for trust

### Lazy Initialization Patterns

**Critical**: Both the DB client and NextAuth config use lazy initialization to allow Next.js builds without environment variables:

- **DB** (`src/db/index.ts`): Returns a Proxy stub when `DATABASE_URL` is missing. Real client created on first use.
- **Auth** (`src/lib/auth.ts`): Uses a `getAuth()` memoized factory. `DrizzleAdapter` gets its own `createAuthDb()` to avoid Proxy type issues. Exported `handlers`, `auth`, `signIn`, `signOut` are wrapper functions.
- Pages that need DB at render time use `export const dynamic = "force-dynamic"` to prevent static prerendering.

### Core Engine (`src/lib/engine/`)

Pure-function matching engine with no DB dependencies:
- `cycle-utils.ts` — Date math for 11 cycle types (monthly, biannual_h1/h2, quarterly_q1/q2/q3/q4, annual_calendar, annual_anniversary, quadrennial, subscription)
- `normalize.ts` — Merchant name normalization (lowercase, strip order numbers/trailing IDs)
- `matcher.ts` — Priority-based transaction matching, DoorDash sub-credit depletion, negative matching for travel credit
- `anniversary-detector.ts` — Detects annual fee charge to determine card anniversary date
- `orchestrator.ts` — DB integration layer connecting engine to Drizzle

### DoorDash Grouping

DoorDash has 3 separate sub-credits ($15/$10/$10; the first was $5 restaurant-only before 10/1/2026) tracked internally but displayed as a single $35/month card in the UI. Grouping uses `displayGroup`, `displayGroupName`, and `displayGroupIcon` fields on benefits. The `groupBenefits()` function in the dashboard page handles this.

### Insights Engine v3 (`src/lib/insights/`)

Persistent, scored insight system with 12 categories across 3 groups:

- **Group A — Redirects**: A1 (one-time competitor spend), A2 (recurring subscription swap), A3 (wrong card for category), P2 (missed bonus opportunity)
- **Group B — Benefit Optimization**: B1 (unused credit), B2 (nearly maxed), B3 (underused credit), B4 (benefit renewal)
- **Group C — Positive Reinforcement**: C0 (value snapshot, refreshes at 6 months), C1 (benefit maxed), C2 (ROI milestone), P1 (points highlight)

**Architecture** (three layers, mirrors the engine pattern):
```
src/lib/insights/
  generators/              ← Pure functions, no DB (like matcher.ts)
    a1-competitor-redirect.ts
    a2-subscription-swap.ts  ← Two-tier recurring detection
    a3-wrong-card.ts         ← Cross-card earn rate comparison
    b1-unused-credit.ts      ← 6-cycle streak counting
    b2-nearly-maxed.ts
    b3-underused-credit.ts   ← 6-cycle streak counting
    b4-benefit-renewal.ts
    c0-value-snapshot.ts     ← Two-phase: initial → mature (6mo refresh)
    c1-benefit-maxed.ts
    c2-roi-milestone.ts
    p1-points-highlight.ts
    p2-missed-bonus.ts       ← Dynamic scenarios from earn configs
    p2-scenarios.ts          ← Auto-generated from earn configs (not hardcoded)
    group-utils.ts           ← Shared: groupCreditBenefits, cycleToPeriodLabel, computeCycleProgress
    index.ts                 ← Registry, runAllGenerators()
    types.ts                 ← GeneratorContext, InsightGenerator
  scoring.ts               ← 5-factor weighted scoring (pure)
  templates.ts             ← ~30 copy templates + interpolation
  orchestrator.ts          ← DB bridge: persist, display, expire, suppression
  queries.ts               ← Server-only DB queries + dismiss tracking
  types.ts                 ← InsightCandidate, ScoredInsight, etc.
  __tests__/               ← Tests (scoring, templates, generators, display rules)
```

**Scoring**: 5-factor weighted composite — dollar_impact (0.30), actionability (0.25), urgency (0.25), novelty (0.10), confidence (0.10). Floor override: if dollar_impact ≥ 80 AND urgency ≥ 80 for Group A/B, always shown AND sorts above non-override insights.

**Confidence tiers**: exact_confirmed (100), exact_inferred (80), category_match (50), amount_heuristic (30), stale_data (15). Competitor map entries older than 180 days (`lastVerifiedAt`) downgrade to stale_data.

**Lifecycle**: `pending` → `shown` → `expired` | `superseded` | `dismissed`. Dedup via unique `(userId, dedupKey)` constraint; existing insights update-in-place preserving state/generatedAt/shownAt.

**Dismiss suppression**: 3 dismissals of the same pattern (suppression key = dedupKey minus temporal segment) permanently suppresses that insight type. Tracked in `insightDismissals` table.

**Display rules** (in `getInsightsForDisplay`): Returns `{ primary, expanded }`. Primary: score floor ≥ 30, max 1 per benefit, at least 1 Group C if available, A outranks B within 10 points, C0 always first, max 3. Expanded: up to 10 additional insights for "See all" view. Suppressed patterns excluded from both.

**DB tables**: `insights`, `insight_impressions`, `competitor_map`, `insightDismissals`. Competitor map seeded from `db:seed`.

**Integration points**:
- `generateAndPersistInsights(userId)` called after `processTransactionsForConnection()` in engine orchestrator
- There is no Insights page: A1/A2 insights with a `benefitId` show as "from your spending" hints on Rewards credit rows, P2 feeds Rewards' "earn more on the same spending"
- `expireStaleInsights(userId)` called at the start of `generateAndPersistInsights` in the insights orchestrator
- `/api/insights/dismiss` records dismissals and triggers suppression

### Points Earn Model (`src/lib/points/`)

On-demand simulation engine that answers "which card earns the most for your actual spending?"

- **Category mapper** (`categories.ts`): tiered classification — user override (`category_overrides` table, high) → merchant name match (high) → Plaid detailed category (medium) → Plaid primary category (low; `GENERAL_MERCHANDISE` splits online/in-store via `payment_channel`) → `other`. User corrections come from the Verdict page's "Unclassified spend" panel via `POST /api/transactions/reclassify` (keyed by normalized merchant name, one correction covers all transactions from that merchant; triggers `recomputeSummaries`). `overrides.ts` has `getCategoryOverridesMap` + `getUnclassifiedMerchants`. Ambiguous mega-merchants (Amazon/Walmart/Target, `deferToPlaid` flag) yield to Plaid's `FOOD_AND_DRINK_GROCERIES` signal per-transaction. Uses 26-category taxonomy separate from the 8-category spending system.
- **Merchant map** (`merchant-map.ts`): ~300 static merchant→category entries with priority-based matching. Prefix/contains matches are word-boundary guarded (apostrophe = boundary) so short patterns can't match inside longer words; `noBoundary: true` opts out for deliberately truncated patterns. Includes low-priority generic descriptor words (`restaurant`, `pizza`, `coffee`, `parking`, …) that catch long-tail independents.
- **Earn configs** (`earn-configs/`): Per-card earn rate definitions (bonus categories, caps, conditions, point valuations). 30 card earn configs across tier-1 (CSR, CSP, Amex Platinum), tier-2 (CFF, CFU, CBC Everyday, Citi Custom Cash, Citi Double Cash, Discover it, USBAC, WF Active Cash, WF Autograph Journey), tier-0 (CBC Preferred, Amex Gold, Citi Strata Elite, Citi Strata Premier, Venture X, Venture, Robinhood Gold, Bilt Palladium), and tier-3 (Amex Business Platinum, Apple Card, Capital One SavorOne, Delta SkyMiles Platinum, Hilton Honors Aspire, IHG One Rewards Premier, Chase Ink Business Preferred, Southwest Rapid Rewards Priority, United Explorer, World of Hyatt).
- **Calculator** (`calculator.ts`): Per-transaction points calculation with cap tracking. Supports `time_window` conditions for time-based earn rates (e.g., Citi Nights).
- **Simulator** (`simulator.ts`): Full pipeline — classify → calculate per card → aggregate → compute net value (points + benefits - fee). Supports `portalMode` to reclassify travel as `travel_portal`.
- **Perk matrix** (`perk-matrix.ts`): Static benefit comparison data for the Benefits & Perks tab (30 cards).
- **Queries** (`queries.ts`): Server-only DB queries for transaction data (includes `datetime` for time-window matching).
- **Orchestrator** (`index.ts`): `computeComparison(userId, options?)` — main entry point called from the Verdict page. Accepts `{ portalMode?: boolean }`.

No new DB tables — computed on-demand from existing transaction data.

### Rewards (`src/lib/rewards/`)

Pure card-year math (no DB) behind the Rewards page, plus one server query:
- `card-year.ts` — `getCardYear(anniversaryDate)`: anniversary-bounded, calendar-year fallback (same as the engine's `annual_anniversary` fallback)
- `earned.ts` — credits used this card year; quadrennial usage counts only if recorded this card year; subscriptions accrue monthly from activation
- `unclaimed.ts` — credit left from now to card-year end across all remaining periods, respecting `activeMonths` and `sunsetDate`; rows grouped by `displayGroup ?? name` (DoorDash sub-credits, StubHub H1/H2)
- `expired.ts` — credit left in periods closed this card year (split before/after the user joined) + card-year capture rate
- `turn-on.ts` — subscriptions and `requiresActivation` credits to switch on; a credit that has ever paid out counts as on
- `preferences.ts` — validation for `POST /api/benefits/preferences`
- `queries.ts` — `getRewardsView(userId, cardProfileId)` assembles the page

**`benefit_preferences` table**: per benefit — `hidden` ("not for me": excluded from totals and capture rate), `reminder_mode` (`auto` | `custom` | `off`) + `reminder_lead_days`, `activated_at`. Grouped rows write every member.

### Verdict (`src/lib/verdict/`)

- `decide.ts` — `decideVerdict(cards, usersCardId, vMode, bMode, monthCount)`; `MIN_MONTHS_FOR_VERDICT = 6`
- `robustness.ts` — re-decides under all 9 valuation × benefit settings
- `reasons.ts` — structured points / benefits / fee / category reasons from the same numbers
- `next-steps.ts` — checklist, deadline and "what you'd give up" from the verdict + issuer policy; never tells a no-fee cardholder to close
- `src/lib/cards/issuer-policies.ts` — per-issuer fee-refund window (Chase/Amex: 30 days from the fee statement; Citi/Capital One unpublished; Wells Fargo/Bilt/Robinhood none), product-change targets, points-on-close, retention. Sourced and dated (`verifiedAt`); re-verify with the card audit.

### Alerts (`src/lib/alerts/`)

Calendar-born alert stream (dedup by `(userId, dedupKey)`; `emailedAt` records the last digest that covered an alert). `credit_expiring` follows the lead-time ladder unless the user set a reminder (custom lead days skip the minimum and habit suppression; off/hidden silences it). `renewal_verdict` fires T−30 with the Verdict page's answer. There is no Alerts tab: alerts highlight Rewards rows and drive the Rewards nav badge; Rewards regenerates alerts on view and marks them read.

**Weekly reminder email** (`send-digests.ts`, `digest.ts`, `src/emails/zurp-alert-digest.tsx`): the `alert-digest` schedule in `vercel.json` (Mondays 10:00 America/New_York) invokes `src/app/api/schedules/alert-digest/route.ts`, a private Vercel Schedules function target (`schedule/v1beta` trigger, no `CRON_SECRET`). It is opt-in: only users with `users.reminderEmails` true (the "Weekly reminder email" switch in Settings, off by default) are processed at all, and the email footer links back to Settings to turn it off. Per opted-in user it calls `initializeBenefitUsage` for each active card (a new period can start without a sync, and alerts are built from usage rows), regenerates alerts, and sends one digest when any `credit_expiring` or `connection_broken` alert has `emailedAt` null. The email is a deadline list: a headline ("9 credits end in 24 days"), the five largest unused credits with card and end date, a count and total of the rest, and one button. It covers every active credit alert, not only the new ones, and all of them are stamped. Each named credit links to its benefit page (`/dashboard/benefit/[id]`), where one tap marks it used. Escalation or reactivation clears `emailedAt`, so a new stage emails again. `renewal_verdict` is never emailed. `credit-groups.ts` (`buildCreditGroups`, pure) skips credits past their `sunsetDate`, since discontinued credits still get usage rows.

### Cards Without a Bank Link

A card profile's `plaidConnectionId` is nullable. Onboarding (`/onboarding`) starts with the card list and `addManualCard` (`src/lib/actions.ts`) creates a profile with no connection and initializes its usage rows; linking through Plaid is the optional path (`/onboarding?link=1`, also "Link bank" in Settings). When a new link's card type matches a hand-added card, `attachOrCreateCardProfile` (`src/lib/card-profiles.ts`) attaches the link to that profile instead of creating a second one. One active profile per card type per user: usage rows are keyed by user and benefit.

For an unlinked card: nothing is auto-matched, so `getRewardsView` reports every credit as not auto-matchable (each row offers "I used it") and the MCP tools report `tracking: "manual"` and `transactions.connection: "not_linked"`; points, simulations, spending and connection alerts are skipped; `reprocessAllTransactions` keeps every touched or ended usage row and only rebuilds open, untouched ones. The benefit routes (redeem, preferences, activate) find the card with `findCardProfileForBenefit`, because "the user's active profile" is ambiguous once a user has two cards.

### MCP Server (`src/lib/mcp/`)

Read-only access for Claude at `/api/mcp` (Streamable HTTP, stateless, `@modelcontextprotocol/server` v2 `createMcpHandler`). Auth is a personal token (`Authorization: Bearer zurp_...`) created in Settings → Claude; `api_tokens` holds one row per user with only the SHA-256 hash (`tokens.ts`), and creating a token replaces the old one. The route verifies the token, rate-limits per user, and builds a fresh server scoped to that user (`server.ts`).

Tools: `list_cards`, `list_benefits` (filters: `card_id`, `unused_only`, `expiring_within_days`), `get_benefit` (how-to detail from the card registry), `list_transactions` (filters: dates, `merchant`, `category`, `credit_only`; shows which credit each purchase counted toward), `get_spending_summary` (totals by category, top merchants, month). `benefits.ts` (`buildBenefitStatuses`, pure) reports one row per benefit whose period is running now, skipping discontinued and out-of-season records; a credit with no usage row counts as fully unused, so the tools do not depend on a recent sync. `data.ts` loads all of a user's active cards in four queries, and posted spending transactions for a date range. `spending.ts` (pure) filters and totals them: purchases are positive amounts, refunds and statement credits negative and reported separately (the Spending page instead counts refunds as spending via `Math.abs`). Payments, transfers, income, bank fees, pending rows and annual fees are excluded. Known gap: `plaid-sync.ts` syncs every account in a Plaid Item with no account filter and `transactions` has no account id, so transactions (and credit matching) can include other accounts at the same bank. Every tool must stay read-only until there is a per-tool permission model. Claude.ai connectors need OAuth, which this does not have yet; the token works with Claude Code (`claude mcp add --transport http ... --header`).

### Card Registry

Card definitions live in `src/lib/cards/`. Each card file exports a `CardDefinition` with all benefits. The registry at `src/lib/cards/index.ts` aggregates them. `detect.ts` auto-detects card type from Plaid account metadata. To add a new card, create a new file in `src/lib/cards/` and register it in `index.ts`.

Every `CardDefinition` carries `lastVerifiedAt` (ISO date its benefits/fees/rates were last checked against issuer terms — 28 stamped 2026-08-13, see `docs/audits/zurp-card-audit-2026-08.md`; Sapphire Reserve and Amex Platinum re-verified 2026-12-03). Update it whenever a card's config is re-verified. Discontinued benefits are never deleted (usage history references their IDs): set a past `sunsetDate` and mark the copy DISCONTINUED — `BenefitDefinition` has no `isActive` field.

30 cards: CSR, CSP, CFF, CFU, Amex Gold, Amex Blue Cash Preferred, Amex Platinum, Citi Strata Elite, Citi Strata Premier, Capital One Venture X, Capital One Venture, Robinhood Gold, Bilt Palladium, Amex Blue Cash Everyday, Citi Custom Cash, Citi Double Cash, Discover it Cash Back, US Bank Altitude Connect, Wells Fargo Active Cash, Wells Fargo Autograph Journey, Amex Business Platinum, Apple Card, Capital One SavorOne, Delta SkyMiles Platinum, Hilton Honors Aspire, IHG One Rewards Premier, Chase Ink Business Preferred, Southwest Rapid Rewards Priority, United Explorer, World of Hyatt.

The Chase Freedom Flex (`chase-freedom-flex.ts`) has 5 benefits (6-month DashPass trial + 4 quarterly $10 DoorDash non-restaurant credits, all through 12/31/2027). $0 annual fee, Mastercard network. 1x base rate with 5% rotating quarterly categories (not modeled — changes each quarter), 3x dining/drugstores, 5x Chase Travel portal. Earns Chase UR points poolable with CSR/CSP. Points valued at 1.0-2.0cpp (via CSR/CSP transfer partners). Cell phone protection ends 9/20/2026; card drops its 3% FTF the same day.

The Chase Freedom Unlimited (`chase-freedom-unlimited.ts`) has 5 benefits (6-month DashPass trial + 4 quarterly $10 DoorDash non-restaurant credits, all through 12/31/2027). $0 annual fee, Visa network. 1.5x flat base rate (highest non-rotating Chase rate), 3x dining/drugstores, 5x Chase Travel portal. Earns Chase UR points poolable with CSR/CSP. Points valued at 1.0-2.0cpp (via CSR/CSP transfer partners).

The Amex Blue Cash Preferred (`amex-blue-cash-preferred.ts`) has 1 benefit (Disney Streaming Credit $10/mo — individual Disney+/Hulu/ESPN subscriptions qualify). First pure cash-back card in the system — `pointsCurrency: "cash_back"` with fixed 1.0cpp valuation. 6% US supermarkets (capped $6K/yr), 6% streaming (uncapped), 3% ground transit/gas (flights/cruises/car rentals excluded — 1%), 1% base. $95/yr fee. Amex network. No transfer partners. 2.7% FTF.

The Amex Platinum (`amex-platinum.ts`) has 23 benefit records across 5 period types including quarterly (Saks x2 sunset 2026-06-30 — benefit killed 7/1/2026, retained for history; CLEAR credit now $219; $250 Airbnb Experiences credit added 10/22/2026, locked until an Airbnb Luxe booking via Amex Travel; the hotel credit is now Amex's "$600 Lodging Credit" and covers Airbnb Luxe; Equinox credit left Amex's public page 10/22/2026 — existence unconfirmed, no sunset set). It uses `activeMonths` gating for Uber Cash month-specific credits ($15 Jan-Nov, $35 Dec). 5x flights capped at $500K/cal yr.

The Citi Strata Elite (`citi-strata-elite.ts`) has 2 benefits ($300 hotel credit via Citi Travel portal, Global Entry/TSA PreCheck). Its primary value is in earning rates via the points engine, not statement credits. Citi Nights 6x dining runs Fri–Sat 6PM–6AM ET (overnight window — the calculator's `matchesTimeWindow` supports endHour ≤ startHour wrapping to the next day).

The Citi Strata Premier (`citi-strata-premier.ts`) has 2 benefits ($100 annual hotel credit via Citi Travel portal, No FTF). Mid-tier sibling to Strata Elite — 1x base rate, 3x flights/dining/groceries/gas, 10x portal hotels/cars. $95/yr fee. Same ThankYou Points pool (`citi_tp`). Mastercard network. Issuer is "citi" (same as Strata Elite).

The Capital One Venture X (`capital-one-venture-x.ts`) has 3 benefits ($300 travel credit, 10K anniversary miles, Global Entry). Simplest premium card — 2x base rate on everything, 10x/5x portal hotels/flights, no monthly/quarterly credits.

The Capital One Venture (`capital-one-venture.ts`) has 3 benefit records but only 2 live ($120 Global Entry/TSA PreCheck every 4 years, No FTF; the "$250 annual travel credit" was actually a one-time first-year welcome-offer component and is sunset 2026-04-30, retained for usage history). Mid-tier sibling to Venture X — flat 2x base rate, 5x portal hotels/rentals (NOT flights — those stay 2x). $95/yr fee, Visa network. Same Capital One miles pool. Points valued at 1.0-1.5cpp. Issuer is "capital_one" (same as Venture X).

The Robinhood Gold (`robinhood-gold.ts`) has 1 benefit record (No FTF — sunset 2026-06-30: accounts opened on/after 7/1/2026 pay 3% FTF; earlier accounts grandfathered). Its value is entirely in its 3x flat earning rate (highest base rate of any card). 5x on Robinhood Travel portal with $3,500/yr cap (verified against Robinhood's own terms). $50/yr fee (Robinhood Gold membership). Points valued at 1.0cpp fixed only via brokerage redemption (statement credits pay 0.7cpp). No transfer partners, no lounges, no statement credits, no cell phone protection.

The Bilt Palladium (`bilt-palladium.ts`) has 4 benefit records from 3 logical benefits: $400/yr hotel credit via Bilt Travel portal ($200 semi-annual via expandCycles), $200/yr Bilt Cash annual credit, and No FTF. 2x base earning plus bonus categories: up to 5x Bilt Dining, 4x Bilt Travel hotels, 3x Bilt Travel flights, 4x Lyft (rent/mortgage 1.25x not modeled — no rent category in the taxonomy). 24-25 transfer partners (Wyndham 1:1, I Prefer 1:2, Accor 3:2) with Rent Day 75% bonus. Points valued at 1.5-2.2cpp. $495/yr fee. Issuer is "bilt" for Plaid detection.

The Amex Blue Cash Everyday (`amex-blue-cash-everyday.ts`) has 2 benefits (Disney Streaming Credit $7/mo — individual services qualify; Home Chef $15/mo). $0 annual fee, Amex network. 3% US supermarkets (capped $6K/yr), 3% gas (capped $6K/yr), 3% online retail (capped $6K/yr), 1% base. Cash back currency at fixed 1.0cpp valuation. 2.7% FTF.

The Citi Custom Cash (`citi-custom-cash.ts`) has 0 benefits (no trackable statement credits). $0 annual fee, Mastercard network. Auto-selects 5% on top spending category per billing cycle ($500 cap, not modeled in static config). 1% base. ThankYou Points poolable with Strata cards. 3% FTF.

The Citi Double Cash (`citi-double-cash.ts`) has 0 benefits (no trackable statement credits). $0 annual fee, Mastercard network. Effective 2% flat rate (1% on purchase + 1% on payment). ThankYou Points poolable with Strata cards. 3% FTF.

The Discover it Cash Back (`discover-it-cash-back.ts`) has 0 benefits (no trackable statement credits). $0 annual fee, Discover network. 5% rotating quarterly categories ($1,500/qtr cap, not modeled), 1% base. Year 1 Cashback Match doubles all earnings (not modeled). No FTF.

The US Bank Altitude Connect (`us-bank-altitude-connect.ts`) has 2 benefits (Global Entry/TSA PreCheck $100/4yr, GigSky global eSIM data through 11/30/2026). $0 annual fee, Visa network. 5x US Bank Rewards Center, 4x travel/gas ($4K/yr gas cap), 2x dining/groceries/streaming, 1x base. Priority Pass (4 visits/yr) tracked in perk matrix only.

The Wells Fargo Active Cash (`wells-fargo-active-cash.ts`) has 0 benefits (no trackable statement credits). $0 annual fee, Visa network. Flat 2% cash back on all purchases (uncapped). Cell phone protection ($600/claim) and CDW ($50K secondary) tracked in perk matrix only. 3% FTF.

The Wells Fargo Autograph Journey (`wells-fargo-autograph-journey.ts`) has 1 benefit (Airline Credit $50/anniversary-year, any airline charge $50+, cycle annual_anniversary). $95 annual fee, Visa network. 5x hotels, 4x airlines, 3x restaurants and other travel (incl. rental cars), 1x everything else (no gas/streaming/phone bonus). 8 airline transfer partners at 1:1 (Flying Blue, Avianca, BA, Iberia, Virgin Atlantic, Aer Lingus, JetBlue, Cathay Pacific) + Choice 1:2 and Wyndham. No FTF.

The Amex Business Platinum (`amex-business-platinum.ts`) has 4 benefits (hotel credit x2 semi-annual, Dell credit, Global Entry, CLEAR Plus). $895 annual fee, Amex network. 5x Amex Travel portal, 1x base. Earns Amex MR points. Points valued at 1.0-2.0cpp (via transfer partners).

The Apple Card (`apple-card.ts`) has 0 benefits (Daily Cash is earning structure, not a trackable credit). $0 annual fee, Mastercard network. Issuer is "goldman_sachs" (Chase acquisition announced Jan 2026, ~24-month migration; Goldman still services accounts). 3% at select merchants (Apple, Uber, Nike, Exxon/Mobil, Walgreens, Ace Hardware, Booking.com, ChargePoint, Hertz) via merchant_match conditions, 1% base (2% Apple Pay). Cash back currency at fixed 1.0cpp. No FTF.

The Capital One Savor (`capital-one-savor.ts`, renamed from SavorOne in Oct 2024; card id stays `capital_one_savor`) has 0 benefits. $0 annual fee, Mastercard network. 8x Capital One Entertainment portal, 5x travel portal hotels/vacation rentals, 3x dining/entertainment/streaming/groceries, 1% base. Cash back currency at fixed 1.0cpp. No FTF. Note: Capital One reused the "SavorOne" name for a different fair-credit card with an annual fee — detection collision documented in detect.ts.

The Delta SkyMiles Platinum (`delta-platinum.ts`) has 5 benefit records, 3 live ($150/yr Delta Stays credit, $120/yr Resy credit $10/mo, $120/yr rideshare credit $10/mo) and 2 sunset for history (the "$200 flight credit" was actually a Delta Gold benefit, never Platinum; Uber One enrollment closed 6/25/2026). Companion Certificate tracked in perk matrix only. $350 annual fee, Amex network. 3x Delta flights (merchant_match), 3x hotels, 2x dining/groceries, 1x base. Delta SkyMiles valued at 1.0-1.4cpp. No Sky Club access (eliminated Jan 2024).

The Hilton Honors Aspire (`hilton-aspire.ts`) has 7 benefits ($200 resort credit x2 semi-annual at participating Hilton Resorts, $50 flight credit x4 quarterly — airfare eligible, not incidentals-only, $219 CLEAR Plus). Free Night Certificate tracked in perk matrix only. $550 annual fee, Amex network. 14x Hilton (merchant_match, 13 brands), 7x flights/dining/cars, 3x base. Hilton points valued at 0.5-0.8cpp. Has cell phone protection ($800/claim).

The IHG One Rewards Premier (`ihg-premier.ts`) has 2 benefits (Global Entry $120/quadrennial, $50/yr United TravelBank cash requiring MileagePlus registration). Free Night Certificate tracked in perk matrix only. $99 annual fee, Visa network. 10x IHG (merchant_match, 13 brands), 5x flights/cars/dining/gas, 3x base. IHG points valued at 0.5-0.8cpp.

The Chase Ink Business Preferred (`ink-business-preferred.ts`) has 2 benefits (complimentary DashPass, $10/mo DoorDash non-restaurant credit, both through 12/31/2027). $95 annual fee, Visa network. 5x Lyft (merchant_match, through 9/30/2027), 3x travel/phone_services ($150K/yr combined cap), 1x base. Chase UR points valued at 1.0-2.0cpp (via transfer partners). Cell phone protection $1,000/claim, 3 claims/yr.

The Southwest Rapid Rewards Priority (`southwest-priority.ts`) has 1 benefit record, sunset for history (the $75/yr travel credit was discontinued in the July 2025 refresh, dead 12/31/2025). Extra Legroom upgrades + Group 5 boarding (replaced Upgraded Boardings Jan 2026) tracked in perk matrix only. $229 annual fee, Visa network. 4x Southwest flights (merchant_match), 2x dining, 2x gas, 1x base. Rapid Rewards points valued at 1.2-1.4cpp (post-2025 devaluations).

The United Explorer (`united-explorer.ts`) has 4 benefits ($100/yr United TravelBank cash gated on $10K calendar-year spend — not auto-matchable, $5/mo rideshare credit requiring annual enrollment, $10/mo Instacart credit through 12/31/2027, $120 Global Entry quadrennial). United Club passes tracked in perk matrix only. $150 annual fee, Visa network. 3x United flights (merchant_match; the 9x headline includes non-card member miles), 2x dining/hotels, 1x base. MileagePlus miles valued at 1.0-1.5cpp.

The World of Hyatt (`world-of-hyatt.ts`) has 0 benefits (both Free Night Certificates tracked in perk matrix only). $95 annual fee, Visa network. 4x Hyatt (merchant_match, 9 brands), 2x dining/flights/cars/transit/fitness, 1x base. Hyatt points valued at 1.5-2.2cpp.

## Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── globals.css         # Design tokens + theme (Tailwind v4)
│   ├── layout.tsx          # Root layout (fonts, ThemeProvider)
│   ├── page.tsx            # Landing page
│   ├── login/              # Auth pages (login, verify, error)
│   ├── onboarding/         # Wizard (card select, Plaid, processing, card-year)
│   ├── dashboard/          # Rewards (page.tsx) + verdict/; track|insights|alerts|compare are redirects
│   ├── benefits/           # Redirect stub → /dashboard
│   ├── spending/           # Redirect stub → /dashboard?tab=track
│   ├── compare/            # Redirect stub → /dashboard?tab=compare
│   ├── settings/           # User settings (card type, anniversary, connections)
│   ├── oauth-callback/     # Plaid OAuth redirect landing
│   ├── privacy|terms|security/ # Legal + security pages
│   ├── sandbox/            # Plaid test page (gated by NEXT_PUBLIC_ENABLE_SANDBOX)
│   ├── error.tsx           # Global error boundary
│   ├── not-found.tsx       # 404 page
│   └── api/                # API routes (auth, onboarding, plaid, benefits, transactions, insights)
├── components/
│   ├── ui/                 # 11 primitives (Button, Card, Badge, ProgressBar, Table, etc.)
│   ├── AppShell.tsx        # Sidebar layout
│   ├── RemoveCardButton.tsx # Card removal with confirmation
│   ├── PlaidLink.tsx       # Plaid Link wrapper
│   └── ThemeProvider.tsx   # Dark mode provider
├── lib/
│   ├── engine/             # Pure matching engine + tests
│   ├── insights/           # Insights Engine v3 (generators, scoring, orchestrator, suppression)
│   ├── rewards/            # Card-year earned / unclaimed / expired math + Rewards query
│   ├── verdict/            # Keep/switch decision, reasons, robustness, next steps
│   ├── alerts/             # Alert stream (credit_expiring, renewal_verdict, connection_broken)
│   ├── spending/           # Spending analysis (categories, queries)
│   ├── cards/              # Card definitions registry + auto-detection (30 cards)
│   ├── points/             # Points earn model (category mapper, earn configs, simulator)
│   ├── auth.ts             # NextAuth config (lazy)
│   ├── auth-helpers.ts     # getAuthUser(), requireAuth()
│   ├── actions.ts          # Server actions (updateCardType, removeCardProfile)
│   ├── queries.ts          # Server-only data fetching
│   ├── plaid.ts            # Plaid API client
│   ├── plaid-sync.ts       # Shared sync logic (API route, webhook)
│   ├── plaid-webhook-verify.ts # Plaid-Verification JWT verification (ES256)
│   ├── notifications.ts    # Connection health alerts
│   ├── encryption.ts       # AES-256-GCM for Plaid tokens
│   └── types.ts            # All TypeScript types
└── db/
    ├── schema.ts           # Drizzle schema (20 tables + relations)
    ├── seed.ts             # Seed script
    └── index.ts            # DB client (lazy Proxy)
```

## Implementation Status

- [x] Phase 1: Scaffolding, schema, seed data
- [x] Phase 2: Core engine (matching, anniversary, cycle utils)
- [x] Phase 3: Plaid integration (sandbox)
- [x] Phase 4: Auth + user management
- [x] Phase 5: Dashboard UI
- [x] Phase 6: Polish, webhooks, deployment
- [x] Phase 7: Insights Engine v3 — 12 categories (A1-A3, P1-P2, B1-B4, C0-C2), dismiss suppression, expandable display, dynamic P2, cross-card A3, 6-cycle streak counting, C0 refresh, competitor staleness
- [x] Phase 8: Compare Page + Points Earn Model — category mapper, 4 card earn configs, simulator, perk matrix, tabbed UI
- [x] Phase 9: Amex Platinum — 21 benefits, quarterly cycle types, activeMonths gating, earn config, A2 swap templates, competitor map
- [x] Phase 10: Citi Strata Elite — time-window conditions (Citi Nights 6x), portal mode toggle, 5-card comparison, datetime from Plaid
- [x] Phase 11: Capital One Venture X — 3 benefits, 2x base rate, 10x/5x portal earn config, 6-card comparison, 18 competitor map entries
- [x] Phase 12: Robinhood Gold — 1 benefit (No FTF), 3x base rate, 5x portal with $3,500/yr cap, 7-card comparison, 10 competitor map entries
- [x] Phase 13: Bilt Palladium — 4 benefits (hotel credit x2, Bilt Cash annual, No FTF), 2x base rate, 23 transfer partners, 8-card comparison, 10 competitor map entries
- [x] Phase 14: Capital One Venture — 3 benefits (travel credit, Global Entry, No FTF), 2x base rate, 5x portal hotels/rentals, 9-card comparison, 10 competitor map entries
- [x] Phase 15: Citi Strata Premier — 2 benefits (hotel credit, No FTF), 1x base rate, 3x flights/dining/groceries/gas, 10x portal hotels, 10-card comparison, 10 competitor map entries
- [x] Phase 16: Chase Freedom Flex — 1 benefit (DashPass), 1x base rate, 3x dining/drugstores, 5x portal, $0 fee, Mastercard, cell phone protection, 12-card comparison
- [x] Phase 17: Chase Freedom Unlimited — 1 benefit (DashPass), 1.5x base rate, 3x dining/drugstores, 5x portal, $0 fee, Visa, 12-card comparison
- [x] Phase 18: Amex Blue Cash Preferred — 0 benefits, first cash-back card (`cash_back` currency), 6%/6%/3%/3%/1% earn rates, $6K grocery cap, 13-card comparison
- [x] Phase 19: Tier-2 Cards — 7 new cards (Amex BCE, Citi Custom Cash, Citi Double Cash, Discover it, US Bank Altitude Connect, WF Active Cash, WF Autograph Journey), 3 statement credits, 7 earn configs, 20-card comparison, perk matrix expansion, issuer detection aliases
- [x] Phase 20: Tier-3 Cards — 10 new cards (Amex Business Platinum, Apple Card, Capital One SavorOne, Delta SkyMiles Platinum, Hilton Honors Aspire, IHG One Rewards Premier, Chase Ink Business Preferred, Southwest Rapid Rewards Priority, United Explorer, World of Hyatt), certificate benefits to perk matrix only, goldman_sachs issuer detection, 19 competitor map entries, 30-card comparison

### Sync Architecture

Transaction syncing uses a shared `triggerSync()` function (`src/lib/plaid-sync.ts`) called from:
- **API route** (`POST /api/plaid/sync`) — user-triggered manual sync via dashboard button, with a 24-hour per-connection cooldown
- **Webhook** (`POST /api/plaid/webhook`) — Plaid pushes `TRANSACTIONS` events (`INITIAL_UPDATE`, `HISTORICAL_UPDATE`, `SYNC_UPDATES_AVAILABLE`) and `ITEM` events (`NEW_ACCOUNTS_AVAILABLE`, `ERROR`, `PENDING_EXPIRATION`)

Webhooks are verified before processing: the `Plaid-Verification` header carries an ES256 JWT signed by Plaid; `src/lib/plaid-webhook-verify.ts` fetches the signing key via `/webhook_verification_key/get`, verifies the JWT, and checks the `request_body_sha256` claim against the raw body. Missing/invalid signatures are rejected with `401`. There is NO scheduled sync: the weekly `alert-digest` schedule only refreshes alerts and sends reminder emails (see Alerts).

**Card account only.** A Plaid Item covers every account the user shared at the bank. New links request only credit cards (`account_filters` in `create-link-token`), and each sync stores only the card account's transactions, tagged with `transactions.accountId`. The card account is re-derived every sync with `/accounts/get` (`src/lib/plaid-accounts.ts`, pure): the stored `plaidConnections.accountId` if it is a credit card, else the Item's only credit card (and the stored id is corrected), else every credit card; never a non-card account. The sync cursor still tracks the whole Item. Rows synced before this have `accountId` null; `scripts/backfill-transaction-accounts.ts` (dry run by default) tags them, deletes other accounts' rows and reprocesses matching; with `--remove-cardless` it also unlinks Items that contain no credit card. It was applied on 2026-12-04: only 4 of 43 reachable Items contained a credit card, the other 33 (checking, savings, PayPal, prepaid) were unlinked, and 6 that Plaid rejected were left untouched with `accountId` null rows. Re-run it after this code deploys, since the old sync keeps adding untagged rows until then.

Connection health alerts (`src/lib/notifications.ts`) surface stale/reauth/disconnected states as banners in the dashboard.

### Deployment (Vercel)

- Sandbox page gated behind `NEXT_PUBLIC_ENABLE_SANDBOX=true` env var
- Schema changes: apply with `npm run db:push` (diffs `schema.ts` against live Neon). The build is plain `next build` — no migration step. **Never run `db:migrate`**: the files in `drizzle/` were never applied and contain tables that already exist (see `drizzle/README.md`).

## Spec Documents

- `docs/architecture/zurp.md` — Full app spec (data model, matching engine, benefits)
- `docs/architecture/design-principles.md` — S-tier SaaS dashboard design checklist
- `docs/engines/insights-engine.md` — Insights Engine v3 spec (categories, scoring, templates, display rules, suppression)
- `docs/engines/points-engine.md` — Points earn model spec (category taxonomy, earn rates, caps)
- `docs/engines/llm-classification-tier.md` — LLM merchant-classification tier spec (Tier L cache, model policy; implemented — model eval still to run)
- `docs/styling/style-guide.md` — Brand colors, typography, spacing, motion
- `docs/catalogs/` — Card benefit catalogs organized by tier (tier-1, tier-2, tier-3) covering 30 cards
- `docs/terms/` — Privacy policy, terms of service, security documentation
- `public/zurp-logo.svg` — Logo
