# CRUMB: jar cake stall (menu + staff POS)

Customers scan a QR and browse the menu and cart (they cannot place orders). Staff sign in at `/login`, take orders at `/pos`, and hand them over at `/collect`. Data lives in Supabase.

Store name, stall details and UPI id: `src/config.ts`. Flavors and colours: `src/data/flavors.ts`. Prices charged: the `products` table (config price is only a fallback).

## 1. Supabase

1. Create a project. Open **SQL Editor**, paste `supabase/schema.sql`, run it (safe to re-run).
2. **Authentication → Users → Add user**: an email (e.g. `staff@yourdomain.com`) and your master password, tick **Auto Confirm**.
3. Mark that user as staff (SQL Editor):
   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || '{"role":"staff"}'
   where email = 'staff@yourdomain.com';
   ```
4. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up". (Important: otherwise anyone can create an account.)
5. **Project Settings → API**: copy the Project URL and the `anon` key. Never use or paste the `service_role` key anywhere.

## 2. Cloudflare Pages

Connect the repo, then:

- Build command: `npm run build`   Output directory: `dist`
- Variables (Settings → Variables and Secrets, add for **Production and Preview**):
  - `SUPABASE_URL`  = Project URL
  - `SUPABASE_ANON_KEY` = anon key
  - `STAFF_EMAIL` = the staff email from step 2.2
- They are read at build time, so **redeploy after changing them**.
- Do not add a `404.html`; Pages then serves `index.html` for `/pos`, `/collect`, `/login`.

`public/_headers` adds a strict Content-Security-Policy and other headers. If you add another external script, font host or API, update its `connect-src` / `script-src`.

## 3. Security notes

- The anon key is public by design. Real protection is Row Level Security in `schema.sql`: visitors can only read products; only the staff account can read orders or call the order functions. Hiding the `/pos` route is just UX.
- Order totals and stock are computed in the database, never trusted from the browser. Retried submissions are safe (idempotent `client_id`).
- Use a long master password (Supabase limits sign-in attempts; the app adds a short lockout too).
- Customer phone numbers are personal data. Export the CSV, then run the cleanup below after the event.
- Sign out on shared phones (Summary → Sign out).

## 4. Before the event

- Open the app once a day beforehand: free Supabase projects pause after a week of inactivity.
- Set the real UPI id in `src/config.ts`; set stock in Summary (default 40 each).
- Test with two phones: place an order on one, see it on Collect on the other.
- Check each UPI payment in your UPI app, not from a customer's screenshot.
- Free Supabase has no point-in-time backups: Export CSV at the end of each day.
- Staff need internet. A ticket in progress is kept on the device and can be resent safely.

## 5. After the event

```sql
delete from public.orders;
-- or: drop customer details only
update public.orders set customer_name = '', phone = '';
```

## Notes

- Large size and toppings are shown as unavailable. Turning them on needs a database change as well, because the database prices only the jar.
- Local dev: `npm install`, then `SUPABASE_URL=… SUPABASE_ANON_KEY=… STAFF_EMAIL=… npm run build`.
