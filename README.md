# Carping – Phase 1 (Mobile OTP login)

- `server/` – Express + Postgres API (`/api/auth/request-otp`, `/verify-otp`, `/resend-otp`, `/me`)
- `app/` – Expo (React Native, TypeScript) client

## Run
```bash
cd server
docker compose up -d                 # isolated Postgres on :5433 (db carping_auth)
cp .env.example .env                 # then set JWT_SECRET and OTP_PEPPER to random values
npm install && npm run migrate
npm run seed:user -- +91XXXXXXXXXX   # register a mobile number (no numbers are hard-coded)
npm run dev                          # dev SMS provider prints the OTP in the server console
npm test                             # needs the DB; refuses to run unless DB name is carping_auth*

cd ../app
cp .env.example .env                 # EXPO_PUBLIC_API_URL: LAN IP for a physical device
npm install && npx expo start
```

## Production notes
- `SMS_PROVIDER=twilio` + credentials; the server refuses to start in production with the console provider.
- Serve the API only over HTTPS (TLS terminator), set `TRUST_PROXY` and `CORS_ORIGINS`.
- OTPs are stored as HMAC-SHA256 (keyed with `OTP_PEPPER`), single use, 5 min TTL, 5 attempts, 30 s resend cooldown,
  5 requests/hour per number, plus per-IP limits.
- Future screens: add to `AppStack` in `app/src/navigation.tsx`; protect API routes with `requireAuth`.
