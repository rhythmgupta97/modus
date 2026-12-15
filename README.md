# HabitForge

## Build the Android app
1. Open the Actions tab and run **Build APK**.
2. Download the `HabitForge-apk` artifact, unzip it, and install `app-debug.apk`.
3. Allow notifications when prompted.

## Enable login and the community feed
The community features use Firebase Authentication and Cloud Firestore. Configure a Firebase project before building:

1. Register an Android app with package ID `com.rhythm.habitforge` and a web app in Firebase Console. Copy the web app settings into `www/firebase-config.js`. These web settings are public; never put service-account keys or private credentials in the client.
2. In Firebase Authentication, enable Google, Email/Password, and Phone providers. Add the auth domain to authorized domains. Phone authentication may require billing.
3. For Android Google/phone sign-in, add the app's SHA-1 fingerprint in Firebase project settings and download the resulting `google-services.json`. Add its base64-encoded contents as the GitHub Actions secret `GOOGLE_SERVICES_JSON_BASE64`. The build workflow configures the native Google sign-in dependency.
4. Create a Cloud Firestore database and publish the repository's `firestore.rules`.
5. Build and install the app. Signed-in users can share habits, ideas, and achievements to the feed and like or unlike posts.

The browser build uses Firebase web sign-in; the Android build uses native Google and phone verification, then syncs credentials with the Firebase web SDK for Firestore access.

## Support and diagnostics
The Support button opens an email to `rhythmgupta97@gmail.com`. It can include up to 3 screenshots (5 MB each, 10 MB total) and a session-only diagnostic log. If the device supports file sharing, select an email app from the share sheet. Otherwise, the mail composer opens with the diagnostics in the message body; screenshots must be attached manually. Diagnostic logs are kept in memory for the current session, redact common token/contact patterns, and are shared only after the user submits a support request.
