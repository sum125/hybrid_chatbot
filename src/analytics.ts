import { supabase } from './supabaseClient'

/** Fire-and-forget event log — screen visits, chat completion/abandonment,
 *  etc. Never throws and never blocks the UI; failures just get logged.
 *  Drop-off analysis happens by querying `app_events` directly in the
 *  Supabase SQL editor, not through the app itself. */
export async function trackEvent(eventName: string, screen: string, meta?: Record<string, unknown>) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { error } = await supabase.from('app_events').insert({
      user_id: user?.id ?? null,
      event_name: eventName,
      screen,
      meta: meta ?? null,
    })
    if (error) console.error('Failed to track event', eventName, error)
  } catch (err) {
    console.error('Failed to track event', eventName, err)
  }
}
