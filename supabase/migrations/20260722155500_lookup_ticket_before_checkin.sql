-- Preview ticket by QR without checking in (confirm step happens separately)

CREATE OR REPLACE FUNCTION public.lookup_ticket_by_qr(
  p_qr_token TEXT,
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
  v_already BOOLEAN := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Only staff can scan tickets';
  END IF;

  IF v_token IS NULL OR v_token = '' THEN
    RAISE EXCEPTION 'Invalid QR code';
  END IF;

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
      RAISE EXCEPTION 'You can only scan tickets for your own events';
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

    v_already :=
      v_ticket.status = 'used'
      OR v_ticket.checked_in_at IS NOT NULL
      OR EXISTS (SELECT 1 FROM public.attendance WHERE ticket_id = v_ticket.id);

    IF v_already THEN
      SELECT * INTO v_att
      FROM public.attendance
      WHERE ticket_id = v_ticket.id
      ORDER BY checked_in_at DESC
      LIMIT 1;
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'already_checked_in', v_already,
      'can_confirm', NOT v_already,
      'ticket_id', v_ticket.id,
      'booking_id', v_ticket.booking_id,
      'booking_number', COALESCE(v_booking.booking_number, ''),
      'ticket_number', v_ticket.ticket_number,
      'attendee_name', v_ticket.attendee_name,
      'seat_number', v_ticket.seat_number,
      'event_title', v_event.title,
      'event_id', v_event.id,
      'ticket_type', v_ticket.ticket_type_name,
      'status', v_ticket.status,
      'checked_in_at', COALESCE(v_ticket.checked_in_at, v_att.checked_in_at),
      'qr_token', v_token,
      'message', CASE WHEN v_already THEN 'Already Checked In' ELSE 'Ready to check in' END
    );
  END IF;

  -- Legacy registrations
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
    RAISE EXCEPTION 'You can only scan tickets for your own events';
  END IF;

  IF p_event_id IS NOT NULL AND v_reg.event_id IS DISTINCT FROM p_event_id THEN
    RAISE EXCEPTION 'Ticket does not belong to this event';
  END IF;

  IF v_event.ends_at IS NOT NULL AND v_event.ends_at < v_now THEN
    RAISE EXCEPTION 'Ticket expired — event has ended';
  END IF;

  v_already :=
    v_reg.status = 'checked_in'
    OR EXISTS (SELECT 1 FROM public.attendance WHERE registration_id = v_reg.id);

  IF v_already THEN
    SELECT * INTO v_att
    FROM public.attendance
    WHERE registration_id = v_reg.id
    ORDER BY checked_in_at DESC
    LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'already_checked_in', v_already,
    'can_confirm', NOT v_already,
    'ticket_id', NULL,
    'booking_id', NULL,
    'booking_number', '',
    'ticket_number', v_reg.registration_number,
    'attendee_name', v_reg.attendee_name,
    'seat_number', v_reg.seat_number,
    'event_title', v_event.title,
    'event_id', v_event.id,
    'ticket_type', NULL,
    'status', CASE WHEN v_already THEN 'used' ELSE 'valid' END,
    'checked_in_at', v_att.checked_in_at,
    'qr_token', v_token,
    'message', CASE WHEN v_already THEN 'Already Checked In' ELSE 'Ready to check in' END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.lookup_ticket_by_qr(TEXT, UUID) TO authenticated;
