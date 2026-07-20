-- Admin Panel extensions ONLY
-- Does NOT recreate website tables (events, bookings, tickets, categories, etc.)
-- Shared database with the Public Website — single source of truth

-- ---------------------------------------------------------------------------
-- Admin write policies for existing website tables
-- ---------------------------------------------------------------------------

-- Categories: staff CRUD
DROP POLICY IF EXISTS "Staff manage categories" ON public.categories;
CREATE POLICY "Staff manage categories"
  ON public.categories FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Sponsors: staff CRUD (public already reads active)
DROP POLICY IF EXISTS "Staff manage sponsors" ON public.sponsors;
CREATE POLICY "Staff manage sponsors"
  ON public.sponsors FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- FAQs: staff CRUD
DROP POLICY IF EXISTS "Staff manage faqs" ON public.faqs;
CREATE POLICY "Staff manage faqs"
  ON public.faqs FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Notifications: staff can insert (campaigns / announcements)
DROP POLICY IF EXISTS "Staff insert notifications" ON public.notifications;
CREATE POLICY "Staff insert notifications"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff read all notifications" ON public.notifications;
CREATE POLICY "Staff read all notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (public.is_staff() OR user_id = auth.uid());

-- Contact messages: staff update/delete for triage
DROP POLICY IF EXISTS "Staff manage contact messages" ON public.contact_messages;
CREATE POLICY "Staff manage contact messages"
  ON public.contact_messages FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Certificates: staff manage
DROP POLICY IF EXISTS "Staff manage certificates" ON public.certificates;
CREATE POLICY "Staff manage certificates"
  ON public.certificates FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Registrations: staff update (cancel / status)
DROP POLICY IF EXISTS "Staff update registrations" ON public.registrations;
CREATE POLICY "Staff update registrations"
  ON public.registrations FOR UPDATE TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Enable realtime for shared booking/event data (website + admin stay in sync)
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.events;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tickets;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.ticket_types;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- ---------------------------------------------------------------------------
-- Admin-only tables (no website equivalents)
-- ---------------------------------------------------------------------------

-- Platform / CMS / SMTP / payment gateway settings (key-value JSON)
CREATE TABLE IF NOT EXISTS public.site_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff read site settings" ON public.site_settings;
CREATE POLICY "Staff read site settings"
  ON public.site_settings FOR SELECT TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS "Admins write site settings" ON public.site_settings;
CREATE POLICY "Admins write site settings"
  ON public.site_settings FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Audit / activity logs for admin actions
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_actor ON public.activity_logs(actor_id);

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff read activity logs" ON public.activity_logs;
CREATE POLICY "Staff read activity logs"
  ON public.activity_logs FOR SELECT TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS "Staff write activity logs" ON public.activity_logs;
CREATE POLICY "Staff write activity logs"
  ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_staff());

-- Coupons (promotions managed by admin; applied at booking time later)
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  discount_percent NUMERIC(5,2) NOT NULL CHECK (discount_percent > 0 AND discount_percent <= 100),
  usage_limit INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff manage coupons" ON public.coupons;
CREATE POLICY "Staff manage coupons"
  ON public.coupons FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Event reviews (moderation in admin; display on website when approved)
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'hidden', 'deleted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_event ON public.reviews(event_id);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON public.reviews(status);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read approved reviews" ON public.reviews;
CREATE POLICY "Public read approved reviews"
  ON public.reviews FOR SELECT TO anon, authenticated
  USING (status = 'approved' OR public.is_staff() OR user_id = auth.uid());

DROP POLICY IF EXISTS "Users insert own reviews" ON public.reviews;
CREATE POLICY "Users insert own reviews"
  ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Staff manage reviews" ON public.reviews;
CREATE POLICY "Staff manage reviews"
  ON public.reviews FOR UPDATE TO authenticated
  USING (public.is_staff() OR user_id = auth.uid())
  WITH CHECK (public.is_staff() OR user_id = auth.uid());

DROP POLICY IF EXISTS "Staff delete reviews" ON public.reviews;
CREATE POLICY "Staff delete reviews"
  ON public.reviews FOR DELETE TO authenticated
  USING (public.is_staff());

-- Seed default site settings (safe if already present)
INSERT INTO public.site_settings (key, value) VALUES
  ('general', '{"website_name":"Smart Event","logo_url":"","favicon_url":"","contact_email":"hello@smartevent.com","phone":"","address":""}'::jsonb),
  ('booking', '{"booking_deadline_hours":24,"ticket_limit":10,"confirmation_enabled":true}'::jsonb),
  ('payment', '{"gateway":"venue","currency":"USD","test_mode":true}'::jsonb),
  ('email', '{"smtp_host":"","smtp_port":587,"smtp_user":"","from_email":"noreply@smartevent.com"}'::jsonb),
  ('security', '{"max_login_attempts":5,"session_timeout_minutes":60}'::jsonb),
  ('cms_hero', '{"headline":"Discover Unforgettable Events","subheadline":"Book tickets to the best experiences","cta_text":"Browse Events","cta_link":"/events"}'::jsonb),
  ('cms_about', '{"title":"About Us","body":"We connect audiences with world-class events."}'::jsonb),
  ('cms_footer', '{"copyright":"© Smart Event. All rights reserved."}'::jsonb),
  ('cms_social', '{"twitter":"","facebook":"","instagram":"","linkedin":""}'::jsonb),
  ('cms_banner', '{"image_url":"","alt":"Welcome banner"}'::jsonb)
ON CONFLICT (key) DO NOTHING;
