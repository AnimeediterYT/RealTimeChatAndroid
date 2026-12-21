import { spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

function readEnvOutput(output) {
  return Object.fromEntries(
    output.split(/\r?\n/).flatMap((line) => {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
      return match ? [[match[1], match[2].replace(/^["']|["']$/g, '')]] : []
    }),
  )
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function requireNoError(result, label) {
  if (result.error) throw new Error(`${label}: ${result.error.message}`)
  return result.data
}

const status = spawnSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8' })
if (status.error || status.status !== 0) {
  throw new Error(status.stderr || status.error?.message || 'Could not read the local Supabase status.')
}

const values = readEnvOutput(status.stdout || '')
if (!values.API_URL || !values.ANON_KEY || !values.SERVICE_ROLE_KEY) {
  throw new Error('Local Supabase must provide API_URL, ANON_KEY and SERVICE_ROLE_KEY.')
}

const apiUrl = new URL(values.API_URL)
assert(
  apiUrl.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(apiUrl.hostname),
  'Safety stop: security traffic tests may run only against a loopback Supabase URL.',
)

const admin = createClient(values.API_URL, values.SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const runId = randomUUID().replace(/-/g, '').slice(0, 10)
const users = []
const createdRoomIds = []
let messageInsertAttempts = 0
let acceptedTraffic = 0

async function createTestUser(index) {
  const email = `security_${runId}_${index}@bubble.local`
  const password = `SecurityQA!${randomUUID()}`
  const username = `sec${runId}${index}`
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username, display_name: `Security QA ${index}` },
  })
  if (error || !data.user) throw new Error(`Could not create isolated QA user ${index}: ${error?.message || 'no user returned'}`)

  const entry = { id: data.user.id, email, client: null }
  users.push(entry)
  const client = createClient(values.API_URL, values.ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const signedIn = await client.auth.signInWithPassword({ email, password })
  if (signedIn.error || !signedIn.data.user) throw new Error(`Could not sign in QA user ${index}: ${signedIn.error?.message || 'no user returned'}`)
  entry.client = client
  return entry
}

async function insertMessage(user, roomId, body, extra = {}) {
  messageInsertAttempts += 1
  return user.client.from('chat_messages').insert({
    room_id: roomId,
    body,
    ...extra,
  }).select('id,sender_id,sender_name,body').single()
}

try {
  console.log('[Security QA] Creating 14 disposable local-only identities.')
  for (let index = 0; index < 14; index += 1) await createTestUser(index)

  const [owner, ...rest] = users
  const members = users.slice(0, 12)
  const rateTestUser = users[12]
  const outsider = users[13]
  const roomId = randomBytes(4).toString('hex').slice(0, 6).toUpperCase()
  const secondRoomId = randomBytes(4).toString('hex').slice(0, 6).toUpperCase()

  requireNoError(await owner.client.rpc('create_chat_room', {
    p_room_id: roomId,
    p_display_name: null,
  }), 'Owner room creation')
  createdRoomIds.push(roomId)

  await Promise.all(members.slice(1).map(async (member) => {
    requireNoError(await member.client.rpc('join_chat_room', {
      p_room_id: roomId,
      p_display_name: null,
    }), 'Member room join')
  }))
  requireNoError(await rateTestUser.client.rpc('join_chat_room', {
    p_room_id: roomId,
    p_display_name: null,
  }), 'Rate-limit user room join')

  console.log('[Security QA] Checking room isolation and cross-room IDOR attempts.')
  const outsiderRead = await outsider.client.from('chat_messages').select('id').eq('room_id', roomId)
  assert(!outsiderRead.error, `Outsider room read returned an unexpected API error: ${outsiderRead.error?.message}`)
  assert((outsiderRead.data || []).length === 0, 'A non-member could read another room’s messages.')

  const outsiderWrite = await insertMessage(outsider, roomId, 'unauthorized outsider write')
  assert(Boolean(outsiderWrite.error), 'A non-member successfully wrote to a room.')

  const joinProbes = await Promise.all(Array.from({ length: 20 }, () =>
    outsider.client.rpc('join_chat_room', { p_room_id: 'ZZZ999', p_display_name: null }),
  ))
  assert(joinProbes.every((result) => !result.error && result.data === null), 'Unknown room-code probes did not return the same neutral response.')
  const throttledJoin = await outsider.client.rpc('join_chat_room', { p_room_id: roomId, p_display_name: null })
  assert(!throttledJoin.error && throttledJoin.data === null, 'Room-code discovery was not throttled after 20 attempts.')

  requireNoError(await outsider.client.rpc('create_chat_room', {
    p_room_id: secondRoomId,
    p_display_name: null,
  }), 'Second isolated room creation')
  createdRoomIds.push(secondRoomId)
  const crossRoomRead = await owner.client.from('chat_messages').select('id').eq('room_id', secondRoomId)
  assert(!crossRoomRead.error && (crossRoomRead.data || []).length === 0, 'A member could read a room they had not joined.')
  const crossRoomWrite = await insertMessage(owner, secondRoomId, 'cross-room write')
  assert(Boolean(crossRoomWrite.error), 'A member successfully wrote to a room they had not joined.')

  console.log('[Security QA] Checking sender spoofing, role escalation and input boundaries.')
  const spoofed = requireNoError(await insertMessage(owner, roomId, 'sender identity must be server-derived', {
    sender_id: rest[0].id,
    sender_name: 'SYSTEM ADMIN',
  }), 'Sender spoofing probe')
  assert(spoofed.sender_id === owner.id, 'The database accepted a client-supplied sender_id.')
  assert(spoofed.sender_name !== 'SYSTEM ADMIN', 'The database accepted a client-supplied sender_name.')

  const memberChannel = await rest[0].client.rpc('create_room_channel', {
    p_room_id: roomId,
    p_name: 'unauthorized-channel',
    p_channel_type: 'text',
  })
  assert(Boolean(memberChannel.error), 'A regular room member created a moderator-only channel.')

  const memberRoleChange = await rest[0].client.rpc('set_room_member_role', {
    p_room_id: roomId,
    p_user_id: rest[1].id,
    p_role: 'moderator',
  })
  assert(Boolean(memberRoleChange.error), 'A regular room member escalated another user’s role.')

  const invalidRoom = await outsider.client.rpc('create_chat_room', {
    p_room_id: 'BAD!',
    p_display_name: null,
  })
  assert(Boolean(invalidRoom.error), 'The room creation RPC accepted a malformed room code.')

  const oversized = await insertMessage(rateTestUser, roomId, 'x'.repeat(2001))
  assert(Boolean(oversized.error), 'The database accepted a message longer than 2,000 characters.')
  const empty = await insertMessage(rateTestUser, roomId, '   ')
  assert(Boolean(empty.error), 'The database accepted an empty or whitespace-only message.')

  console.log('[Security QA] Generating 48 concurrent authenticated message requests.')
  const traffic = await Promise.all(members.flatMap((member, userIndex) =>
    Array.from({ length: 4 }, (_, messageIndex) =>
      insertMessage(
        member,
        roomId,
        userIndex === 0 && messageIndex === 0
          ? "'; DROP TABLE public.chat_messages; --"
          : `bounded-load-${userIndex}-${messageIndex}`,
      ),
    ),
  ))
  const trafficFailures = traffic.filter((result) => result.error)
  assert(trafficFailures.length === 0, `Expected 48 bounded concurrent messages to succeed; ${trafficFailures.length} failed. First: ${trafficFailures[0]?.error?.message}`)
  acceptedTraffic = traffic.length
  assert(traffic[0].data?.body === "'; DROP TABLE public.chat_messages; --", 'SQL-looking message content was not stored as inert text.')
  const tableStillExists = await owner.client.from('chat_messages').select('id').eq('room_id', roomId).limit(1)
  assert(!tableStillExists.error, 'A SQL-looking message payload damaged the message table.')

  console.log('[Security QA] Verifying per-account message rate limiting.')
  for (let index = 0; index < 8; index += 1) {
    requireNoError(await insertMessage(rateTestUser, roomId, `rate-check-${index}`), `Rate-limit message ${index + 1}`)
  }
  const overflow = await insertMessage(rateTestUser, roomId, 'rate-limit-overflow')
  assert(Boolean(overflow.error), 'The ninth message inside the 10-second window was not rate limited.')
  assert(/too quickly|rate|limit/i.test(overflow.error.message), `Unexpected rate-limit rejection: ${overflow.error.message}`)

  requireNoError(await owner.client.rpc('create_room_channel', {
    p_room_id: roomId,
    p_name: 'qa-verified-channel',
    p_channel_type: 'text',
  }), 'Owner channel creation')
  const ownerChannel = await owner.client.from('room_channels').select('slug')
    .eq('room_id', roomId).eq('slug', 'qa-verified-channel').maybeSingle()
  assert(!ownerChannel.error && ownerChannel.data?.slug === 'qa-verified-channel', 'The room owner could not create a valid text channel.')

  console.log(`[Security QA] PASS: ${messageInsertAttempts} message insert attempts; ${acceptedTraffic} concurrent messages accepted; room isolation, spoofing, role boundaries, validation and rate limiting held.`)
} finally {
  if (createdRoomIds.length > 0) {
    const { error } = await admin.from('chat_rooms').delete().in('room_id', createdRoomIds)
    if (error) console.warn('[Security QA] Could not remove disposable test rooms:', error.message)
  }
  await Promise.all(users.map(async (user) => {
    await user.client?.auth.signOut().catch(() => undefined)
    await admin.auth.admin.deleteUser(user.id).catch(() => undefined)
  }))
}
