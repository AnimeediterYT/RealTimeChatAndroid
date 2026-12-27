import { Capacitor } from '@capacitor/core'
import type { SupabaseClient } from '@supabase/supabase-js'

const CHANNEL_ID = 'bubble-chat-default'
const tokenStorageKey = (userId: string) => `bubble_push_token:${userId}`
let currentRegistration: { userId: string; token: string } | null = null

type ListenerHandle = { remove: () => Promise<void> }

export async function registerPushNotifications(
  supabase: SupabaseClient,
  userId: string,
): Promise<() => Promise<void>> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return async () => undefined
  }

  const { PushNotifications } = await import('@capacitor/push-notifications')
  const listeners: ListenerHandle[] = []

  listeners.push(await PushNotifications.addListener('registration', async ({ value }) => {
    if (!value) return
    currentRegistration = { userId, token: value }
    try {
      localStorage.setItem(tokenStorageKey(userId), value)
    } catch {
      // The in-memory registration still permits a precise sign-out cleanup.
    }
    try {
      const { error } = await supabase.from('push_devices').upsert({
        user_id: userId,
        token: value,
        platform: 'android',
        last_seen_at: new Date().toISOString(),
      }, { onConflict: 'user_id,token' })
      if (error) console.error('Could not save Bubble Chat push token:', error.message)
    } catch (error) {
      console.error('Could not save Bubble Chat push token:', error)
    }
  }))

  listeners.push(await PushNotifications.addListener('registrationError', ({ error }) => {
    console.error('Bubble Chat FCM registration error:', error)
  }))

  listeners.push(await PushNotifications.addListener('pushNotificationReceived', (notification) => {
    console.info('Bubble Chat push received:', notification.id)
  }))

  listeners.push(await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const href = notification.data?.href
    if (typeof href === 'string' && href.startsWith('/') && !href.startsWith('//')) {
      const target = new URL(href, window.location.origin)
      if (target.origin === window.location.origin) window.location.assign(target.href)
    }
  }))

  try {
    await PushNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Bubble Chat',
      description: 'Chat messages and account activity',
      importance: 4,
      visibility: 1,
      vibration: true,
    })
    let permission = await PushNotifications.checkPermissions()
    if (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale') {
      permission = await PushNotifications.requestPermissions()
    }
    if (permission.receive === 'granted') {
      await PushNotifications.register()
    } else {
      console.info('Bubble Chat push notifications are disabled by the user.')
    }
  } catch (error) {
    await Promise.all(listeners.map((listener) => listener.remove()))
    throw error
  }

  return async () => {
    await Promise.all(listeners.map((listener) => listener.remove()))
  }
}

export async function unregisterPushNotifications(
  supabase: SupabaseClient,
  userId: string,
): Promise<void> {
  // A web logout must never remove Android tokens registered on other devices.
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return

  let token: string | null = null
  try {
    token = localStorage.getItem(tokenStorageKey(userId))
  } catch {
    // Fall back to the current in-memory registration below.
  }
  if (!token && currentRegistration?.userId === userId) token = currentRegistration.token

  if (token) {
    try {
      const { error } = await supabase.from('push_devices')
        .delete()
        .eq('user_id', userId)
        .eq('token', token)
      if (error) console.error('Could not remove this Bubble Chat push token:', error.message)
    } catch (error) {
      console.error('Could not remove this Bubble Chat push token:', error)
    }
    try {
      localStorage.removeItem(tokenStorageKey(userId))
    } catch {
      // Local cleanup is best-effort; the database delete is scoped to this token.
    }
  } else {
    console.warn('Bubble Chat could not identify the current device token; other device registrations were left untouched.')
  }

  if (currentRegistration?.userId === userId) currentRegistration = null
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications')
    await PushNotifications.unregister()
  } catch (error) {
    console.warn('Could not unregister Bubble Chat push token:', error)
  }
}
