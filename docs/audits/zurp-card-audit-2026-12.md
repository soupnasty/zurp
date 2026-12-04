# Card audit — December 2026 (Sapphire Reserve, Amex Platinum)

Re-verified 2026-12-03 against issuer pages. Only these two cards; the other 28 still carry the 2026-08-13 stamp. Method as in `zurp-card-audit-2026-08.md`: issuer terms first, trackers only where the issuer is silent, and third-party facts are marked.

## Chase Sapphire Reserve

Source: Chase application page and offer terms, https://creditcards.chase.com/rewards-credit-cards/sapphire/reserve (read 2026-12-03); 10th-anniversary announcement, https://www.chase.com/sapphire-cards/reserve-tenth-anniversary (2026-09-16).

| Record | Change | Basis |
|---|---|---|
| `csr_doordash_restaurant` | $5 restaurant promo became $15 on any qualifying order from 10/1/2026; end date 12/31/2027 → 12/31/2029 | Chase |
| `csr_doordash_nonrestaurant_1/2` | End date → 12/31/2029 | Chase |
| `csr_dashpass` | Activate by 12/31/2029; authorized users can activate | Chase |
| `csr_apple_tv`, `csr_apple_music` | 6/22/2027 is the activate-by date (at least 12 months from activation), not the end date. Values → $14.99 and $11.99/mo | Chase ($324/yr for the pair); per-service prices from MacRumors (third party) |
| `csr_dining_h1/h2` | `requiresActivation` → false: the credit is automatic; OpenTable enrollment is for reservation access only. 275+ → 400+ restaurants | Chase |
| `csr_peloton` | Memberships only, not equipment (copy) | Chase |
| `csr_select_hotel_credit_2026` | Confirmed ending 12/31/2026, not renewed. Deadline is on the prepaid booking; the stay can be in 2027 | Chase; TPG 2026-11-30 (third party) for the stay date and non-renewal |

Confirmed unchanged: $795 fee, travel credit, The Edit ($250 per prepaid booking, $500 per calendar year), StubHub (through 12/31/2027), Lyft (through 9/30/2027), Peloton amount (through 12/31/2027), Global Entry.

Not modeled: IHG Platinum Elite status (activate, through 12/31/2027), the $75K-spend benefits, and one-time 10th-anniversary Chase Offers (pay by 2026-12-14). From 1/1/2027 The Edit adds vacation homes (NerdWallet and TPG, 2026-11-05; third party).

Open modeling gap: `sunsetDate` cannot express "activate by X, then at least 12 months". The Apple records keep 2027-06-22, which undercounts for anyone who activates late.

## Amex Platinum

Source: Amex Travel programs and benefits terms, effective 10/22/2026, https://www.americanexpress.com/en-us/travel/programs-and-benefits/terms-and-conditions/ ; public card page, https://www.americanexpress.com/us/credit-cards/card/platinum/ (read 2026-12-03). Amex's per-benefit terms pages could not be read (JavaScript only).

| Record | Change | Basis |
|---|---|---|
| `plat_airbnb_experiences` (new) | $250 per calendar year on Airbnb Experiences, unlocked by a prepaid Airbnb Luxe booking through Amex Travel; from 10/22/2026 | Amex |
| `plat_hotel_credit_h1/h2` | Now the "$600 Lodging Credit": Airbnb Luxe qualifies. Two-night minimum applies to The Hotel Collection and Airbnb Luxe; to Fine Hotels + Resorts only from 1/1/2027 | Amex |
| `plat_oura` | `requiresActivation` → true; ring purchase at ouraring.com only, not membership | Amex card page as read by the audit; a second read of the page was cut off before this section |
| `plat_equinox` | `requiresActivation` → true; annual cap, not $25/month. **Existence unconfirmed**: Amex removed it from the public card page on 10/22/2026 with no announcement; One Mile at a Time and Frequent Miler still list it. No `sunsetDate` set | Wayback snapshots of the Amex page; third parties |
| `plat_resy_credit_q1–q4` | Venue must be marked "Resy Credit eligible" (since 8/1/2026); select Tock venues qualify (since 9/15/2026) | One Mile at a Time, travelupdate (third party); Amex says only "qualifying U.S. Resy restaurants" |

Confirmed unchanged: $895 fee, Resy and lululemon amounts, digital entertainment, Uber Cash, Uber One, Walmart+, airline fee credit, CLEAR, Global Entry, Saks discontinued 7/1/2026. No end date is published for any live credit.

Unresolved: whether Walmart+ and Uber One need enrollment (Amex's own pages disagree; flags left as they were).

## After changing benefit records

Run `npm run db:seed` so the `benefits` table has the new and changed rows (usage rows reference it), then reprocess affected cards if existing usage rows should pick up the new amounts.
