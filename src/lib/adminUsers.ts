import { supabase } from '@/lib/supabase'
import type { AppRole, Profile } from '@/types/database'

export interface CreateUserInput {
  email: string
  password?: string
  full_name: string
  phone?: string
  organization?: string
  bio?: string
  role: AppRole
}

function friendlyAuthError(message: string) {
  if (/rate limit|over_email_send_rate_limit/i.test(message)) {
    return 'Email rate limit exceeded. Wait a few minutes, or have the person register on the website first, then add them here to promote their role.'
  }
  return message
}

/**
 * Creates or promotes a user without sending a confirmation email.
 * Uses the admin-create-user Edge Function (service role).
 * Falls back to promoting an existing profile by email if the function is unavailable.
 */
export async function adminCreateOrPromoteUser(input: CreateUserInput): Promise<Profile> {
  const email = input.email.trim().toLowerCase()
  const password = input.password?.trim() || `${crypto.randomUUID().slice(0, 10)}Aa1!`

  // Prefer Edge Function (no confirmation email)
  const { data, error } = await supabase.functions.invoke('admin-create-user', {
    body: {
      email,
      password,
      full_name: input.full_name,
      phone: input.phone || null,
      organization: input.organization || null,
      bio: input.bio || null,
      role: input.role,
    },
  })

  if (!error && data?.profile) {
    return data.profile as Profile
  }

  const fnMessage = (data as { error?: string } | null)?.error || error?.message || ''

  // Fallback: promote existing website user (no signup email)
  const { data: existing, error: findError } = await supabase
    .from('profiles')
    .select('*')
    .ilike('email', email)
    .maybeSingle()

  if (findError) throw new Error(friendlyAuthError(findError.message))

  if (existing) {
    const { data: updated, error: updateError } = await supabase
      .from('profiles')
      .update({
        full_name: input.full_name,
        phone: input.phone || null,
        organization: input.organization || null,
        bio: input.bio || null,
        role: input.role,
      })
      .eq('id', existing.id)
      .select('*')
      .single()

    if (updateError) throw new Error(friendlyAuthError(updateError.message))
    return updated as Profile
  }

  if (/Failed to send a request to the Edge Function|not found|FunctionsRelayError|404|FunctionsFetchError/i.test(fnMessage)) {
    throw new Error(
      'Could not create a brand-new account from admin yet. Have them register on the public website first, then add the same email here to promote them — or deploy the admin-create-user Edge Function.',
    )
  }

  throw new Error(friendlyAuthError(fnMessage || 'Could not create user'))
}
