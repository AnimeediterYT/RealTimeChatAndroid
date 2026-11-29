import { createClient } from '@supabase/supabase-js'
import { mkdir, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

export default async function globalSetup() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    throw new Error('Mobile E2E requires a local Supabase URL and service-role key. Never point this suite at production.')
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const runId = randomUUID().replace(/-/g, '').slice(0, 10)
  const password = `BubbleQA!${randomUUID().slice(0, 12)}`
  const users: Array<{ id: string; email: string; password: string; username: string; displayName: string; project: string }> = []

  for (const project of ['android', 'iphone']) {
    for (const role of ['alice', 'bob']) {
      const username = `qa_${role}_${project}_${runId}`
      const email = `${username}@bubble.local`
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          username,
          display_name: `QA ${role === 'alice' ? 'Alice' : 'Bob'}`,
        },
      })

      if (error || !data.user) {
        throw new Error(`Could not provision local QA account ${role}: ${error?.message || 'no user returned'}`)
      }

      users.push({
        id: data.user.id,
        email,
        password,
        username,
        displayName: `QA ${role === 'alice' ? 'Alice' : 'Bob'}`,
        project,
      })
    }
  }

  await mkdir('test-results', { recursive: true })
  await writeFile('test-results/qa-users.json', JSON.stringify(users, null, 2), { mode: 0o600 })
}
