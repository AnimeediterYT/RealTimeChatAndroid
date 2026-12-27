# Bubble Chat mobile QA visual reference

This file is the visual acceptance contract for the mobile QA reviewer. Use it when reviewing screenshots from `test-results/` and when deciding whether a visual defect is worth fixing.

## Primary product references

- Discord Custom Profiles: https://support.discord.com/hc/en-us/articles/4403147417623-Custom-Profiles
- Discord Profile Effects: https://support.discord.com/hc/en-us/articles/17828465914263-Profile-Effects
- Discord Profile Frames: https://support.discord.com/hc/en-us/articles/40775065582615-Profile-Frames-FAQ
- Android adaptive layouts: https://developer.android.com/design/ui/mobile/guides/layout-and-content/adapt-layout
- Android window size classes: https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes
- Android adaptive app quality: https://developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-2

Use these as interaction and layout references, not as permission to copy protected artwork, logos, names, or exact brand styling. Keep Bubble Chat's own dark navy/violet identity.

## Visual placement contract for cosmetics

- Avatar decoration: a transparent ornament fitted around the avatar. It must not obscure the face/photo or render as a detached tiny symbol.
- Profile effect: a layered atmospheric treatment across the profile card, with motion where the selected effect calls for it. It must not replace the card content or make text unreadable.
- Profile frame: an intentional border treatment around the entire profile card, not a tiny frame icon.
- Nameplate: a backing treatment directly behind the display name, with enough contrast for readable text.
- Bundle: the preview must show all four cosmetic types composed together on one complete profile.
- Shop preview: every item is shown in its actual placement on a complete profile mockup; the user should understand what will change before collecting/equipping it.
- Live profile studio and saved/equipped profile must use the same placement rules.

## Mobile acceptance criteria

Test at compact widths of 320, 360, 375, 390, 414 and 430 CSS px; medium widths around 600, 768 and 839; expanded widths at 840, 1024 and 1280. Include portrait and landscape where possible.

- No document/body horizontal overflow, clipped content, overlapping navigation, or hidden primary actions.
- Mobile navigation remains visible and all destinations remain reachable without desktop hover.
- Primary tap targets should be at least 48 dp where practical, following Android adaptive quality guidance.
- One-pane navigation/content on compact phone widths; use additional panes only when there is enough width.
- Forms, chat composers, dialogs, profile cards and cosmetic previews must reflow rather than shrink into unreadable controls.
- Bottom navigation must not cover the last interactive element or message composer.
- Safe-area insets must be respected on Android/iOS devices.
- Images and cosmetic SVGs must preserve aspect ratio and not be stretched or clipped.
- Long names, usernames, room codes, and message text must wrap or scroll within their own component rather than widen the page.
- Keyboard opening must not hide the active field or send action.
- Loading, empty, success and error states must be legible and distinguishable.

## Required review loop

1. Install browser engines once with `pnpm exec playwright install chromium webkit` (Linux CI also installs OS dependencies). Run `pnpm qa:mobile`; the runner starts and resets the disposable local Supabase stack automatically.
2. Review every screenshot, trace, console error, failed assertion and test report.
3. Compare the screen to this contract and the official references above.
4. Fix the root cause in the app; do not weaken assertions to hide a defect.
5. Re-run the same suite on Android Chrome and iPhone Safari.
6. Repeat until all critical/high issues pass. Any blocked real-device, push-notification, email-delivery, or live-media test must remain marked BLOCKED rather than PASS.

## Safety boundaries

- The test suite may create disposable accounts only in the local Supabase stack started by CI.
- Never point the service-role key or test-account provisioning code at production.
- Never disable production RLS, authentication, CAPTCHA, rate limits, or signup protections to make tests pass.
- Do not send real emails, push notifications, external invites, or payments.
- Do not enable voice/video as a fake feature; mark unavailable live-media infrastructure BLOCKED.
