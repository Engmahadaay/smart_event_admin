-- Allow first admin bootstrap from SQL Editor (auth.uid() is null there).
-- Authenticated users still cannot self-promote.

CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- SQL Editor / service role: auth.uid() is NULL → allow ops changes
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change roles';
  END IF;

  RETURN NEW;
END;
$$;

-- Promote the requested user now
UPDATE public.profiles
SET role = 'admin'
WHERE email = 'mohamedabdirahman348@gmail.com'
RETURNING id, email, full_name, role;
