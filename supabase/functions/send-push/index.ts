import { createClient } from 'npm:@supabase/supabase-js@2.118.0'

type NotificationRecord = {
  id?: string
  user_id?: string
  kind?: string
  title?: string
  body?: string
  href?: string | null
}

type DatabaseWebhook = {
  type?: string
  table?: string
  schema?: string
  record?: NotificationRecord | null
}

type FirebaseServiceAccount = {
  project_id: string
  client_email: string
  private_key: string
}

let cachedAccessToken: string | null = null
let cachedAccessTokenExpiresAt = 0

function base64Url(value: string | Uint8Array): string {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function constantTimeEquals(left: string, right: string): boolean {
  if (left.length !== right.length) return false
  let mismatch = 0
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return mismatch === 0
}

async function getFirebaseAccessToken(account: FirebaseServiceAccount): Promise<string> {
  if (cachedAccessToken && Date.now() < cachedAccessTokenExpiresAt) return cachedAccessToken

  const now = Math.floor(Date.now() / 1000)
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = base64Url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }))
  const unsignedAssertion = header + '.' + claims
  const pem = account.private_key.replace(/\\n/g, '\n')
  const keyBytes = Uint8Array.from(
    atob(pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '')),
    (character) => character.charCodeAt(0),
  )
  const signingKey = await crypto.subtle.importKey(
    'pkcs8',
    keyBytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signingKey, new TextEncoder().encode(unsignedAssertion)),
  )
  const assertion = unsignedAssertion + '.' + base64Url(signature)
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })
  if (!response.ok) throw new Error('Google OAuth token exchange failed.')
  const tokenResult = await response.json() as { access_token: string; expires_in?: number }
  cachedAccessToken = tokenResult.access_token
  cachedAccessTokenExpiresAt = Date.now() + Math.max(60, (tokenResult.expires_in ?? 3600) - 60) * 1000
  return cachedAccessToken
}

function preferenceForKind(kind: string): 'room_messages' | 'private_messages' | 'friend_requests' | 'mentions' | null {
  if (kind === 'room_message') return 'room_messages'
  if (kind === 'mention') return 'mentions'
  if (kind === 'private_message') return 'private_messages'
  if (kind === 'friend_request') return 'friend_requests'
  return null
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  const expectedSecret = Deno.env.get('PUSH_WEBHOOK_SECRET') ?? ''
  const suppliedSecret = request.headers.get('x-bubble-push-secret') ?? ''
  if (expectedSecret.length < 32 || !constantTimeEquals(suppliedSecret, expectedSecret)) {
    return new Response('Unauthorized', { status: 401 })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
  const serviceRoleKey = secretKeys.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const accountJson = Deno.env.get('FCM_SERVICE_ACCOUNT_JSON')
  if (!supabaseUrl || !serviceRoleKey || !accountJson) {
    return Response.json({ error: 'Push sender secrets are not configured.' }, { status: 503 })
  }

  let webhook: DatabaseWebhook
  let account: FirebaseServiceAccount
  try {
    webhook = await request.json()
    account = JSON.parse(accountJson) as FirebaseServiceAccount
  } catch {
    return new Response('Invalid JSON payload or Firebase service account secret.', { status: 400 })
  }

  const record = webhook.record
  if (webhook.type !== 'INSERT' || webhook.schema !== 'public' || webhook.table !== 'notifications'
    || !record?.user_id || !record.title || !record.body || !record.kind
    || !account.project_id || !account.client_email || !account.private_key) {
    return new Response('Unsupported notification event.', { status: 400 })
  }

  const preferenceKey = preferenceForKind(record.kind)
  if (!preferenceKey) return Response.json({ sent: 0, skipped: true, reason: 'unsupported notification kind' })

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const [{ data: preferences, error: preferenceError }, { data: devices, error: deviceError }] = await Promise.all([
    supabase.from('notification_preferences').select(preferenceKey).eq('user_id', record.user_id).maybeSingle(),
    supabase.from('push_devices').select('token').eq('user_id', record.user_id).eq('platform', 'android').limit(20),
  ])
  if (preferenceError || deviceError) {
    console.error('Could not load push delivery preferences or devices.')
    return new Response('Push recipient lookup failed.', { status: 500 })
  }
  if (preferences && preferences[preferenceKey] === false) {
    return Response.json({ sent: 0, skipped: true, reason: 'user preference disabled' })
  }

  const tokens = (devices ?? []).map((device) => device.token).filter((token): token is string => typeof token === 'string' && token.length > 0)
  if (tokens.length === 0) return Response.json({ sent: 0, skipped: true, reason: 'no registered devices' })

  try {
    const accessToken = await getFirebaseAccessToken(account)
    const href = typeof record.href === 'string' && record.href.startsWith('/') && !record.href.startsWith('//')
      ? record.href
      : '/'
    const results = await Promise.all(tokens.map(async (token) => {
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: record.title!.slice(0, 100),
                body: record.body!.slice(0, 180),
              },
              data: {
                href,
                notificationId: record.id ?? '',
                kind: record.kind!,
              },
              android: {
                priority: 'HIGH',
                notification: {
                  channel_id: 'bubble-chat-default',
                  sound: 'default',
                },
              },
            },
          }),
        },
      )
      if (response.ok) return { sent: true, stale: false }

      // A generic 404 can mean the Firebase project or endpoint is misconfigured.
      // Only remove a token when FCM explicitly identifies it as unregistered.
      let stale = false
      try {
        const errorBody = await response.json() as {
          error?: { details?: Array<{ '@type'?: string; errorCode?: string }> }
        }
        stale = Array.isArray(errorBody.error?.details) && errorBody.error.details.some(
          (detail) => detail['@type'] === 'type.googleapis.com/google.firebase.fcm.v1.FcmError'
            && detail.errorCode === 'UNREGISTERED',
        )
      } catch {
        // Non-JSON and transient errors must not delete a device registration.
      }
      if (stale) {
        const { error } = await supabase.from('push_devices').delete()
          .eq('user_id', record.user_id!)
          .eq('token', token)
        if (error) {
          console.warn('Could not remove an unregistered FCM token.')
          stale = false
        }
      }
      console.warn('FCM delivery failed for one device:', response.status)
      return { sent: false, stale }
    }))

    return Response.json({
      sent: results.filter((result) => result.sent).length,
      failed: results.filter((result) => !result.sent).length,
      removedStaleTokens: results.filter((result) => result.stale).length,
    })
  } catch (error) {
    console.error('FCM dispatch failed:', error instanceof Error ? error.message : 'unknown error')
    return new Response('FCM dispatch failed.', { status: 502 })
  }
})
