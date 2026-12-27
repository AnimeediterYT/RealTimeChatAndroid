import { spawnSync } from 'node:child_process'

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { stdio: 'inherit', env, encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status || 1)
  return result
}

function readEnvOutput(output) {
  return Object.fromEntries(
    output.split(/\r?\n/).flatMap((line) => {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (!match) return []
      return [[match[1], match[2].replace(/^["']|["']$/g, '')]]
    }),
  )
}

console.log('\n[Bubble Chat QA] Starting the disposable local Supabase stack...')
run('supabase', ['start'])
console.log('\n[Bubble Chat QA] Resetting the local database and applying migrations...')
run('supabase', ['db', 'reset'])

const status = spawnSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8' })
if (status.error) throw status.error
if (status.status !== 0) {
  process.stderr.write(status.stderr || '')
  process.exit(status.status || 1)
}

const values = readEnvOutput(status.stdout || '')
if (!values.API_URL || !values.ANON_KEY || !values.SERVICE_ROLE_KEY) {
  throw new Error('Supabase did not return local API_URL, ANON_KEY and SERVICE_ROLE_KEY values.')
}

console.log(`[Bubble Chat QA] Local Supabase API: ${values.API_URL}; anonymous key configured: ${Boolean(values.ANON_KEY)} (${values.ANON_KEY.length} chars).`)

const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: values.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: values.ANON_KEY,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: values.ANON_KEY,
  NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL: 'http://127.0.0.1:3000',
  SUPABASE_SERVICE_ROLE_KEY: values.SERVICE_ROLE_KEY,
}

console.log('\n[Bubble Chat QA] Building the production export with local-only Supabase credentials...')
run('pnpm', ['build'], env)
console.log('\n[Bubble Chat QA] Running Android Chrome and iPhone Safari journeys...')
run('pnpm', ['exec', 'playwright', 'test'], env)
