-- Fix: anon contact form submissions were blocked (missing GRANT / policy drift)

GRANT INSERT ON public.contact_messages TO anon, authenticated;
GRANT SELECT ON public.contact_messages TO authenticated;

DROP POLICY IF EXISTS "Anyone can submit contact" ON public.contact_messages;
CREATE POLICY "Anyone can submit contact"
  ON public.contact_messages FOR INSERT TO anon, authenticated
  WITH CHECK (true);

-- Ensure public read grants for marketing pages
GRANT SELECT ON public.events TO anon, authenticated;
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT SELECT ON public.sponsors TO anon, authenticated;
GRANT SELECT ON public.faqs TO anon, authenticated;
GRANT SELECT ON public.ticket_types TO anon, authenticated;
GRANT SELECT ON public.platform_stats TO anon, authenticated;
GRANT SELECT ON public.event_stats TO anon, authenticated;
