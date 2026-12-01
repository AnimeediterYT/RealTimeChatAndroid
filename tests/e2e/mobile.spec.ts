import { test, expect, type Page, type TestInfo } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'

type QaUser = {
  id?: string
  email: string
  password: string
  username: string
  displayName: string
}

async function qaUsers(projectName: string): Promise<QaUser[]> {
  const project = projectName === 'android-chrome' ? 'android' : projectName === 'desktop-chromium' ? 'desktop' : 'iphone'
  const users = JSON.parse(await readFile('test-results/qa-users.json', 'utf8')) as (QaUser & { project: string })[]
  return users.filter((user) => user.project === project)
}

async function signUp(page: Page, user: QaUser) {
  await page.goto('/')
  await expect(page.locator('.auth-card')).toBeVisible()
  await page.getByRole('textbox', { name: 'Display name', exact: true }).fill(user.displayName)
  await page.getByLabel('Username').fill(user.username)
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill(user.password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Make a place to belong.', exact: true })).toBeVisible()
}

async function signIn(page: Page, user: QaUser) {
  await page.goto('/')
  await expect(page.locator('.auth-card')).toBeVisible()
  const switchButton = page.getByRole('button', { name: 'Already have an account? Sign in' })
  if (await switchButton.isVisible().catch(() => false)) await switchButton.click()
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill(user.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Make a place to belong.', exact: true })).toBeVisible()
}

async function clickShopTab(page: Page, label: string) {
  const tab = page.getByRole('tab', { name: new RegExp(label, 'i') })
  await expect(tab).toBeVisible()
  await tab.evaluate((element) => (element as HTMLButtonElement).click())
  await expect(tab).toHaveAttribute('aria-selected', 'true')
}

async function auditMobileScreen(page: Page, info: TestInfo, name: string) {
  const metrics = await page.evaluate(() => {
    const nav = document.querySelector('.mobile-nav')
    const targets = nav
      ? Array.from(nav.querySelectorAll('button')).filter((button) => {
          const rect = button.getBoundingClientRect()
          return rect.width > 0 && rect.height > 0 && getComputedStyle(button).visibility !== 'hidden'
        }).map((button) => {
          const rect = button.getBoundingClientRect()
          return { label: button.innerText.trim(), width: rect.width, height: rect.height }
        })
      : []
    return {
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      targets,
    }
  })

  expect(metrics.documentWidth, `${name}: document has horizontal overflow`).toBeLessThanOrEqual(metrics.viewportWidth + 1)
  expect(metrics.bodyWidth, `${name}: body has horizontal overflow`).toBeLessThanOrEqual(metrics.viewportWidth + 1)

  for (const target of metrics.targets) {
    expect(target.width, `${name}: ${target.label} tap target is too narrow`).toBeGreaterThanOrEqual(48)
    expect(target.height, `${name}: ${target.label} tap target is too short`).toBeGreaterThanOrEqual(48)
  }

  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true })
}

async function openDrawerItem(page: Page, label: string) {
  const menu = page.getByRole('button', { name: 'Open navigation' })
  if (await menu.isVisible().catch(() => false)) await menu.click()
  await page.locator('#mobile-community-sidebar').getByRole('button', { name: new RegExp(label, 'i') }).click()
}

