import type { AuthChangeEvent } from '@supabase/supabase-js'
import { supabase } from './supabaseClient'

/** Creates a new account. If the Supabase project has email confirmation
 *  turned on, `data.session` comes back null — the caller should tell the
 *  user to check their inbox rather than treat this as a completed login.
 *
 *  When the email is already registered, Supabase usually does NOT return
 *  an error (to avoid leaking which emails exist) — instead it responds as
 *  if signup succeeded but `user.identities` comes back an empty array.
 *  `alreadyRegistered` surfaces that so the caller can show a clear message
 *  instead of the misleading "메일 확인해주세요". */
export async function signUp(email: string, password: string, mood: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { mood } },
  })
  const alreadyRegistered = !error && !!data.user && (data.user.identities?.length ?? 0) === 0
  return { user: data.user, session: data.session, error, alreadyRegistered }
}

export async function signIn(email: string, password: string, mood: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (data.user) {
    // 로그인할 때마다 오늘의 기분은 새로 반영 (프로필 자체는 그대로 유지)
    await supabase.auth.updateUser({ data: { mood } })
  }
  return { user: data.user, session: data.session, error, alreadyRegistered: false as const }
}

export async function logout() {
  await supabase.auth.signOut()
}

export async function getSessionUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id ?? null
}

/** Sends a "reset your password" email. `redirectTo` is where Supabase
 *  sends them back to after clicking the link in that email — needs to be
 *  this app's own URL so onAuthChange below can catch the PASSWORD_RECOVERY
 *  event and prompt for a new password. */
export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  })
  return { error }
}

/** Sets a new password for whoever's in the current (recovery) session. */
export async function updatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  return { error }
}

/** Fires `callback` whenever the login state changes (login/logout in this
 *  tab or another, or a password-recovery link was just followed). Returns
 *  an unsubscribe function. */
export function onAuthChange(callback: (userId: string | null, event: AuthChangeEvent) => void) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(session?.user.id ?? null, event)
  })
  return () => data.subscription.unsubscribe()
}
