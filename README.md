# Smart Event Admin

Admin panel for the **Event Ticket Booking** platform. Uses the **same Supabase database** as the public website — no duplicate domain tables.

## Shared source of truth

Both apps read/write these existing website tables:

| Table | Admin usage |
|---|---|
| `events` | Event CRUD, publish, ticket types |
| `categories` | Category management |
| `profiles` | Users + organizers (`role`) |
| `bookings` | Bookings + payment status |
| `tickets` | Ticket inventory / cancel / download |
| `ticket_types` | Per-event pricing & stock |
| `sponsors` / `faqs` / `contact_messages` | CMS |
| `notifications` | Campaigns & reminders |
| `platform_stats` / `event_stats` | Dashboard metrics |
| Storage `event-assets` | Media library |

### Admin-only additions (do not replace website tables)

Migration: `supabase/migrations/20260720151735_admin_panel_extensions.sql`

- `site_settings` — CMS hero/footer + SMTP/payment/security config
- `activity_logs` — admin audit trail
- `coupons` — promo codes
- `reviews` — ratings moderation
- Extra **RLS policies** so staff can manage shared tables
- Realtime publication for `events`, `bookings`, `tickets`, etc.

## Setup

```bash
npm install
npx supabase login
npx supabase link --project-ref jsbtpvwtpjrkvccbaxxj
npx supabase db push
npm run dev
```

`.env`:

```env
VITE_SUPABASE_URL=https://jsbtpvwtpjrkvccbaxxj.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_OsziZbN2HH23rEEkQuYhNA_htykFxrI
```

### First admin

Create a user in Supabase Auth, then:

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE email = 'your-admin@email.com';
```

Roles match the website: `attendee` | `organizer` | `admin`.

## Architecture rule

Never recreate `events`, `bookings`, `tickets`, etc. in this project. Extend only when an admin feature has no existing place to store data.
