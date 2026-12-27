// DONATE TO THE GAMEMAKER (Nigel, 2026-12-22): a link on
// entering the world; any amount — even $0.00. The gift is
// recorded on the Tender's own account by the Stripe
// webhook (a $0.00 gift rides a no-cost Checkout session,
// which Stripe completes with no payment method collected).
// Since 2026-12-26 it grants no access — the 3D terrain
// stands open to every Tender from the beginning — it is
// simply a gift, and the record is its thank-you ledger.
import { sqlite } from "./store.js";

export function donationAccessGranted(tenderId: number): boolean {
  const row = sqlite
    .prepare("SELECT id FROM dimension_donations WHERE tender_id = ? LIMIT 1")
    .get(tenderId);
  return !!row;
}

/** For progress views keyed by owner key ("tender:<id>"). */
export function donationAccessForOwner(ownerKey: string): boolean {
  const m = /^tender:(\d+)$/.exec(ownerKey);
  return m ? donationAccessGranted(Number(m[1])) : false;
}

/** The webhook's grant. Session id unique, insert conflict-
 *  quiet: a redelivered webhook grants exactly once, and
 *  repeat donations each keep their own row. */
export function grantDonation(tenderId: number, stripeSessionId: string, amountCents: number): void {
  sqlite
    .prepare("INSERT INTO dimension_donations (tender_id, stripe_session_id, amount_cents, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING")
    .run(tenderId, stripeSessionId, Math.max(0, Math.floor(amountCents) || 0), Date.now());
}
