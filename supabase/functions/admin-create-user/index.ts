import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type AppRole = 'attendee' | 'organizer' | 'admin'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders })
    }

    const caller = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const {
      data: { user },
      error: userError,
    } = await caller.auth.getUser()
    if (userError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders })
    }

    const { data: callerProfile } = await caller
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    if (callerProfile?.role !== 'admin') {
      return Response.json({ error: 'Only admins can create users' }, { status: 403, headers: corsHeaders })
    }

    const body = await req.json()
    const email = String(body.email || '').trim().toLowerCase()
    const password = String(body.password || '')
    const fullName = String(body.full_name || body.fullName || email.split('@')[0] || 'User')
    const phone = body.phone ? String(body.phone) : null
    const organization = body.organization ? String(body.organization) : null
    const bio = body.bio ? String(body.bio) : null
    const role: AppRole = ['attendee', 'organizer', 'admin'].includes(body.role)
      ? body.role
      : 'attendee'

    if (!email || password.length < 8) {
      return Response.json(
        { error: 'Valid email and password (min 8 characters) are required' },
        { status: 400, headers: corsHeaders },
      )
    }

    const admin = createClient(supabaseUrl, serviceRoleKey)

    // Prefer promoting an existing auth/profile user (no email sent)
    const { data: existingProfile } = await admin
      .from('profiles')
      .select('*')
      .eq('email', email)
      .maybeSingle()

    if (existingProfile) {
      const { data: profile, error: profileError } = await admin
        .from('profiles')
        .update({
          full_name: fullName,
          phone,
          organization,
          bio,
          role,
        })
        .eq('id', existingProfile.id)
        .select('*')
        .single()

      if (profileError) {
        return Response.json({ error: profileError.message }, { status: 400, headers: corsHeaders })
      }

      return Response.json(
        { success: true, profile, created: false, message: 'Existing user updated' },
        { headers: corsHeaders },
      )
    }

    // Create auth user with email already confirmed — does NOT send a signup email
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    })

    if (createError || !created.user) {
      return Response.json(
        { error: createError?.message || 'Failed to create auth user' },
        { status: 400, headers: corsHeaders },
      )
    }

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .upsert(
        {
          id: created.user.id,
          email,
          full_name: fullName,
          phone,
          organization,
          bio,
          role,
        },
        { onConflict: 'id' },
      )
      .select('*')
      .single()

    if (profileError) {
      return Response.json({ error: profileError.message }, { status: 400, headers: corsHeaders })
    }

    return Response.json(
      { success: true, profile, created: true, message: 'User created' },
      { headers: corsHeaders },
    )
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Unexpected error' },
      { status: 500, headers: corsHeaders },
    )
  }
})
