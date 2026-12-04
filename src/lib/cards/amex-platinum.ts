import type { BenefitDetails, CardDefinition } from "@/lib/types";
import { defineBenefit, expandCycles, type BenefitInput } from "./helpers";

const CARD_ID = "amex_platinum";
const b = (input: BenefitInput) => defineBenefit(CARD_ID, input);

// ── Benefit Details ──

const uberCashDetails: BenefitDetails = {
  description:
    "Up to $200/year in Uber Cash: $15/month (Jan–Nov) and $35 in December. Uber Cash can be used for Uber rides, Uber Eats orders, and other Uber services. Credits are automatically added to your connected Uber account each month.",
  needToKnow: [
    "$15 a month from January to November, and $35 in December.",
    "It is added automatically to the Uber account your card is connected to.",
    "Works for Uber rides and Uber Eats orders.",
  ],
  finePrint: "Up to $200 a year in Uber Cash.",
  howToUse: [
    "Open the Uber app and go to Wallet",
    "Add your Platinum Card as the payment method",
    "Link your Amex and Uber accounts via amex.com/uber or the Amex app",
    "Uber Cash is automatically added at the start of each month",
    "Use for rides, Uber Eats, or grocery delivery",
  ],
  links: [
    { label: "Link your accounts", url: "https://www.americanexpress.com/en-us/benefits/uber/" },
    { label: "Uber", url: "https://www.uber.com" },
    { label: "Learn More", url: "https://www.americanexpress.com/us/credit-cards/card/platinum/" },
  ],
};

const uberOneDetails: BenefitDetails = {
  description:
    "Up to $120 per calendar year in statement credits reimbursing an auto-renewing Uber One membership charged to your Platinum Card. This is a statement-credit reimbursement, not a direct subscription waiver — you pay for Uber One with the card and the charge is credited back. Uber One includes $0 delivery fees, up to 10% off eligible Uber Eats orders, and 5% off eligible Uber rides.",
  needToKnow: [
    "You pay for an auto-renewing Uber One membership with the card and the charge is credited back. It is not a free subscription.",
  ],
  finePrint: "Up to $120 per calendar year in statement credits.",
  howToUse: [
    "Sign up for an auto-renewing Uber One membership in the Uber app",
    "Pay for the membership with your Platinum Card",
    "Statement credits (up to $120/calendar year) post automatically to reimburse the membership charge",
    "Benefits apply to eligible Uber rides and Uber Eats orders",
  ],
  links: [
    { label: "Link your accounts", url: "https://www.americanexpress.com/en-us/benefits/uber/" },
    { label: "Uber One", url: "https://www.uber.com/us/en/u/uber-one/" },
  ],
};

const digitalEntertainmentDetails: BenefitDetails = {
  description:
    "Up to $25/month in statement credits for eligible digital entertainment subscriptions: Disney+, Disney+ Bundle, Hulu, ESPN+, The New York Times, The Wall Street Journal, YouTube Premium, YouTube TV, Peacock, and Paramount+. Must enroll before first purchase.",
  needToKnow: [
    "Enroll before your first purchase.",
    "Eligible: Disney+, the Disney+ Bundle, Hulu, ESPN+, The New York Times, The Wall Street Journal, YouTube Premium, YouTube TV, Peacock and Paramount+.",
  ],
  finePrint: "Up to $25 a month in statement credits.",
  howToUse: [
    "Open the Amex app or log in to americanexpress.com",
    "Go to Benefits → find the Digital Entertainment Credit",
    "Tap to enroll in the benefit",
    "Subscribe to an eligible streaming service using your Platinum Card",
    "Statement credit posts automatically after the charge",
  ],
  links: [
    { label: "Amex Benefits", url: "https://www.americanexpress.com/en-us/benefits/discover/" },
    { label: "Eligible services", url: "https://www.americanexpress.com/us/credit-cards/card/platinum/digital-entertainment-credit/" },
    { label: "Learn More", url: "https://www.americanexpress.com/us/credit-cards/card/platinum/" },
  ],
};

