# Account, map and mobile update — 2026-11-14

The live services demo is **https://achareh.kmoeini.ir**, not the resume site at the root domain. Its existing location is `/opt/kmoeini-achareh`, systemd unit `kmoeini-achareh`, Node runtime `node/bin/node`, loopback port 8603. Keep its `.env`, `data/`, runtime, systemd unit and Nginx settings in place. Do not replace the root-domain resume or touch other application services.

## Accounts

Customers register with name, Iranian mobile number and a 10–128 character password. Persian and Arabic mobile digits are normalized. This is password login, not SMS verification: no OTP provider is configured, and the mobile number is not represented as verified. Forgotten-password recovery is not offered; signed-in customers can change their password using their current password.

Passwords use salted asynchronous scrypt (N=32768, r=8, p=1). Sessions are opaque, hashed in the database, expire after 30 days and use HttpOnly/SameSite=Lax cookies, plus Secure/host-only scope in production. Login rotates the current session; password changes revoke earlier sessions. Failed logins and registration are rate limited. No password or session token is persisted in browser storage.

New bookings and payment initiation require an authenticated account on the server. Orders attach to a user, so logging in on another browser restores access. Credentials for a different account cannot read an order, including with a stale order token. Existing guest bookings are retained. A customer who still has the original guest browser session can claim those orders when registering/signing in. Unrelated old orders are never assigned merely by matching an unverified phone number.

## Addresses and map

The initial map implementation below has been superseded by the [shared address and coverage update](LOCATION-EXPERIENCE.md): the header, account and checkout now share a mobile map dialog, vector tiles with raster fallback, editable reverse-geocoded suggestions and persistent account defaults.

Checkout uses a separately lazy-loaded Leaflet map and standard OpenStreetMap tiles. The customer moves the map under a fixed entrance pin and explicitly confirms the coordinates. Moving the map invalidates the earlier confirmation. Keyboard panning, zoom buttons, manual selection and optional browser geolocation are supported. Geolocation requires the customer's browser permission; the application permits it only for its own origin.

Coordinates, selected city, street address and plaque are required. Unit and a ten-digit postal code are optional. Coordinates must be finite and within the selected city's approximate service bounds. An invalid/missing point or plaque is rejected by the API even if browser validation is bypassed. The order stores structured coordinates and address fields; account owners can optionally save up to ten addresses and delete their own saved addresses.

Tiles are loaded directly over HTTPS with visible OpenStreetMap attribution and an origin-only cross-origin referrer policy. No tile prefetch, bulk download or address geocoding service is used. The tile provider sees tile requests for the viewed area; this is disclosed in the privacy text. Availability follows the provider's best-effort policy. For high-volume traffic, choose a suitable contracted tile provider before scaling.

The map and account routes are not used for SEO indexing. Public service-page SSR remains intact.

## Mobile changes

The header is rearranged for narrow viewports; the bottom navigation includes account access. Form text inputs use 16px text on mobile, with larger controls, date choices and action buttons. Address fields wrap into a compact grid, long order addresses wrap, and the map observes its container size after viewport changes. Reservation cost is repeated before the payment action on mobile. Safe-area spacing keeps actions above the bottom navigation.

## Deployment and rollback

Prepare and test a release locally, then upload its source/built assets into a staging subdirectory of `/opt/kmoeini-achareh`. Install its production dependencies there using the already-installed Node runtime. Before switching, stop only `kmoeini-achareh`, take a SQLite backup and preserve the old application directories in a private backup inside this application's directory. Replace only application code/assets/dependencies and restart the same unit. Keep `.env`, `data/`, `node/`, Nginx and service definitions unchanged. On failed health checks, stop this unit, restore the saved application/database, then start it again.

After deployment check account-page HTML, a signed-out booking rejection, registration/login/logout, saved-address isolation, account-bound booking and public asset responses. Verify the existing root-domain page and neighboring service PIDs/config checksums did not change. Test with fictional details; remove only the test records created by the release check, identified by their exact generated IDs.

Automated tests cover API authentication, password/session handling, cross-account access, location/plaque validation, order persistence, legacy migration, payment verification, account forms and Leaflet coordinate confirmation/keyboard movement. Component tests are not a real-device visual review. Real browser visual QA depends on browser availability in the execution environment.

## Deployment receipt

Release `account-map-20261114-r1` was installed in place on `achareh.kmoeini.ir`. Backup: `/opt/kmoeini-achareh/.deploy-backups/account-map-20261114-r1`. Only the `kmoeini-achareh` unit was restarted. Checksums of the deployment environment, service definition and shared Nginx site configuration remained unchanged. The root-domain resume HTML and nginx/neighbor-service PIDs also remained unchanged.

28 automated tests passed (14 API, 11 component/Leaflet, 3 production SSR), together with the production build, dependency audit and actual Zarinpal sandbox smoke check. Live HTTPS checks covered secure account cookies, registration/login from another browser session, authenticated orders, map/plaque validation, address-book actions, cancellation and logout. Only the generated verification account and its records were removed afterward. A real browser was not available in the execution environment for visual mobile QA.
