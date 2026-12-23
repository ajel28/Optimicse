# OptimiCSe mobile setup on Mac

The Expo project lives in `mobile/`. Keep the current web app and promo deployment running at their existing addresses.

## Run the iPhone Simulator preview

1. Open Xcode and confirm iOS is installed under **Xcode → Settings → Components**. Open **Xcode → Open Developer Tool → Device Hub** and boot an iPhone. This project uses Expo SDK 58 and Node 22.13 or later in the 22.x line.
2. Start an isolated copy of the existing Express API from Terminal. This starts on port 3001 so it can run alongside another web development server. It uses separate local data for the preview.

   ```sh
   cd ~/OptimiCSe
   mkdir -p mobile/.expo
   DATABASE_URL= DATABASE_SCHEMA= HOST=127.0.0.1 PORT=3001 DATA_FILE="$PWD/mobile/.expo/preview-data.json" node server/server.js
   ```

   You should see `OPTIMICSE running on port 3001 (file storage)`. If this is a fresh checkout, run `npm ci` from the repo root before starting Express. If the port is already taken, choose another port and set `EXPO_PUBLIC_API_URL` in `mobile/.env.local` to match.
3. In a second Terminal tab, start Metro and let Expo open the simulator.

   ```sh
   cd ~/OptimiCSe/mobile
   npm ci
   DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer npx expo start --localhost --ios
   ```

   Keep both tabs open. Expo Go should display **Train with intent.** Sign-in needs the development build described below. If Expo Go opens to its home screen, press **i** in Metro to reopen the project. If the bundle loads but the API is unavailable, check `http://127.0.0.1:3001/api/health` on the Mac. The expected response is `{"ok":true,"storage":"file"}`. The loopback address in this example works on the simulator. A physical iPhone needs an API address reachable from the phone.
4. Run `npx expo lint` and `npx tsc --noEmit` from `mobile/` before sharing changes.

## Connect a development Supabase project

Express remains the only app-facing API. Auth0 remains the identity provider. A newly provisioned Supabase project can host the existing PostgreSQL record format while we design the normalized tables and migration.

1. Open your **development** Supabase project. In **Connect**, copy the direct PostgreSQL connection string if your host supports the project’s networking, or use the **Session pooler** connection string for an IPv4-only host. Configure SSL with certificate validation for the chosen host.
2. In a private server environment, set `DATABASE_URL` to that string and `DATABASE_SCHEMA=optimicse_private`. Start Express with those values and a separate development port. Its startup creates the two existing storage tables in the dedicated schema and enables row-level security with no client access policies. Keep the schema out of the Supabase Data API exposed schemas. Use the schema-owning server connection for this initial adapter.
3. From the Mac, request the health endpoint. Expect `{"ok":true,"storage":"postgres"}`. Then set `EXPO_PUBLIC_API_URL` to the Express address in `mobile/.env.local` and restart Metro. Express continues to authorize sensitive data on its existing routes. Keep the database URL and password exclusively on the server.
4. Before migrating any user accounts, back up the old database and reconcile Auth0 subjects, teams and join codes, and each session’s visibility and team ID. A new schema starts empty. Keep the web deployment on its current database until the migration is tested and a cutover is approved.

See [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres).

## Enable native Auth0 sign-in and onboarding

1. In the existing OptimiCSe Auth0 tenant, create a separate application named **OptimiCSe Mobile Dev** of type **Native**. Use the database connection that provides email/password login for the existing app. Preserve the web application's settings and API audience. For this mobile client, register both the allowed callback URLs and allowed logout URLs below, substituting the tenant domain if necessary.

   ```text
   optimicse-auth://dev-q0ifv2kkqu2dra0z.us.auth0.com/ios/com.optimicse.mobile/callback
   optimicse-auth://dev-q0ifv2kkqu2dra0z.us.auth0.com/android/com.optimicse.mobile/callback
   ```

2. In `mobile/`, copy `.env.example` to `.env.local`. Set `EXPO_PUBLIC_AUTH0_CLIENT_ID` to the **Native** application’s Client ID. Leave the domain and audience set to the existing issuer and API. A native app is a public OAuth client. Do not copy an Auth0 client secret into Expo.
3. Build for iPhone Simulator. Use CocoaPods if requested by the local Expo build.

   ```sh
   cd ~/OptimiCSe/mobile
   DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer npx expo run:ios --device
   ```

   Rebuild with the same command whenever a native library is added. The current design uses Reanimated, Gesture Handler and Expo Haptics, so a development app built before them has to be rebuilt once.

   If changing the Auth0 domain or native callback scheme after a native project was generated, rerun `npx expo prebuild --platform ios`, then rebuild. For later JavaScript-only edits, use `npx expo start --dev-client --localhost` and select the local server in the OptimiCSe development app. Expo Go can preview the home screen while the native development app runs Auth0.
4. Configure the development Express instance with the Supabase connection and private schema as described above. Run it on port 3001 and verify `/api/health` returns `postgres`. Keep production data and connection details out of the mobile development server.
5. In the simulator, use two separate development identities. Sign in as a coach, pick a sport and minutes, and create a test team. Sign out, then sign in as a player and enter the coach’s join code. Confirm both accounts reopen to their own home and that the player sees the team name without the coach’s join code. Use test identities and fictional training data.

See [Auth0 native setup](https://developer.auth0.com/resources/guides/mobile/react-native/expo-authentication) and [Expo local development builds](https://docs.expo.dev/guides/local-app-development/).
