import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'

type QaUser = { id: string }

export default async function globalTeardown() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return

  try {
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 })
    if (error) throw error
    for (const user of data.users) {
      if (user.email?.startsWith('qa_') && user.email.endsWith('@bubble.local')) {
        await admin.auth.admin.deleteUser(user.id)
      }
    }
  } catch {
    // The local Supabase database is disposable and is reset before the next run.
  }
}