const walmartPlusDetails: BenefitDetails = {
  description:
    "Up to $12.95/month in statement credits covering the cost of a Walmart+ membership. Includes free delivery from your local store, free shipping with no minimum, member prices on fuel, and more.",
  needToKnow: [
    "Enroll before your first purchase.",
    "Covers the monthly Walmart+ membership fee.",
  ],
  finePrint: "Up to $12.95 a month in statement credits.",
  howToUse: [
    "Open the Amex app or log in to americanexpress.com",
    "Go to Benefits → find the Walmart+ Credit",
    "Tap to enroll in the benefit",
    "Sign up for Walmart+ using your Platinum Card",
    "Statement credit posts automatically after the monthly charge",
  ],
  links: [
    { label: "Amex Benefits", url: "https://www.americanexpress.com/en-us/benefits/discover/" },
    { label: "Walmart+", url: "https://www.walmart.com/plus" },
  ],
};

const resyCreditDetails: BenefitDetails = {
  description:
    "Up to $100 per quarter in statement credits for purchases at qualifying U.S. Resy restaurants. Since August 2026 the venue must show the \"Resy Credit eligible\" badge, and select Tock restaurants also qualify. Must enroll before first purchase. Unused credit in one quarter does NOT carry to the next.",
  needToKnow: [
    "Enroll before your first purchase.",
    "The restaurant must show the \"Resy Credit eligible\" badge (required since August 2026). Select Tock restaurants also qualify.",
    "You do not need to book through Resy. Paying with the card is enough.",
    "Unused credit does not carry over to the next quarter.",
  ],
  finePrint: "Up to $100 a quarter, $400 a year, at qualifying U.S. Resy restaurants.",
  howToUse: [
    "Open the Amex app or log in to americanexpress.com",
    "Go to Benefits → find the Resy Credit",
    "Tap to enroll in the benefit",
    "Dine at a Resy-affiliated restaurant and pay with your Platinum Card, or make a purchase on Resy.com/app",
    "Statement credit posts automatically after the charge",
  ],
  links: [
    { label: "Resy", url: "https://resy.com" },
    { label: "Amex Benefits", url: "https://www.americanexpress.com/en-us/benefits/discover/" },
  ],
};

const lululemonDetails: BenefitDetails = {
  description:
    "Up to $75 per quarter in statement credits for purchases at lululemon (in-store or online). Must enroll before first purchase. Unused credit in one quarter does NOT carry to the next.",
  needToKnow: [
    "Enroll before your first purchase.",
    "Works in store or online.",
    "Unused credit does not carry over to the next quarter.",
  ],
  finePrint: "Up to $75 a quarter, $300 a year.",
  howToUse: [
    "Open the Amex app or log in to americanexpress.com",
    "Go to Benefits → find the lululemon Credit",
    "Tap to enroll in the benefit",
    "Shop at any lululemon location or on lululemon.com using your Platinum Card",
    "Statement credit posts automatically after the charge",
  ],
  links: [
    { label: "lululemon", url: "https://www.lululemon.com" },
    { label: "Amex Benefits", url: "https://www.americanexpress.com/en-us/benefits/discover/" },
  ],
};

const hotelCreditDetails: BenefitDetails = {
  description:
    "Up to $300 per half-year ($600 annual total) in statement credits for prepaid Fine Hotels + Resorts, The Hotel Collection and Airbnb Luxe bookings made through AmexTravel.com or the Amex Travel app (Amex now calls this the $600 Lodging Credit). The Hotel Collection and Airbnb Luxe need a two-night minimum; Fine Hotels + Resorts needs two nights only for bookings from January 1, 2027. The booking must be processed by June 30 or December 31 to count for that half.",
  needToKnow: [
    "Book a prepaid stay through AmexTravel.com or the Amex Travel app: Fine Hotels + Resorts, The Hotel Collection or Airbnb Luxe.",
    "The Hotel Collection and Airbnb Luxe need a two-night minimum. Fine Hotels + Resorts needs two nights only for bookings from January 1, 2027.",
    "The booking must be processed by June 30 or December 31 to count for that half.",
  ],
  finePrint: "Up to $300 per half-year, $600 a year. Amex calls this the $600 Lodging Credit.",
  howToUse: [
    "Go to AmexTravel.com or use the Amex app",
    "Search for Fine Hotels + Resorts, The Hotel Collection or Airbnb Luxe properties (Airbnb Luxe needs your Airbnb account linked to your Amex account)",
    "Book a prepaid stay using your Platinum Card (two nights for The Hotel Collection and Airbnb Luxe; for Fine Hotels + Resorts from 2027)",
    "Statement credit posts automatically after the charge",
  ],
  links: [
    { label: "AmexTravel.com", url: "https://travel.americanexpress.com" },
    { label: "Fine Hotels + Resorts", url: "https://www.americanexpress.com/en-us/travel/fine-hotels-resorts/" },
  ],
};

