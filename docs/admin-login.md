# Admin login

Open `/login` (or click the existing cloud-status button while signed out). Sign in with the existing Supabase Auth account and its application password; a Google account password is not automatically the application's password. Admin permission is read from server-controlled `app_metadata.healthcare_role`, never from the email address or a browser flag.

After login, click the patient-load button to open the unchanged main page. The existing sync calls `/api/session` and `/api/patients` using the secure HttpOnly cookie and displays source errors if Sheets is unavailable. No patient records are downloaded on the login page. Sign out at `/login`. Expired sessions require another login; refresh tokens and passwords are not stored in the browser.

The admin-only login option is enforced before setting a cookie. Existing authorized clinician/viewer API access and village scopes remain unchanged. No public registration, new password, account role or schema is created by this change.

Verification: automated tests use synthetic accounts and cover admin-only denial, secure cookie, login/logout, explicit navigation and expired sessions. A live account and configured Google bridge are required to confirm production patient loading. Browser rendering verification could not run in this environment because the Playwright browser binary is unavailable.

## Admin display and controls

After the first successful admin sync, names, addresses and available photos are shown by default. The header has a logout button, and the masking control reports whether masking is on. Masking and session expiry also hide the patient location actions. Group switches now reflect all/none correctly; Show all resets search and filters.

The patient detail includes coordinates and explicit Google Maps, directions and Street View links for valid source coordinates. Links contain coordinates only and open after a user click; no API key is needed. Google coverage is not guaranteed. Private Drive images may still require file access; thumbnail URLs do not change sharing permissions.

The house directory can show a Street View image next to the selected house for administrators. Configure `GOOGLE_STREET_VIEW_API_KEY` on the server with a key restricted to the Street View Static API in a project with billing enabled. The server sends only the selected coordinates to Google; it does not cache images. Without usable Street View imagery or configuration, the directory uses the existing Google Sheets photo link, when present and masking is off. The external Street View link remains available independently of the key.

For the Sheets fallback, the server fetches the Drive thumbnail without changing file permissions or forwarding the user's credentials. A local face detector supplies the regions to blur, and only the processed preview is returned. If there are no detections or Drive does not provide an accessible thumbnail, the directory does not show the original. Automatic detection can miss faces; this is not a guarantee of anonymization.
