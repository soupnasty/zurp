"use client";

import { useState } from "react";

import { CardSelection } from "./CardSelection";
import { PlaidLinkButton } from "@/components/PlaidLink";
import { createCardProfile } from "../actions";
import { addManualCard } from "@/lib/actions";

interface Card {
  id: string;
  name: string;
  issuer: string;
  annualFee: number;
}

interface DetectedCard {
  cardId: string;
  confidence: "high" | "low";
}

interface OnboardingWizardProps {
  userId: string;
  cards: Card[];
  /** Open the bank link straight away (from "Link bank" in Settings). */
  startWithLink?: boolean;
}

const panel =
  "rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-secondary)] p-6";
const textButton =
  "min-h-[44px] text-sm font-medium text-[var(--color-accent-cyan)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-60";

/**
 * Adding a card. The default is to pick it from the list: benefits and
 * deadlines need no bank login. Linking the bank is the optional path,
 * for credits tracked from transactions.
 */
export function OnboardingWizard({ userId, cards, startWithLink = false }: OnboardingWizardProps) {
  const [mode, setMode] = useState<"pick" | "link">(startWithLink ? "link" : "pick");
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [showCardFallback, setShowCardFallback] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncAndRedirect = (connId: string, cardType: string) => {
    window.location.href = `/onboarding/processing?connectionId=${encodeURIComponent(connId)}&cardType=${encodeURIComponent(cardType)}`;
  };

  const handleManualSelect = async (cardId: string) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const { cardProfileId } = await addManualCard(cardId);
      window.location.href = `/onboarding/card-year?card=${encodeURIComponent(cardProfileId)}`;
    } catch {
      setError("Failed to add card. Please try again.");
      setSaving(false);
    }
  };

  const handlePlaidSuccess = async (result: {
    connectionId: string;
    cardProfileId: string | null;
    detectedCard: DetectedCard | null;
  }) => {
    setConnectionId(result.connectionId);
    setError(null);

    if (result.cardProfileId && result.detectedCard) {
      syncAndRedirect(result.connectionId, result.detectedCard.cardId);
    } else {
      setShowCardFallback(true);
    }
  };

  const handleLinkedSelect = async (cardId: string) => {
    if (!connectionId) return;
    setError(null);

    try {
      await createCardProfile(cardId, connectionId);
      syncAndRedirect(connectionId, cardId);
    } catch {
      setError("Failed to add card. Please try again.");
    }
  };

  const errorLine = error && (
    <p className="mt-4 text-sm text-[var(--color-danger)]">{error}</p>
  );

  if (mode === "pick") {
    return (
      <div className="flex flex-col gap-4">
        {/* Above the list: with 30 cards, anything below it is never seen. */}
        <div className="flex flex-col items-start gap-1 px-1">
          <p className="text-sm text-[var(--text-secondary)]">
            No bank login needed. You mark credits as you use them.
          </p>
          <button onClick={() => { setError(null); setMode("link"); }} disabled={saving} className={textButton}>
            Or link your card through your bank to track credits automatically
          </button>
        </div>
        <div className={panel}>
          <CardSelection cards={cards} onSelect={handleManualSelect} detectedCardId={null} />
          {errorLine}
        </div>
      </div>
    );
  }

  // Link mode: PlaidLink auto-opens on mount. The card list shows only if
  // the linked account's card could not be identified.
  return (
    <div className="flex flex-col">
      {showCardFallback ? (
        <div className={panel}>
          <CardSelection cards={cards} onSelect={handleLinkedSelect} detectedCardId={null} />
          {errorLine}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 py-16">
          <PlaidLinkButton
            userId={userId}
            onSuccess={handlePlaidSuccess}
            onError={setError}
          />
          {error && <p className="mt-2 text-sm text-[var(--color-danger)]">{error}</p>}
          {!connectionId && (
            <button onClick={() => { setError(null); setMode("pick"); }} className={textButton}>
              Add a card without linking
            </button>
          )}
        </div>
      )}
    </div>
  );
}