const saksCreditDetails: BenefitDetails = {
  description:
    "DISCONTINUED 7/1/2026. Formerly up to $50 per half-year ($100 annual total) in statement credits for purchases at Saks Fifth Avenue stores or saks.com. Replaced by non-guaranteed Amex Offers.",
  howToUse: [
    "Open the Amex app or log in to americanexpress.com",
    "Go to Benefits → find the Saks Fifth Avenue Credit",
    "Tap to enroll in the benefit",
    "Shop at Saks Fifth Avenue (in-store or online) using your Platinum Card",
    "Statement credit posts automatically after the charge",
  ],
  links: [
    { label: "Saks Fifth Avenue", url: "https://www.saksfifthavenue.com" },
    { label: "Amex Benefits", url: "https://www.americanexpress.com/en-us/benefits/discover/" },
  ],
};

const airlineFeeCreditDetails: BenefitDetails = {
  description:
    "Up to $200/year in statement credits for incidental fees charged by your selected qualifying airline. Covers baggage fees, seat upgrades, in-flight purchases, and other incidental charges. Does NOT cover airfare. Must select one airline per calendar year.",
  needToKnow: [
    "Select one qualifying airline each calendar year before you use it.",
    "Covers incidental fees such as checked bags, seat upgrades and in-flight purchases.",
    "Does not cover airfare.",
  ],
  finePrint: "Up to $200 per calendar year in statement credits.",
  howToUse: [
    "Log in to americanexpress.com",
    "Go to Benefits → Airline Fee Credit",
    "Select your preferred qualifying airline for the calendar year",
    "Pay for incidental fees (bags, seats, etc.) with your Platinum Card on that airline",
    "Statement credit posts automatically",
  ],
  links: [
    { label: "Select your airline", url: "https://global.americanexpress.com/card-benefits/detail/airline-fee/platinum" },
    { label: "Amex Benefits", url: "https://www.americanexpress.com/en-us/benefits/discover/" },
  ],
};

const equinoxDetails: BenefitDetails = {
  description:
    "Up to $300 per calendar year in statement credits toward an Equinox club membership or Equinox+ digital subscription paid with your Platinum Card. Enrollment required. Amex removed this credit from its public Platinum page on October 22, 2026 without an announcement, so check the Benefits tab of your account to confirm you still have it.",
  needToKnow: [
    "Enrollment is required.",
    "Amex removed this credit from its public Platinum page on October 22, 2026 with no announcement. Check the Benefits tab of your account to confirm you still have it.",
    "Applies to Equinox club dues or an Equinox+ digital subscription.",
  ],
  finePrint: "Up to $300 per calendar year in statement credits.",
  howToUse: [
    "Sign up for Equinox or Equinox+ using your Platinum Card",
    "Statement credits post automatically, up to $300 per calendar year",
    "Applies to Equinox club dues and Equinox+ digital membership",
  ],
  links: [
    { label: "Equinox", url: "https://www.equinox.com" },
    { label: "Amex Benefits", url: "https://www.americanexpress.com/en-us/benefits/discover/" },
  ],
};

