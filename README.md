# Carping – Phase 1 (Mobile OTP login)

- `server/` – Express + Postgres API (`/api/auth/request-otp`, `/verify-otp`, `/resend-otp`, `/me`)
- `app/` – Expo (React Native, TypeScript) client

## Run
```bash
cd server
docker compose up -d                 # isolated Postgres on :5433 (db carping_auth)
cp .env.example .env                 # then set JWT_SECRET and OTP_PEPPER to random values
npm install && npm run migrate
npm run seed:user -- +91XXXXXXXXXX   # optional: pre-register a number (new numbers can also sign up from the app)
npm run dev                          # dev SMS provider prints the OTP in the server console
npm test                             # needs the DB; refuses to run unless DB name is carping_auth*

cd ../app
cp .env.example .env                 # EXPO_PUBLIC_API_URL: LAN IP for a physical device
npm install && npx expo start
```

## In-app calls (WebRTC)
Callers talk to vehicle owners inside the app; no phone numbers are used or shared. The server rings the owner and
relays the WebRTC handshake over socket.io (`server/src/services/calls.js`); audio goes directly between the two apps.
- `react-native-webrtc` is a native module, so calling **does not work in Expo Go**. Use a development build:
  `npx eas-cli build --profile development --platform android` (installable APK) or `--platform ios`
  (needs an Apple Developer account), then run `npx expo start` and open the project from the Carping dev build.
  The web build calls through the browser's own WebRTC.
- The owner's app must be open (or recently in the background) to ring; otherwise the caller is told the owner is
  unavailable and the owner gets a missed-call alert.
- Only answered calls use the caller's allowance (`CALL_LIMIT_DEFAULT`). Ring time: `CALL_RING_SECONDS`.
- Set `TURN_URL` / `TURN_USERNAME` / `TURN_CREDENTIAL` for production; without a TURN relay, calls between some
  mobile networks won't connect. Call sessions are kept in memory (single server instance).

## In-app messages

Tap **Message** on a vehicle (from search or a scan) to open a private chat with its owner; the chat icon on Home opens
the inbox. Each thread is one person + one vehicle; both sides see only masked names and the plate, never numbers.
Messages arrive live over socket.io (works in Expo Go and on web). If the other person's app is closed they get one
bell notification per unread streak. Sending is limited to `MESSAGE_LIMIT_PER_MIN` (default 20) per user.
Run `npm run migrate` once to create the `conversations` / `messages` tables.

## Production notes
- `SMS_PROVIDER=twilio` + credentials; the server refuses to start in production with the console provider.
- Serve the API only over HTTPS (TLS terminator), set `TRUST_PROXY` and `CORS_ORIGINS`.
- OTPs are stored as HMAC-SHA256 (keyed with `OTP_PEPPER`), single use, 5 min TTL, 5 attempts, 30 s resend cooldown,
  5 requests/hour per number, plus per-IP limits.
- Future screens: add to `AppStack` in `app/src/navigation.tsx`; protect API routes with `requireAuth`.

## Admin website

Open `http://localhost:4100/admin/` (served by the API). It has **Analytics** (totals, daily sign-ups, eTag activations,
messages and calls for 7/30/90 days, users by city) and **Users** (search by name, email, mobile, city or plate; full
profile, vehicles + eTags, call usage, recent calls; block/unblock). Message contents are never shown.
Access: put admin emails in `ADMIN_EMAILS` in `server/.env` (comma-separated) and restart the API; sign in with the
normal email code. Everyone else gets "no admin access". API: `/api/admin/*` (checked server-side on every request).