test('complete mobile product journey and responsive visual audit', async ({ page, browser }, info) => {
  test.skip(info.project.name === 'desktop-chromium', 'The desktop project runs the dedicated cosmetics visual audit.');
  const [alice, bob] = await qaUsers(info.project.name)
  const consoleErrors: string[] = []
  page.on('pageerror', (error) => consoleErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('response', async (response) => {
    if (response.status() >= 400) {
      const body = await response.text().catch(() => '')
      consoleErrors.push(`HTTP ${response.status()} ${response.url()}: ${body.slice(0, 180)}`)
    }
  })

  await signUp(page, alice)
  // Keep the production motion design intact while making automated taps deterministic.
  await page.addStyleTag({ content: `
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  ` })
  await auditMobileScreen(page, info, '01-servers')

  // Core bottom navigation and empty states.
  await page.locator('.mobile-nav').getByRole('button', { name: 'Messages' }).click()
  await expect(page.getByRole('heading', { name: 'Good conversations start here.', exact: true })).toBeVisible()
  await auditMobileScreen(page, info, '02-messages')

  await page.locator('.mobile-nav').getByRole('button', { name: 'Inbox' }).click()
  await expect(page.getByRole('heading', { name: 'Inbox', exact: true })).toBeVisible()
  await auditMobileScreen(page, info, '03-inbox')

  await page.locator('.mobile-nav').getByRole('button', { name: 'Friends' }).click()
  await expect(page.getByRole('heading', { name: 'Friends', exact: true })).toBeVisible()
  await auditMobileScreen(page, info, '04-friends')

  // Discover and requests are in the mobile navigation drawer.
  await openDrawerItem(page, 'Discover')
  await expect(page.getByRole('heading', { name: 'Discover', exact: true })).toBeVisible()
  await auditMobileScreen(page, info, '05-discover')

  // Full cosmetic catalogue, collection, equipment and live profile studio.
  await page.locator('.mobile-nav').getByRole('button', { name: 'Shop' }).click()
  await expect(page.getByRole('heading', { name: 'Your collection, your identity.', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Live profile preview' })).toBeVisible()

  const categories = [
    'Avatar decorations',
    'Profile effects',
    'Profile frames',
    'Nameplates',
    'Bundles',
  ]
  for (const category of categories) {
    await clickShopTab(page, category)
    await expect(page.locator('.shop-item-card')).toHaveCount(25)
    await expect(page.locator('.shop-item-card').first()).toBeVisible()
    const firstCard = page.locator('.shop-item-card').first()
    const previewWidths = await firstCard.evaluate((card) => ({
      card: card.getBoundingClientRect().width,
      preview: card.querySelector('.shop-real-preview-host')?.getBoundingClientRect().width || 0,
    }))
    expect(previewWidths.preview, `${category}: full-profile preview is too narrow on mobile`).toBeGreaterThan(previewWidths.card * 0.75)
    await auditMobileScreen(page, info, `shop-${category.toLowerCase().replace(/\s+/g, '-')}`)
    if (category === 'Profile effects') {
      await firstCard.getByRole('button', { name: /Preview/ }).click()
      await expect(firstCard).toHaveClass(/is-previewing/)
      await expect(firstCard.getByRole('button', { name: /Preview/ })).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('.shop-studio-effect-layer')).toBeVisible()
      await page.screenshot({ path: info.outputPath('mobile-live-profile-effect.png'), fullPage: true })
      await firstCard.getByRole('button', { name: /Preview/ }).click()
    }
  }

  for (const category of ['Avatar decorations', 'Profile effects', 'Profile frames', 'Nameplates']) {
    await clickShopTab(page, category)
    const item = page.locator('.shop-item-card').first()
    const collect = item.getByRole('button', { name: 'Add to collection' })
    if (await collect.isVisible().catch(() => false)) {
      await collect.click()
      await expect(item.getByRole('button', { name: 'Equip' })).toBeVisible()
    }
    const equip = item.getByRole('button', { name: 'Equip' })
    if (await equip.isVisible().catch(() => false)) await equip.click()
    await expect(item.locator('.shop-item-title')).toContainText(/Equipped|Owned/)
  }

  await clickShopTab(page, 'Bundles')
  const bundle = page.locator('.shop-item-card').first()
  const collectBundle = bundle.getByRole('button', { name: 'Collect bundle' })
  if (await collectBundle.isVisible().catch(() => false)) await collectBundle.click()
  await expect(bundle.locator('.shop-bundle-includes')).toBeVisible()

  await clickShopTab(page, 'My collection')
  await expect(page.locator('.shop-item-card').first()).toBeVisible()
  await auditMobileScreen(page, info, 'shop-my-collection')

  // Profile editing and notification preferences.
  await page.locator('.mobile-nav').getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  await auditMobileScreen(page, info, '06-settings')

  await page.getByRole('button', { name: /Profile customisation/i }).click()
  await expect(page.getByRole('heading', { name: 'Profile and settings', exact: true })).toBeVisible()
  await expect(page.locator('.profile-edit-effect')).toBeVisible()
  await expect(page.locator('.profile-edit-frame')).toBeVisible()
  await expect(page.locator('.profile-edit-avatar-art')).toBeVisible()
  await expect(page.locator('.profile-edit-nameplate svg')).toBeVisible()
  await page.getByRole('textbox', { name: 'Display name', exact: true }).fill('QA Alice Mobile')
  await page.getByLabel('About me').fill('Mobile QA profile update.')
  await page.getByLabel('Profile primary colour').fill('#6d5ce7')
  await page.getByLabel('Profile accent colour').fill('#79e7f1')
  await page.getByLabel('Display name font').selectOption('serif')
  await page.getByLabel('Name effect').selectOption('glow')
  const bannerPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l8sAAAAASUVORK5CYII=', 'base64')
  await page.locator('.profile-banner-upload input[type="file"]').setInputFiles({ name: 'qa-profile-banner.png', mimeType: 'image/png', buffer: bannerPng })
  await expect(page.locator('.profile-banner-upload')).toContainText('Change banner')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('textbox', { name: 'Display name', exact: true })).toHaveValue('QA Alice Mobile')
  await expect(page.getByLabel('Profile primary colour')).toHaveValue('#6d5ce7')
  await auditMobileScreen(page, info, '07-profile')

  await page.locator('.mobile-nav').getByRole('button', { name: 'Settings' }).click()
  const roomPreference = page.getByRole('button', { name: /Room messages/ })
  const beforePreference = await roomPreference.getAttribute('aria-pressed')
  await roomPreference.click()
  await expect(roomPreference).toHaveAttribute('aria-pressed', beforePreference === 'true' ? 'false' : 'true')
  await auditMobileScreen(page, info, '08-settings-preferences')

  // Create a room, join from a second authenticated device, and exchange messages.
  await page.locator('.mobile-nav').getByRole('button', { name: 'Servers' }).click()
  await page.locator('.server-home-actions .discord-primary').click()
  const roomCode = (await page.locator('.server-code-pill strong').innerText()).trim()
  expect(roomCode).toMatch(/^[A-Z0-9]{6}$/)

  // Local room folders and moderator-only text channel creation.
  await page.locator('.mobile-nav').getByRole('button', { name: 'Messages' }).click()
  await page.getByRole('button', { name: 'Open navigation' }).click()
  const sidebar = page.locator('#mobile-community-sidebar')
  await sidebar.getByLabel('New folder name').fill('QA Mobile Folder')
  await sidebar.getByRole('button', { name: 'Create folder' }).click()
  await sidebar.getByLabel(`Move ${roomCode} to folder`).selectOption('QA Mobile Folder')
  await expect(sidebar.locator('.saved-room-folder-heading', { hasText: 'QA Mobile Folder' })).toBeVisible()
  await sidebar.getByLabel('New text channel name').fill('qa-updates')
  await sidebar.getByRole('button', { name: 'Create text channel' }).click()
  await expect(sidebar.getByRole('button', { name: /qa-updates/i })).toBeVisible()
  await sidebar.getByRole('button', { name: /general/i }).click()

  const peerContext = await browser.newContext({
    viewport: page.viewportSize() || { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  const peer = await peerContext.newPage()
  peer.on('pageerror', (error) => consoleErrors.push(`peer: ${error.message}`))
  peer.on('response', async (response) => {
    if (response.status() >= 400) {
      const body = await response.text().catch(() => '')
      consoleErrors.push(`peer HTTP ${response.status()} ${response.url()}: ${body.slice(0, 180)}`)
    }
  })
  await signIn(peer, bob)
  await peer.getByLabel('Server invite code').fill(roomCode)
  await peer.getByRole('button', { name: 'Join server' }).click()
  await expect(peer.locator('.server-code-pill strong')).toHaveText(roomCode)

  // Probe room-presence permissions independently so failures include PostgREST's reason.
  const presenceClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
  const { data: presenceSession, error: presenceAuthError } = await presenceClient.auth.signInWithPassword({ email: bob.email, password: bob.password })
  expect(presenceAuthError?.message, 'presence test authentication').toBeUndefined()
  expect(presenceSession.user, 'presence test user').toBeTruthy()
  const presenceUserId = presenceSession.user!.id
  const { error: presenceUpsertError } = await presenceClient.from('room_presence').upsert({
    room_id: roomCode, user_id: presenceUserId, display_name: bob.displayName, last_seen: new Date().toISOString(),
  }, { onConflict: 'room_id,user_id' })
  expect(presenceUpsertError?.message, 'room presence upsert must pass RLS').toBeUndefined()
  const { error: prunePresenceError } = await presenceClient.rpc('prune_room_presence', { p_room_id: roomCode })
  expect(prunePresenceError?.message, 'room presence cleanup RPC must be callable').toBeUndefined()
  await presenceClient.auth.signOut()

  await page.locator('.mobile-nav').getByRole('button', { name: 'Messages' }).click()
  await page.getByRole('textbox', { name: 'Room message', exact: true }).fill('QA room message from Alice')
  await page.getByRole('button', { name: 'Send room message' }).click()
  await expect(page.getByText('QA room message from Alice')).toBeVisible()

  const originalMessage = page.locator('.message-row').filter({ hasText: 'QA room message from Alice' })
  await originalMessage.getByRole('button', { name: 'Reply' }).click()
  await expect(page.locator('.replying-banner')).toBeVisible()
  await page.getByRole('textbox', { name: 'Room message', exact: true }).fill('QA threaded reply')
  await page.getByRole('button', { name: 'Send room message' }).click()
  await expect(page.getByText('QA threaded reply')).toBeVisible()

  await page.getByRole('button', { name: 'Search messages' }).click()
  await page.getByLabel('Search this conversation').fill('QA room message from Alice')
  await expect(page.getByText('QA room message from Alice')).toBeVisible()
  await page.getByRole('button', { name: 'Close message search' }).click()

  // Independently verify the joined peer can read the persisted room history under RLS.
  const diagnosticClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
  const { data: diagnosticSession, error: diagnosticAuthError } = await diagnosticClient.auth.signInWithPassword({ email: bob.email, password: bob.password })
  expect(diagnosticAuthError?.message, 'peer test authentication').toBeUndefined()
  const { data: peerMembership, error: membershipError } = await diagnosticClient
    .from('room_memberships').select('room_id,user_id').eq('room_id', roomCode)
  expect(membershipError?.message, 'peer room membership RLS query').toBeUndefined()
  expect(peerMembership?.some((membership) => membership.user_id === diagnosticSession.user?.id), 'peer must have a persisted room membership').toBe(true)
  const { data: peerRoomMessages, error: peerMessagesError } = await diagnosticClient
    .from('chat_messages').select('body,channel_id').eq('room_id', roomCode)
  expect(peerMessagesError?.message, 'peer room message RLS query').toBeUndefined()
  expect(peerRoomMessages?.some((message) => message.body === 'QA room message from Alice'), 'peer RLS query must return Alice\'s persisted message').toBe(true)
  await diagnosticClient.auth.signOut()

  await peer.locator('.mobile-nav').getByRole('button', { name: 'Messages' }).click()
  await expect(peer.locator('.message-row').filter({ hasText: 'QA room message from Alice' }).first().locator('.message-body > p').first()).toHaveText('QA room message from Alice')
  await auditMobileScreen(page, info, '09-room-chat')
  await auditMobileScreen(peer, info, '10-room-chat-peer')

  // Reactions and attachment picker are exercised without touching production data; attachment metadata must remain unique.
  await page.getByRole('button', { name: 'Add reaction' }).last().click()
  await expect(page.getByRole('group', { name: 'Choose a reaction' })).toBeVisible()
  await page.getByRole('group', { name: 'Choose a reaction' }).getByRole('button').first().click()
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l8sAAAAASUVORK5CYII=', 'base64')
  await page.locator('.composer-attachment input[type="file"]').setInputFiles({
    name: 'qa-mobile.png',
    mimeType: 'image/png',
    buffer: png,
  })
  await expect(page.getByRole('button', { name: /qa-mobile\.png/ })).toHaveCount(1)
  await expect(page.getByRole('button', { name: /qa-mobile\.png/ })).toBeVisible({ timeout: 30_000 })

  // Send and accept a friend request, then verify private messaging.
  await page.locator('.mobile-nav').getByRole('button', { name: 'Friends' }).click()
  await page.getByRole('button', { name: /Add a friend/i }).click()
  await page.locator('.discover-search input').fill(bob.username)
  const resultRow = page.locator('.people-list .person-row').filter({ hasText: bob.username })
  await expect(resultRow.getByRole('button', { name: /Add friend/i })).toBeVisible()
  await resultRow.getByRole('button', { name: /Add friend/i }).click()

  await peer.reload()
  await openDrawerItem(peer, 'Requests')
  await expect(peer.getByRole('heading', { name: 'Friend requests', exact: true })).toBeVisible()
  const acceptResponsePromise = peer.waitForResponse((response) => response.url().includes('/rpc/accept_friend_request'))
  await peer.getByRole('button', { name: 'Accept' }).click()
  const acceptResponse = await acceptResponsePromise
  expect(acceptResponse.ok(), `accept friend request RPC failed: ${await acceptResponse.text()}`).toBe(true)
  await expect(peer.getByRole('button', { name: 'Accept' })).toHaveCount(0)

  await page.reload()
  await page.locator('.mobile-nav').getByRole('button', { name: 'Friends' }).click()
  const friendRow = page.locator('.people-list .person-row').filter({ hasText: bob.username })
  await expect(friendRow).toBeVisible()
  await friendRow.getByRole('button', { name: 'Message' }).click()
  await page.getByRole('textbox', { name: 'Private message', exact: true }).fill('QA private message from Alice')
  await page.getByRole('button', { name: 'Send private message' }).click()
  await expect(page.getByText('QA private message from Alice')).toBeVisible()
  await auditMobileScreen(page, info, '11-private-chat')

  // Verify the recipient can read the persisted conversation and message under RLS.
  const { data: privateDiagnosticSession, error: privateDiagnosticAuthError } = await diagnosticClient.auth.signInWithPassword({ email: bob.email, password: bob.password })
  expect(privateDiagnosticAuthError?.message, 'private recipient test authentication').toBeUndefined()
  const peerUserId = privateDiagnosticSession.user?.id
  expect(peerUserId, 'private recipient user id').toBeTruthy()
  const { data: peerConversations, error: peerConversationsError } = await diagnosticClient
    .from('private_conversations').select('id,user_a,user_b').or(`user_a.eq.${peerUserId},user_b.eq.${peerUserId}`)
  expect(peerConversationsError?.message, 'recipient conversation RLS query').toBeUndefined()
  const peerConversation = peerConversations?.find((item) => item.user_a === peerUserId || item.user_b === peerUserId)
  expect(peerConversation, 'recipient must be able to read the private conversation').toBeTruthy()
  const { data: peerPrivateMessages, error: peerPrivateMessagesError } = await diagnosticClient
    .from('private_messages').select('body').eq('conversation_id', peerConversation!.id)
  expect(peerPrivateMessagesError?.message, 'recipient private-message RLS query').toBeUndefined()
  expect(peerPrivateMessages?.some((message) => message.body === 'QA private message from Alice'), 'recipient must be able to read the private message').toBe(true)
  await diagnosticClient.auth.signOut()

  await peer.reload()
  await peer.locator('.mobile-nav').getByRole('button', { name: 'Inbox' }).click()
  await expect(peer.locator('.inbox-conversation').first()).toBeVisible()
  await peer.locator('.inbox-conversation').first().click()
  await expect(peer.getByText('QA private message from Alice')).toBeVisible()

  // Blocking must revoke contact, and unblocking must restore the account's ability to contact.
  await page.locator('.conversation-actions').getByRole('button', { name: 'Block' }).click()
  await expect(page.getByRole('heading', { name: 'Inbox', exact: true })).toBeVisible()
  await page.locator('.mobile-nav').getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('button', { name: 'Unblock' })).toBeVisible()
  await page.getByRole('button', { name: 'Unblock' }).click()
  await peerContext.close()

  // Guest mode remains usable for rooms while account-only features stay protected.
  await page.locator('.mobile-nav').getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  // Remove the previous room invite so this journey tests creating a new guest room.
  await page.evaluate(() => window.history.replaceState({}, '', '/'))
  await expect(page.locator('.auth-card')).toBeVisible()
  await page.getByRole('button', { name: 'Continue as guest' }).click()
  await page.getByLabel('Guest display name').fill('QA Guest')
  await page.getByRole('button', { name: 'Start guest session' }).click()
  await expect(page.getByRole('heading', { name: 'Make a place to belong.', exact: true })).toBeVisible()
  await page.locator('.mobile-nav').getByRole('button', { name: 'Friends' }).click()
  await expect(page.getByText(/Friend features require a registered account/)).toBeVisible()
  await page.locator('.mobile-nav').getByRole('button', { name: 'Shop' }).click()
  await expect(page.locator('.shop-auth-note').first()).toBeVisible()
  await page.locator('.mobile-nav').getByRole('button', { name: 'Servers' }).click()
  await page.locator('.server-home-actions .discord-primary').click()
  await expect(page.locator('.server-code-pill strong')).toHaveText(/^[A-Z0-9]{6}$/)
  await page.locator('.mobile-nav').getByRole('button', { name: 'Messages' }).click()
  await page.getByRole('textbox', { name: 'Room message', exact: true }).fill('QA guest room message')
  await page.getByRole('button', { name: 'Send room message' }).click()
  await expect(page.getByText('QA guest room message')).toBeVisible()

  // Width sweep catches overflow and tap-target regressions beyond one device preset.
  for (const width of [320, 360, 375, 390, 414, 430, 600, 768, 839, 840, 1024, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    const metrics = await page.evaluate(() => {
      const nav = document.querySelector('.mobile-nav')
      const targets = nav
        ? Array.from(nav.querySelectorAll('button')).map((button) => {
            const rect = button.getBoundingClientRect()
            return { width: rect.width, height: rect.height }
          }).filter((target) => target.width > 0 && target.height > 0)
        : []
      return {
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        targets,
      }
    })
    expect(metrics.document, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(metrics.viewport + 1)
    expect(metrics.body, `body overflow at ${width}px`).toBeLessThanOrEqual(metrics.viewport + 1)
    for (const target of metrics.targets) {
      expect(target.width, `tap target width at ${width}px`).toBeGreaterThanOrEqual(48)
      expect(target.height, `tap target height at ${width}px`).toBeGreaterThanOrEqual(48)
    }
    await page.screenshot({ path: info.outputPath(`width-${width}.png`), fullPage: true })
  }
  await page.setViewportSize({ width: 844, height: 390 })
  const landscape = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }))
  expect(landscape.document, 'landscape horizontal overflow').toBeLessThanOrEqual(landscape.viewport + 1)

  // Verify all tested journeys are free of uncaught client errors.
  expect(consoleErrors, 'uncaught browser errors').toEqual([])
})


test('desktop cosmetics studio, motion and name effects visual audit', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Desktop-only cosmetics visual audit; tabs, v25 motion, shimmer and name treatments must render.');
  const [alice] = await qaUsers(info.project.name);
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await signUp(page, alice);
  await page.addStyleTag({ content: `
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  ` });

  await page.locator('.header-actions button[title="Shop"]').click();
  await expect(page.getByRole('heading', { name: 'Your collection, your identity.', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Live profile preview' })).toBeVisible();
  await expect(page.locator('.shop-category-tabs [role="tab"]')).toHaveCount(6);
  const desktopTabsFit = await page.locator('.shop-category-tabs').evaluate((element) => element.scrollWidth <= element.clientWidth + 1);
  expect(desktopTabsFit, 'desktop category tabs should wrap rather than clip').toBe(true);
  const categories = ['Avatar decorations', 'Profile effects', 'Profile frames', 'Nameplates', 'Bundles'];

  for (const category of categories) {
    await clickShopTab(page, category);
    await expect(page.locator('.shop-item-card')).toHaveCount(25);
    const firstCard = page.locator('.shop-item-card').first();
    await expect(firstCard).toBeVisible();
    const dimensions = await firstCard.evaluate((card) => ({
      card: card.getBoundingClientRect().width,
      preview: card.querySelector('.shop-real-preview-host')?.getBoundingClientRect().width || 0,
    }));
    expect(dimensions.preview, `${category}: desktop preview width`).toBeGreaterThan(dimensions.card * 0.65);
    await page.screenshot({ path: info.outputPath(`desktop-shop-${category.toLowerCase().replace(/\s+/g, '-')}.png`), fullPage: true });
  }

  await clickShopTab(page, 'Profile effects');
  const effectCard = page.locator('.shop-item-card').first();
  await effectCard.getByRole('button', { name: /Preview/ }).click();
  await expect(effectCard).toHaveAttribute('class', /is-previewing/);
  await expect(effectCard.getByRole('button', { name: /Preview/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.shop-studio-effect-layer')).toBeVisible();
  const softRingsOpacity = await page.locator('.shop-studio-effect-layer .cosmetic-effect-rings').evaluate((element) => Number(getComputedStyle(element).opacity));
  const softRibbonsOpacity = await page.locator('.shop-studio-effect-layer .cosmetic-effect-ribbons').evaluate((element) => Number(getComputedStyle(element).opacity));
  expect(softRingsOpacity, 'Soft Radiance rings should stay subtle behind profile text').toBeLessThan(0.5);
  expect(softRibbonsOpacity, 'Soft Radiance ribbons should stay subtle behind profile text').toBeLessThan(0.4);
  await expect(effectCard.locator('.shop-real-caption span')).toHaveCount(0);
  const motion = await page.locator('.shop-studio-effect-layer .cosmetic-effect-rings').evaluate((element) => getComputedStyle(element).animationName);
  expect(motion, 'profile effect should resolve to a named motion preset').toMatch(/^bubble-/);
  await page.locator('.shop-studio-profile').screenshot({ path: info.outputPath('desktop-live-profile-effect.png') });
  await page.screenshot({ path: info.outputPath('desktop-shop-profile-effect-selected.png'), fullPage: true });
  const finalEffectCard = page.locator('.shop-item-card').last();
  await finalEffectCard.getByRole('button', { name: /Preview/ }).click();
  await expect(finalEffectCard).toHaveAttribute('class', /is-previewing/);
  const finalEffectMotion = await page.locator('.shop-studio-effect-layer .cosmetic-particles').evaluate((element) => getComputedStyle(element).animationName);
  expect(finalEffectMotion, 'the 25th profile effect should use its stardust motion preset').toBe('bubble-stardust-drift');
  await page.screenshot({ path: info.outputPath('desktop-newest-profile-effect.png'), fullPage: true });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedMotion = await page.locator('.shop-studio-effect-layer .cosmetic-effect-rings').evaluate((element) => getComputedStyle(element).animationName);
  expect(reducedMotion, 'reduced-motion preference must disable decorative motion').toBe('none');
  await page.screenshot({ path: info.outputPath('desktop-shop-reduced-motion.png'), fullPage: true });

  await page.locator('.header-actions button[title="Settings"]').click();
  await page.getByRole('button', { name: /Profile customisation/i }).click();
  await expect(page.getByRole('heading', { name: 'Profile and settings', exact: true })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByLabel('Display name effect').selectOption('shimmer');
  const shimmerMotion = await page.locator('.profile-display-name').evaluate((element) => getComputedStyle(element).animationName);
  expect(shimmerMotion, 'shimmer name effect should animate').toBe('bubble-name-shimmer');
  await page.screenshot({ path: info.outputPath('desktop-profile-shimmer-name.png'), fullPage: true });
  await page.getByLabel('Display name effect').selectOption('holographic');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('.profile-display-name')).toHaveClass(/effect-holographic/);
  await page.screenshot({ path: info.outputPath('desktop-profile-holographic-name.png'), fullPage: true });
  expect(consoleErrors, 'desktop cosmetics journey browser errors').toEqual([]);
});
