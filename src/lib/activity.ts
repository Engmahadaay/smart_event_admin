import { supabase } from '@/lib/supabase'

export async function logActivity(
  action: string,
  entityType?: string,
  entityId?: string,
  details?: Record<string, unknown>,
) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { error } = await supabase.from('activity_logs').insert({
      actor_id: user?.id ?? null,
      action,
      entity_type: entityType ?? null,
      entity_id: entityId ?? null,
      details: details ?? {},
    })

    // Table may not exist until admin_panel_extensions migration is applied
    if (error && !/relation|schema cache|does not exist|PGRST/i.test(error.message)) {
      console.warn('activity log failed:', error.message)
    }
  } catch (e) {
    console.warn('activity log skipped', e)
  }
}
