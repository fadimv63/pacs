// ─────────────────────────────────────────────────────────────
// Everything stall-specific lives here (and in data/flavors.ts).
// The prices actually charged live in the database (supabase/schema.sql).
// ─────────────────────────────────────────────────────────────

export const BRAND = {
  name: 'CRUMB', // change the store name here
  seasonTag: 'Christmas Special',
};

export const STALL = {
  location: 'In front of CC (Central Complex)',
  address: 'Amal Jyothi College of Engineering, Kanjirappally',
  hours: '4:15 PM to 7:30 PM',
  instagram: '', // e.g. 'crumb.jarcakes' (no @). Empty = not shown
  contact: '', // e.g. '+91 90000 00000'. Empty = not shown
};

export const UPI = {
  id: 'yourstall@upi', // PLACEHOLDER: shown to the counter person
  payee: 'Crumb Stall', // PLACEHOLDER
};

export const WHATSAPP = {
  // Added in front of 10-digit numbers typed at the counter.
  countryCode: '91',
  // Text pre-filled when the counter person taps "Send on WhatsApp".
  message: (o: { code: string; name: string; items: string; total: string }) =>
    `Hi ${o.name || 'there'}, your ${BRAND.name} order #${o.code} is confirmed.\n` +
    `${o.items}\nTotal ${o.total}.\nShow order #${o.code} at the collection counter.`,
};

export const STORAGE_PREFIX = 'crumb.v2';
