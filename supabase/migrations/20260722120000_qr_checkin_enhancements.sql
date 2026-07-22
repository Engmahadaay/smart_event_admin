-- QR check-in enhancements: checked_in_at, event-scoped scan, invalidate_ticket

ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

-- Helper: admin or organizer of the event
CREATE OR REPLACE FUNCTION public.can_manage_event(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = p_event_id
        AND e.organizer_id = auth.uid()
    );
$$;

GRANT EXECUTE ON FUNCTION public.can_manage_event(UUID) TO authenticated;

-- Drop old 2-arg overload so PostgREST resolves the new signature cleanly
DROP FUNCTION IF EXISTS public.check_in_by_qr(TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.check_in_by_qr(
  p_qr_token TEXT,
  p_method TEXT DEFAULT 'qr',
  p_event_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_reg public.registrations%ROWTYPE;
  v_att public.attendance%ROWTYPE;
  v_event public.events%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_token TEXT := trim(p_qr_token);
  v_now TIMESTAMPTZ := now();
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Only staff can check in tickets';
  END IF;

  IF v_token IS NULL OR v_token = '' THEN
    RAISE EXCEPTION 'Invalid QR code';
  END IF;

  -- Prefer modern tickets table
  SELECT * INTO v_ticket
  FROM public.tickets
  WHERE qr_token = v_token
  LIMIT 1;

  IF FOUND THEN
    IF v_ticket.status = 'cancelled' THEN
      RAISE EXCEPTION 'Ticket has been cancelled';
    END IF;

    SELECT * INTO v_event FROM public.events WHERE id = v_ticket.event_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Event not found for this ticket';
    END IF;

    IF NOT public.is_admin() AND NOT public.can_manage_event(v_ticket.event_id) THEN
      RAISE EXCEPTION 'You can only check in tickets for your own events';
    END IF;

    IF p_event_id IS NOT NULL AND v_ticket.event_id IS DISTINCT FROM p_event_id THEN
      RAISE EXCEPTION 'Ticket does not belong to this event';
    END IF;

    IF v_event.ends_at IS NOT NULL AND v_event.ends_at < v_now THEN
      RAISE EXCEPTION 'Ticket expired — event has ended';
    END IF;

    IF v_event.status = 'cancelled' THEN
      RAISE EXCEPTION 'Event has been cancelled';
    END IF;

    SELECT * INTO v_booking FROM public.bookings WHERE id = v_ticket.booking_id;

    IF v_ticket.status = 'used'
       OR v_ticket.checked_in_at IS NOT NULL
       OR EXISTS (SELECT 1 FROM public.attendance WHERE ticket_id = v_ticket.id) THEN
      SELECT * INTO v_att FROM public.attendance WHERE ticket_id = v_ticket.id ORDER BY checked_in_at DESC LIMIT 1;
      RETURN jsonb_build_object(
        'ok', false,
        'already_checked_in', true,
        'ticket_id', v_ticket.id,
        'booking_id', v_ticket.booking_id,
        'booking_number', COALESCE(v_booking.booking_number, ''),
        'ticket_number', v_ticket.ticket_number,
        'attendee_name', v_ticket.attendee_name,
        'seat_number', v_ticket.seat_number,
        'event_title', v_event.title,
        'event_id', v_event.id,
        'ticket_type', v_ticket.ticket_type_name,
        'status', 'used',
        'checked_in_at', COALESCE(v_ticket.checked_in_at, v_att.checked_in_at),
        'message', 'Already Checked In'
      );
    END IF;

    UPDATE public.tickets
    SET status = 'used', checked_in_at = v_now
    WHERE id = v_ticket.id
    RETURNING * INTO v_ticket;

    INSERT INTO public.attendance (event_id, user_id, method, ticket_id)
    VALUES (v_ticket.event_id, v_ticket.user_id, COALESCE(NULLIF(p_method, ''), 'qr'), v_ticket.id)
    RETURNING * INTO v_att;

    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_ticket.user_id,
      'Checked in',
      'Your ticket for ' || v_event.title || ' was accepted at the gate.',
      'success',
      '/dashboard/tickets'
    );

    RETURN jsonb_build_object(
      'ok', true,
      'already_checked_in', false,
      'ticket_id', v_ticket.id,
      'booking_id', v_ticket.booking_id,
      'booking_number', COALESCE(v_booking.booking_number, ''),
      'ticket_number', v_ticket.ticket_number,
      'attendee_name', v_ticket.attendee_name,
      'seat_number', v_ticket.seat_number,
      'event_title', v_event.title,
      'event_id', v_event.id,
      'ticket_type', v_ticket.ticket_type_name,
      'status', 'used',
      'checked_in_at', v_ticket.checked_in_at,
      'message', 'Checked In'
    );
  END IF;

  -- Legacy registrations fallback
  SELECT * INTO v_reg
  FROM public.registrations
  WHERE qr_token = v_token
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid QR code — ticket not found';
  END IF;

  IF v_reg.status = 'cancelled' THEN
    RAISE EXCEPTION 'Ticket has been cancelled';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = v_reg.event_id;

  IF NOT public.is_admin() AND NOT public.can_manage_event(v_reg.event_id) THEN
    RAISE EXCEPTION 'You can only check in tickets for your own events';
  END IF;

  IF p_event_id IS NOT NULL AND v_reg.event_id IS DISTINCT FROM p_event_id THEN
    RAISE EXCEPTION 'Ticket does not belong to this event';
  END IF;

  IF v_event.ends_at IS NOT NULL AND v_event.ends_at < v_now THEN
    RAISE EXCEPTION 'Ticket expired — event has ended';
  END IF;

  IF v_reg.status = 'checked_in'
     OR EXISTS (SELECT 1 FROM public.attendance WHERE registration_id = v_reg.id) THEN
    SELECT * INTO v_att FROM public.attendance WHERE registration_id = v_reg.id ORDER BY checked_in_at DESC LIMIT 1;
    RETURN jsonb_build_object(
      'ok', false,
      'already_checked_in', true,
      'ticket_id', NULL,
      'booking_id', NULL,
      'booking_number', '',
      'ticket_number', v_reg.registration_number,
      'attendee_name', v_reg.attendee_name,
      'seat_number', v_reg.seat_number,
      'event_title', v_event.title,
      'event_id', v_event.id,
      'ticket_type', NULL,
      'status', 'used',
      'checked_in_at', v_att.checked_in_at,
      'message', 'Already Checked In'
    );
  END IF;

  INSERT INTO public.attendance (registration_id, event_id, user_id, method)
  VALUES (v_reg.id, v_reg.event_id, v_reg.user_id, COALESCE(NULLIF(p_method, ''), 'qr'))
  RETURNING * INTO v_att;

  UPDATE public.registrations SET status = 'checked_in' WHERE id = v_reg.id;

  RETURN jsonb_build_object(
    'ok', true,
    'already_checked_in', false,
    'ticket_id', NULL,
    'booking_id', NULL,
    'booking_number', '',
    'ticket_number', v_reg.registration_number,
    'attendee_name', v_reg.attendee_name,
    'seat_number', v_reg.seat_number,
    'event_title', v_event.title,
    'event_id', v_event.id,
    'ticket_type', NULL,
    'status', 'used',
    'checked_in_at', v_att.checked_in_at,
    'message', 'Checked In'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_in_by_qr(TEXT, TEXT, UUID) TO authenticated;

-- Manual invalidate / cancel ticket (staff for that event)
CREATE OR REPLACE FUNCTION public.invalidate_ticket(p_ticket_id UUID)
RETURNS public.tickets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Only staff can invalidate tickets';
  END IF;

  SELECT * INTO v_ticket FROM public.tickets WHERE id = p_ticket_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;

  IF NOT public.is_admin() AND NOT public.can_manage_event(v_ticket.event_id) THEN
    RAISE EXCEPTION 'You can only invalidate tickets for your own events';
  END IF;

  IF v_ticket.status = 'cancelled' THEN
    RETURN v_ticket;
  END IF;

  UPDATE public.tickets
  SET status = 'cancelled'
  WHERE id = p_ticket_id
  RETURNING * INTO v_ticket;

  RETURN v_ticket;
END;
$$;

GRANT EXECUTE ON FUNCTION public.invalidate_ticket(UUID) TO authenticated;

-- Realtime: ensure tickets + attendance are published
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tickets;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