const clearDetails: BenefitDetails = {
  description:
    "Up to $219/year in statement credits covering a CLEAR Plus membership (currently $219/yr after the 7/1/2026 price increase). CLEAR provides expedited security screening at 50+ airports and select stadiums.",
  needToKnow: [
    "Covers a CLEAR Plus membership, $219 a year since the July 1, 2026 price increase.",
  ],
  finePrint: "Up to $219 per year in statement credits.",
  howToUse: [
    "Sign up for CLEAR Plus at clearme.com or at an airport CLEAR pod",
    "Pay with your Platinum Card",
    "Statement credit posts automatically after the charge",
  ],
  links: [
    { label: "CLEAR", url: "https://www.clearme.com" },
    { label: "Amex Benefits", url: "https://www.americanexpress.com/en-us/benefits/discover/" },
  ],
};

const globalEntryDetails: BenefitDetails = {
  description:
    "Up to $120 statement credit every 4 years for Global Entry or TSA PreCheck application fees. Applies to the application fee only.",
  needToKnow: [
    "Covers the application fee only, for Global Entry or TSA PreCheck.",
  ],
  finePrint: "Up to $120 in statement credit every four years.",
  howToUse: [
    "Apply for Global Entry ($120) or TSA PreCheck (up to $85) through the official government sites",
    "Pay the application fee with your Platinum Card",
    "Statement credit posts automatically after the charge",
  ],
  links: [
    { label: "Global Entry", url: "https://www.cbp.gov/travel/trusted-traveler-programs/global-entry" },
    { label: "TSA PreCheck", url: "https://www.tsa.gov/precheck" },
  ],
};

const ouraDetails: BenefitDetails = {
  description:
    "Up to $200 per calendar year in statement credits when you buy an Oura Ring at ouraring.com with your Platinum Card. Enrollment required. Membership fees do not qualify.",
  needToKnow: [
    "Enrollment is required.",
    "Buy the ring at ouraring.com with your Platinum Card.",
    "Oura membership fees do not qualify.",
  ],
  finePrint: "Up to $200 per calendar year in statement credits.",
  howToUse: [
    "Enroll in the Oura credit under Benefits in the Amex app or on americanexpress.com",
    "Buy an Oura Ring at ouraring.com using your Platinum Card",
    "Statement credit posts automatically after the charge",
  ],
  links: [
    { label: "Oura", url: "https://ouraring.com" },
    { label: "Amex Benefits", url: "https://www.americanexpress.com/en-us/benefits/discover/" },
  ],
};

// ── Card Definition ──

