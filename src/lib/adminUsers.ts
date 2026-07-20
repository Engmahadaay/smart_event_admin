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

/**
 * Creates or promotes a user from the admin dashboard.
 * Uses admin_create_user RPC (no confirmation email / no Auth rate limit).
 */
export async function adminCreateOrPromoteUser(input: CreateUserInput): Promise<Profile> {
  const email = input.email.trim().toLowerCase()
  const password = input.password?.trim() || `${crypto.randomUUID().slice(0, 10)}Aa1!`
  const fullName = input.full_name.trim() || email.split('@')[0] || 'User'

  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters')
  }

  const { data, error } = await supabase.rpc('admin_create_user', {
    p_email: email,
    p_password: password,
    p_full_name: fullName,
    p_role: input.role,
    p_phone: input.phone || null,
    p_organization: input.organization || null,
    p_bio: input.bio || null,
  })

  if (error) {
    throw new Error(error.message)
  }

  if (!data) throw new Error('User was not created')
  return data as Profile
}
