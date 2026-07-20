-- Admin can create organizers/users from the dashboard without sending signup emails.
-- Uses auth.users insert (email already confirmed) — no Auth email rate limits.

CREATE OR REPLACE FUNCTION public.admin_create_user(
  p_email text,
  p_password text,
  p_full_name text,
  p_role text DEFAULT 'attendee',
  p_phone text DEFAULT NULL,
  p_organization text DEFAULT NULL,
  p_bio text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_email text := lower(trim(p_email));
  v_user_id uuid;
  v_profile public.profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only admins can create users';
  END IF;

  IF v_email IS NULL OR v_email = '' OR position('@' in v_email) = 0 THEN
    RAISE EXCEPTION 'Valid email is required';
  END IF;

  IF p_password IS NULL OR char_length(p_password) < 8 THEN
    RAISE EXCEPTION 'Password must be at least 8 characters';
  END IF;

  IF p_role IS NULL OR p_role NOT IN ('attendee', 'organizer', 'admin') THEN
    RAISE EXCEPTION 'Invalid role';
  END IF;

  -- Promote / update existing profile (no new auth user)
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE lower(email) = v_email
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.profiles
    SET
      full_name = COALESCE(NULLIF(trim(p_full_name), ''), full_name),
      phone = p_phone,
      organization = p_organization,
      bio = p_bio,
      role = p_role,
      updated_at = now()
    WHERE id = v_profile.id
    RETURNING * INTO v_profile;

    RETURN v_profile;
  END IF;

  -- Existing auth user without profile (edge case)
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE lower(email) = v_email
  LIMIT 1;

  IF v_user_id IS NOT NULL THEN
    INSERT INTO public.profiles (id, email, full_name, phone, organization, bio, role)
    VALUES (
      v_user_id,
      v_email,
      COALESCE(NULLIF(trim(p_full_name), ''), split_part(v_email, '@', 1)),
      p_phone,
      p_organization,
      p_bio,
      p_role
    )
    ON CONFLICT (id) DO UPDATE
    SET
      full_name = EXCLUDED.full_name,
      phone = EXCLUDED.phone,
      organization = EXCLUDED.organization,
      bio = EXCLUDED.bio,
      role = EXCLUDED.role,
      updated_at = now()
    RETURNING * INTO v_profile;

    RETURN v_profile;
  END IF;

  -- Create confirmed auth user (does not send email)
  v_user_id := gen_random_uuid();

  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    recovery_token,
    email_change_token_new,
    email_change
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_user_id,
    'authenticated',
    'authenticated',
    v_email,
    crypt(p_password, gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', COALESCE(NULLIF(trim(p_full_name), ''), split_part(v_email, '@', 1))),
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

  INSERT INTO auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) VALUES (
    gen_random_uuid(),
    v_user_id,
    jsonb_build_object(
      'sub', v_user_id::text,
      'email', v_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    v_user_id::text,
    now(),
    now(),
    now()
  );

  -- Trigger creates attendee profile; upgrade fields + role
  UPDATE public.profiles
  SET
    full_name = COALESCE(NULLIF(trim(p_full_name), ''), full_name),
    phone = p_phone,
    organization = p_organization,
    bio = p_bio,
    role = p_role,
    updated_at = now()
  WHERE id = v_user_id
  RETURNING * INTO v_profile;

  IF v_profile.id IS NULL THEN
    INSERT INTO public.profiles (id, email, full_name, phone, organization, bio, role)
    VALUES (
      v_user_id,
      v_email,
      COALESCE(NULLIF(trim(p_full_name), ''), split_part(v_email, '@', 1)),
      p_phone,
      p_organization,
      p_bio,
      p_role
    )
    RETURNING * INTO v_profile;
  END IF;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_user(text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_create_user(text, text, text, text, text, text, text) TO authenticated;
