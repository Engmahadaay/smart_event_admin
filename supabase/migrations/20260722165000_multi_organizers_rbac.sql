-- Multi-organizer assignment for events + RBAC helpers

CREATE TABLE IF NOT EXISTS public.event_organizers (
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  organizer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, organizer_id)
);

CREATE INDEX IF NOT EXISTS idx_event_organizers_organizer
  ON public.event_organizers(organizer_id);

-- Backfill from legacy single organizer_id
INSERT INTO public.event_organizers (event_id, organizer_id)
SELECT id, organizer_id
FROM public.events
WHERE organizer_id IS NOT NULL
ON CONFLICT DO NOTHING;

ALTER TABLE public.event_organizers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff read event organizers" ON public.event_organizers;
CREATE POLICY "Staff read event organizers"
  ON public.event_organizers FOR SELECT TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS "Admins manage event organizers" ON public.event_organizers;
CREATE POLICY "Admins manage event organizers"
  ON public.event_organizers FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Allow organizers to see assignments for events they belong to (needed for joins)
DROP POLICY IF EXISTS "Organizers read own event assignments" ON public.event_organizers;
CREATE POLICY "Organizers read own event assignments"
  ON public.event_organizers FOR SELECT TO authenticated
  USING (organizer_id = auth.uid() OR public.is_admin());

-- Updated: admin OR assigned via event_organizers OR legacy organizer_id
CREATE OR REPLACE FUNCTION public.can_manage_event(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.event_organizers eo
      WHERE eo.event_id = p_event_id
        AND eo.organizer_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = p_event_id
        AND e.organizer_id = auth.uid()
    );
$$;

GRANT EXECUTE ON FUNCTION public.can_manage_event(UUID) TO authenticated;

-- Event IDs the current user can manage (for clients / filters)
CREATE OR REPLACE FUNCTION public.my_managed_event_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT e.id
  FROM public.events e
  WHERE public.is_admin()
     OR e.organizer_id = auth.uid()
     OR EXISTS (
       SELECT 1 FROM public.event_organizers eo
       WHERE eo.event_id = e.id AND eo.organizer_id = auth.uid()
     );
$$;

GRANT EXECUTE ON FUNCTION public.my_managed_event_ids() TO authenticated;

-- Replace open staff-all-events policy with admin-all + organizer-assigned
DROP POLICY IF EXISTS "Staff manage events" ON public.events;

DROP POLICY IF EXISTS "Admins manage all events" ON public.events;
CREATE POLICY "Admins manage all events"
  ON public.events FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Organizers manage assigned events" ON public.events;
CREATE POLICY "Organizers manage assigned events"
  ON public.events FOR ALL TO authenticated
  USING (
    public.is_staff()
    AND (
      public.is_admin()
      OR organizer_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.event_organizers eo
        WHERE eo.event_id = events.id AND eo.organizer_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR organizer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.event_organizers eo
      WHERE eo.event_id = events.id AND eo.organizer_id = auth.uid()
    )
  );

-- Organizers can read tickets for their events only; admins all
DROP POLICY IF EXISTS "Users see own tickets" ON public.tickets;
DROP POLICY IF EXISTS "Staff manage tickets" ON public.tickets;
DROP POLICY IF EXISTS "Staff update managed tickets" ON public.tickets;

CREATE POLICY "Users see own tickets"
  ON public.tickets FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR public.can_manage_event(event_id)
  );

CREATE POLICY "Staff update managed tickets"
  ON public.tickets FOR UPDATE TO authenticated
  USING (public.is_admin() OR public.can_manage_event(event_id))
  WITH CHECK (public.is_admin() OR public.can_manage_event(event_id));

-- Keep event_organizers in sync when primary organizer_id is set
CREATE OR REPLACE FUNCTION public.sync_primary_event_organizer()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.organizer_id IS NOT NULL THEN
    INSERT INTO public.event_organizers (event_id, organizer_id)
    VALUES (NEW.id, NEW.organizer_id)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_primary_event_organizer ON public.events;
CREATE TRIGGER trg_sync_primary_event_organizer
  AFTER INSERT OR UPDATE OF organizer_id ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_primary_event_organizer();
