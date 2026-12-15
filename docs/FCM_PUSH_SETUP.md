# Bubble Chat Android push notifications

## Current implementation

The Android client registers with Firebase Cloud Messaging after a registered user signs in. The FCM token is stored in `public.push_devices`, protected by row-level security so a user can manage only their own tokens. Signing out removes that user's stored token and unregisters the device.

The `send-push` Edge Function sends notification rows to FCM. It is intentionally not callable with a public client key: it requires a separate webhook secret and uses the Supabase service-role key only inside the Edge Function runtime.

## Required Supabase Edge Function secrets

Set these in the Supabase project that will receive the push notifications. Do not commit their values to GitHub or paste them into chat.

- `FCM_SERVICE_ACCOUNT_JSON`: the complete Firebase service-account JSON key. Create a dedicated service account with only the Firebase Cloud Messaging send permission.
- `PUSH_WEBHOOK_SECRET`: a randomly generated secret of at least 32 characters. Use the same value in the Database Webhook header.
- `SUPABASE_SECRET_KEYS`: Supabase's server-only secret-key map. The function reads its `default` key from this platform-provided environment variable. On projects that have not migrated API keys yet, it falls back to the legacy `SUPABASE_SERVICE_ROLE_KEY` variable.
- `SUPABASE_URL`: Supabase provides this to Edge Functions.

Never expose a Supabase secret key or the Firebase service-account private key to the browser, Android app, or GitHub source.

## Database Webhook

After the Edge Function is deployed and the secrets are configured, create one Database Webhook:

1. Table: `public.notifications`
2. Event: `INSERT`
3. Method: `POST`
4. URL: `https://<your-project-ref>.supabase.co/functions/v1/send-push`
5. Header: `apikey: <the project's publishable API key>` (public key; not a secret)
6. Header: `x-bubble-push-secret: <the same PUSH_WEBHOOK_SECRET>`
7. Body: use the standard Supabase Database Webhook payload.

The function accepts only INSERT events for `public.notifications`, checks the recipient's notification preference, looks up that recipient's Android tokens, sends the FCM message, and removes tokens that FCM reports as unregistered.

## Important limits

- A registered FCM token does not prove that delivery works. End-to-end testing still requires a real Android build installed on a device and a test notification.
- The Firebase service-account private key belongs only in Supabase Edge Function secrets.
- Do not deploy this to the production Supabase project until the test project passes.
