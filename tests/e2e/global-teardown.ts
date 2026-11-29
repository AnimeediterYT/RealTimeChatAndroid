import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'

type QaUser = { id: string }

export default async function globalTeardown() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return

  try {
    const users = JSON.parse(await readFile('test-results/qa-users.json', 'utf8')) as QaUser[]
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    for (const user of users) {
      await admin.auth.admin.deleteUser(user.id)
    }
  } catch {
    // The local Supabase database is disposable and is reset before the next run.
  }
}
