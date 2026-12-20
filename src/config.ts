// ─────────────────────────────────────────────────────────────
// Everything stall-specific lives here (and in data/flavors.ts).
// Anything marked PLACEHOLDER should be replaced before the event.
// ─────────────────────────────────────────────────────────────

export const BRAND = {
  name: 'CRUMB', // PLACEHOLDER brand name
  seasonTag: 'Christmas Edition',
  quote: {
    before: 'Layered each morning before the stall opens, ',
    accent: 'never frozen, never rushed.',
  },
};

export const STALL = {
  location: 'Campus Christmas Fest · Stall 12', // PLACEHOLDER
  hours: 'Event days · 4 PM to 10 PM', // PLACEHOLDER
  instagram: 'crumb.jarcakes', // PLACEHOLDER handle (no @)
  contact: '+91 90000 00000', // PLACEHOLDER
};

export const UPI = {
  id: 'yourstall@upi', // PLACEHOLDER UPI ID shown at the counter
  payee: 'Crumb Stall', // PLACEHOLDER
};

export const WHATSAPP = {
  // Added in front of 10-digit numbers typed at the counter.
  countryCode: '91',
  // The text that is pre-filled when the counter person taps "Send on WhatsApp".
  message: (o: { no: number; name: string; items: string; total: string }) =>
    `Hi ${o.name || 'there'}, your ${BRAND.name} order #${o.no} is confirmed.\n` +
    `${o.items}\nTotal ${o.total}.\nShow order #${o.no} at the collection counter.`,
};

export const FIRST_ORDER_NO = 101;
export const STORAGE_PREFIX = 'crumb.v1';
