# CRUMB: jar cake stall POS (proof of concept)

Routes (hash based, no server config needed): `#home` menu, `#pos` counter, `#collect` collection screen.

## Change stall details
- `src/config.ts`: brand name, UPI id, stall info, WhatsApp message text, first order number.
- `src/data/flavors.ts`: flavor names, prices, colors, stock, toppings, and `image` paths (drop PNG/WebP files into `public/jars/`).

## Build and deploy (Cloudflare Pages)
    npm install
    npm run build        # output in dist/
Build command `npm run build`, output directory `dist`.

## Known limits of this proof of concept
- Data is stored in each browser's localStorage. The counter and collection screens share data only when open in the same browser. For two phones, replace `ledgerStore` in `src/lib/store.ts` with a Supabase-backed store (same get/set/subscribe shape).
- No staff login yet.