export const amexPlatinum: CardDefinition = {
  id: CARD_ID,
  name: "American Express\u00AE Platinum Card",
  issuer: "amex",
  network: "amex",
  annualFee: 895,
  feeDescriptor: "annual membership fee",
  imageUrl: null,
  isActive: true,
  lastVerifiedAt: "2026-12-03",
  benefits: [
    // ── Quarterly Resy Credits ($100/quarter × 4) ──
    ...expandCycles(CARD_ID, {
      name: "Resy Credit", icon: "UtensilsCrossed", category: "dining",
      type: "credit", creditAmount: 100, merchantPatterns: ["resy"],
      autoMatchable: false, requiresActivation: true, priority: 10,
      notes: "Must enroll before first purchase. Reservation through Resy not required.",
      details: resyCreditDetails,
      lifestyleKey: "fine_dining",
    }, [
      { id: "plat_resy_credit_q1", cycle: "quarterly_q1", name: "Resy Credit (Q1)", description: "Up to $100 in statement credits for Resy dining (Jan\u2013Mar)." },
      { id: "plat_resy_credit_q2", cycle: "quarterly_q2", name: "Resy Credit (Q2)", description: "Up to $100 in statement credits for Resy dining (Apr\u2013Jun)." },
      { id: "plat_resy_credit_q3", cycle: "quarterly_q3", name: "Resy Credit (Q3)", description: "Up to $100 in statement credits for Resy dining (Jul\u2013Sep)." },
      { id: "plat_resy_credit_q4", cycle: "quarterly_q4", name: "Resy Credit (Q4)", description: "Up to $100 in statement credits for Resy dining (Oct\u2013Dec)." },
    ]),

    // ── Quarterly lululemon Credits ($75/quarter × 4) ──
    ...expandCycles(CARD_ID, {
      name: "lululemon Credit", icon: "ShoppingBag", category: "shopping",
      type: "credit", creditAmount: 75, merchantPatterns: ["lululemon"],
      autoMatchable: true, requiresActivation: true, priority: 20,
      notes: "Must enroll before first purchase.",
      details: lululemonDetails,
      lifestyleKey: "lululemon",
    }, [
      { id: "plat_lululemon_credit_q1", cycle: "quarterly_q1", name: "lululemon Credit (Q1)", description: "Up to $75 in statement credits at lululemon (Jan\u2013Mar)." },
      { id: "plat_lululemon_credit_q2", cycle: "quarterly_q2", name: "lululemon Credit (Q2)", description: "Up to $75 in statement credits at lululemon (Apr\u2013Jun)." },
      { id: "plat_lululemon_credit_q3", cycle: "quarterly_q3", name: "lululemon Credit (Q3)", description: "Up to $75 in statement credits at lululemon (Jul\u2013Sep)." },
      { id: "plat_lululemon_credit_q4", cycle: "quarterly_q4", name: "lululemon Credit (Q4)", description: "Up to $75 in statement credits at lululemon (Oct\u2013Dec)." },
    ]),

    // ── Semi-annual Hotel Credits ($300/half × 2) ──
    ...expandCycles(CARD_ID, {
      name: "Hotel Credit", icon: "Hotel", category: "travel",
      type: "credit", creditAmount: 300,
      merchantPatterns: ["fine hotels", "hotel collection", "amextravel", "amex travel"],
      autoMatchable: false, requiresActivation: false, priority: 15,
      notes: "Book prepaid through AmexTravel.com. FHR, The Hotel Collection or Airbnb Luxe. Two-night minimum for THC and Airbnb Luxe; for FHR from 1/1/2027.",
      details: hotelCreditDetails,
      lifestyleKey: "hotel_portal",
    }, [
      { id: "plat_hotel_credit_h1", cycle: "biannual_h1", name: "Hotel Credit (H1)", description: "Up to $300 in lodging credits via FHR/THC/Airbnb Luxe on AmexTravel.com (Jan\u2013Jun)." },
      { id: "plat_hotel_credit_h2", cycle: "biannual_h2", name: "Hotel Credit (H2)", description: "Up to $300 in lodging credits via FHR/THC/Airbnb Luxe on AmexTravel.com (Jul\u2013Dec)." },
    ]),

    // ── Semi-annual Saks Credits ($50/half × 2) — DISCONTINUED 7/1/2026 ──
    ...expandCycles(CARD_ID, {
      name: "Saks Fifth Avenue Credit", icon: "ShoppingBag", category: "shopping",
      type: "credit", creditAmount: 50,
      merchantPatterns: ["saks fifth avenue", "saks", "saks.com"],
      autoMatchable: true, requiresActivation: true, priority: 20,
      // Kept (not deleted) because users may have usage history. sunsetDate in
      // the past deactivates them going forward.
      notes: "Discontinued 7/1/2026, replaced by non-guaranteed Amex Offers. Retained for historical usage only.",
      sunsetDate: "2026-06-30",
      details: saksCreditDetails,
      lifestyleKey: "saks",
    }, [
      { id: "plat_saks_h1", cycle: "biannual_h1", name: "Saks Fifth Avenue Credit (H1)", description: "Discontinued 7/1/2026: up to $50 at Saks Fifth Avenue (Jan\u2013Jun)." },
      { id: "plat_saks_h2", cycle: "biannual_h2", name: "Saks Fifth Avenue Credit (H2)", description: "Discontinued 7/1/2026: up to $50 at Saks Fifth Avenue (Jul\u2013Dec)." },
    ]),

    // ── Monthly Benefits ──
    b({
      id: "plat_digital_entertainment",
      name: "Digital Entertainment Credit", icon: "Tv",
      category: "entertainment", type: "credit", creditAmount: 25, cycle: "monthly",
      merchantPatterns: [
        "disney+", "disneyplus", "hulu", "espn+", "espnplus",
        "new york times", "nytimes", "wall street journal", "wsj",
        "youtube premium", "youtube music", "youtube tv",
        "peacock", "paramount+", "paramount plus", "paramountplus",
      ],
      autoMatchable: true, requiresActivation: true, priority: 20,
      description: "Up to $25/month for eligible digital entertainment subscriptions.",
      notes: "Must enroll before first purchase. Eligible services include Disney+, Disney+ Bundle, Hulu, ESPN+, NYT, WSJ, YouTube Premium, YouTube TV, Peacock, Paramount+.",
      details: digitalEntertainmentDetails,
      lifestyleKey: ["disney_plus", "youtube_premium", "peacock", "paramount_plus", "nyt", "wsj"],
    }),
    b({
      id: "plat_uber_cash",
      name: "Uber Cash", icon: "Car",
      category: "transport", type: "credit", creditAmount: 15, cycle: "monthly",
      merchantPatterns: ["uber"],
      autoMatchable: true, requiresActivation: false, priority: 20,
      description: "Up to $15/month in Uber Cash (Jan\u2013Nov).",
      notes: "Uber Cash auto-deposits monthly. Use for rides, Uber Eats, or grocery delivery.",
      details: uberCashDetails,
      activeMonths: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      lifestyleKey: "uber",
    }),
    b({
      id: "plat_uber_cash_dec",
      name: "Uber Cash", icon: "Car",
      category: "transport", type: "credit", creditAmount: 35, cycle: "monthly",
      merchantPatterns: ["uber"],
      autoMatchable: true, requiresActivation: false, priority: 19,
      description: "Up to $35 in Uber Cash for December.",
      notes: "December bonus \u2014 higher Uber Cash allowance.",
      details: uberCashDetails,
      activeMonths: [11],
      lifestyleKey: "uber",
    }),
    b({
      id: "plat_walmart_plus",
      name: "Walmart+ Credit", icon: "ShoppingCart",
      category: "shopping", type: "credit", creditAmount: 12.95, cycle: "monthly",
      merchantPatterns: ["walmart+", "walmart plus", "walmart"],
      autoMatchable: true, requiresActivation: true, priority: 20,
      description: "Up to $12.95/month covering Walmart+ membership.",
      notes: "Must enroll before first purchase. Covers monthly Walmart+ subscription fee.",
      details: walmartPlusDetails,
      lifestyleKey: "walmart_plus",
    }),

    // ── Annual Calendar Benefits ──
    b({
      id: "plat_uber_one",
      name: "Uber One Membership", icon: "Car",
      category: "transport", type: "subscription", creditAmount: 120, cycle: "annual_calendar",
      merchantPatterns: ["uber"],
      autoMatchable: false, requiresActivation: true, priority: 25,
      description: "Up to $120/calendar year in statement credits reimbursing an auto-renewing Uber One membership.",
      notes: "Pay for an auto-renewing Uber One membership with the card; statement credits reimburse the charge (not a direct subscription waiver). Includes $0 delivery fees and discounts on rides.",
      details: uberOneDetails,
      lifestyleKey: "uber",
    }),
    b({
      id: "plat_airline_fee_credit",
      name: "Airline Fee Credit", icon: "Plane",
      category: "travel", type: "credit", creditAmount: 200, cycle: "annual_calendar",
      merchantPatterns: [],
      plaidCategories: ["TRAVEL_FLIGHTS", "TRANSPORTATION_AIRLINES_AND_AVIATION_SERVICES"],
      autoMatchable: false, requiresActivation: true, priority: 30,
      isCategoryFallback: true,
      description: "Up to $200/year for incidental airline fees on your selected airline.",
      notes: "Must select one airline per calendar year. Covers bags, seat upgrades, in-flight purchases \u2014 NOT airfare.",
      details: airlineFeeCreditDetails,
      lifestyleKey: "airline_fee",
    }),
    b({
      id: "plat_equinox",
      name: "Equinox Credit", icon: "Dumbbell",
      category: "fitness", type: "credit", creditAmount: 300, cycle: "annual_calendar",
      merchantPatterns: ["equinox"],
      autoMatchable: true, requiresActivation: true, priority: 20,
      description: "Up to $300/year toward Equinox membership.",
      // No sunsetDate: removal is unconfirmed (dropped from Amex's public page 10/22/2026, trackers still list it).
      notes: "Must enroll. Applies to Equinox club dues or Equinox+ digital membership. May be discontinued: absent from Amex's public card page since 10/22/2026.",
      details: equinoxDetails,
      lifestyleKey: "equinox",
    }),
    b({
      id: "plat_clear",
      name: "CLEAR+ Credit", icon: "Shield",
      category: "travel", type: "credit", creditAmount: 219, cycle: "annual_calendar",
      merchantPatterns: ["clear", "clearme"],
      autoMatchable: true, requiresActivation: false, priority: 20,
      description: "Up to $219/year covering CLEAR Plus membership.",
      notes: "Covers the annual CLEAR Plus membership fee ($219/yr as of 7/1/2026).",
      details: clearDetails,
      lifestyleKey: "clear_plus",
    }),
    b({
      id: "plat_oura",
      name: "Oura Ring Credit", icon: "Activity",
      category: "fitness", type: "credit", creditAmount: 200, cycle: "annual_calendar",
      merchantPatterns: ["oura"],
      autoMatchable: true, requiresActivation: true, priority: 20,
      description: "Up to $200/year toward an Oura Ring bought at ouraring.com.",
      notes: "Must enroll. Ring purchase only, not membership fees.",
      details: ouraDetails,
      lifestyleKey: "oura",
    }),

    b({
      id: "plat_airbnb_experiences",
      name: "Airbnb Experiences Credit", icon: "Compass",
      category: "travel", type: "credit", creditAmount: 250, cycle: "annual_calendar",
      merchantPatterns: ["airbnb"],
      autoMatchable: false, requiresActivation: true, priority: 16,
      description: "Up to $250/year on Airbnb Experiences, unlocked by an Airbnb Luxe booking through Amex Travel.",
      notes: "Locked until a prepaid Airbnb Luxe booking made through AmexTravel.com or the Amex Travel app is confirmed; then usable through Dec 31 of that year. Cancelling the Luxe booking can reverse the credit.",
      details: {
        description:
          "Up to $250 per calendar year in statement credits on Airbnb Experiences bought directly from Airbnb. The credit is locked until you make a prepaid Airbnb Luxe booking through AmexTravel.com or the Amex Travel app; once that booking is confirmed, the credit is usable through December 31 of that year. Available since October 22, 2026.",
        needToKnow: [
          "Locked until you make a prepaid Airbnb Luxe booking through AmexTravel.com or the Amex Travel app.",
          "Once that booking is confirmed, the credit can be used through December 31 of that year.",
          "Buy the Experience directly from Airbnb.",
          "Cancelling the Luxe booking can reverse the credit.",
        ],
        finePrint: "Up to $250 per calendar year. Available since October 22, 2026.",
        howToUse: [
          "Link your Airbnb account to your American Express online account",
          "Book a prepaid Airbnb Luxe stay through AmexTravel.com or the Amex Travel app with your Platinum Card",
          "After the booking is confirmed, buy Airbnb Experiences at airbnb.com/experiences or in the Airbnb app with your Platinum Card",
          "Statement credits post automatically, up to $250 per calendar year",
        ],
        links: [
          { label: "Amex \u00D7 Airbnb", url: "https://www.americanexpress.com/en-us/travel/airbnb/" },
          { label: "Terms", url: "https://www.americanexpress.com/en-us/travel/programs-and-benefits/terms-and-conditions/" },
        ],
      },
    }),

    // ── Quadrennial ──
    b({
      id: "plat_global_entry",
      name: "Global Entry / TSA PreCheck", icon: "Shield",
      category: "travel", type: "credit", creditAmount: 120, cycle: "quadrennial",
      merchantPatterns: ["global entry", "tsa precheck", "tsa pre", "goes", "trusted traveler"],
      autoMatchable: true, requiresActivation: false, priority: 20,
      description: "Up to $120 every 4 years for Global Entry or TSA PreCheck.",
      notes: "Covers application fee only.",
      details: globalEntryDetails,
      lifestyleKey: "global_entry",
    }),
  ],
};
