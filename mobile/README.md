# Jafar staff mobile app (Phase 1)

Staff-only companion app (Administrators, Branch Managers, Quran Teachers), talking
directly to the same Spring Boot backend as the website via a separate Bearer-token
login (`POST /api/auth/mobile-login`) - the website's session-cookie login is untouched.

**Phase 1 scope**: sign in, land on a dashboard screen that proves the pipeline works
end to end. The full feature set (Students, Teachers, Attendance, Reports,
Notifications, Branches, Users) is a later phase, not this one.

## Running it

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go on your phone, or press `w` for a web preview (useful for
a quick check, but `expo-secure-store` has no real web implementation - the web preview
falls back to `localStorage` for the token, which is not how the real app behaves on
iOS/Android).

## Pointing at a different backend

Defaults to `https://api.jaiferutoyar.com`. To point at a local dev backend instead,
create `mobile/.env.local` (gitignored):

```
EXPO_PUBLIC_API_BASE_URL=http://<your-dev-machine-ip>:8080
```

Use your machine's LAN IP, not `localhost` - on a physical device or the Expo Go app,
`localhost` refers to the device itself, not your computer.
