> **Beta:** this repo is considered beta and should not be used in production.

# silverstripe-restful-framework-client

Client runtime for apps talking to a [silverstripe-restful-framework](https://github.com/brad-tipper/silverstripe-restful-framework) API. Opinionated: server state is **TanStack Query** (a required peer dependency) on top of a hey-api generated SDK.

- `SessionStore` - persists the access/refresh token pair; single-flight refresh (the server rotates refresh tokens).
- `configureApiClient` - points a generated hey-api client at the API, adds the bearer token, refreshes once on a 401.
- `unwrap` / `ApiError` - turns an SDK result into data or a typed problem+json error (`error.code`, `error.fieldError('password')`).
- `createApiQueryClient` - the fleet's `QueryClient` defaults (5 minute staleTime, no focus refetch, never retries a 4xx `ApiError`); pass overrides for offline-first apps.
- `createDefaultStorage` - expo-secure-store on devices, localStorage on web.
- `openapi-ts` preset - the shared hey-api config: `defineConfig(appOpenApiConfig({ input: "../x-api/openapi.json" }))`.
- `e2e` - Playwright helpers: `seedUsers`, `waitForEmail` (Mailpit), `totpCode`.

Notifications (for an API on silverstripe-restful-framework 0.3.2 or later):

- `./notifications` - `createNotificationHooks(api)` for the in-app panel (paging, optimistic read and dismiss), plus `isInAppPath`, `notificationAge` and `badgeLabel`.
- `./push` - `createPushController` turns push on and off for a device; `usePushLifecycle` registers on sign-in, releases on sign-out and reports taps; `usePushSetting` backs the switch in the panel. The app passes in `expo-notifications`, and `null` on web. Nothing prompts for permission except `enable()`.

Installed app versions (for an API on silverstripe-restful-framework 0.3.11 or later):

- `./installs` - `createInstallReporter` sends this device's version, build and update to the API, and `useAppInstallReport` runs it on sign-in and on each return to the foreground. The app passes in `react-native-device-info` (a native dependency) and `expo-updates`, and `null` for the device on web.

Ticket, contact and feedback hooks live in [service-desk-client](https://github.com/brad-tipper/service-desk-client).

The generated SDK lives in each app (`src/api/generated`) and is committed.

Install (public repo, pin a tag):

    npm i @tanstack/react-query github:brad-tipper/silverstripe-restful-framework-client#v0.1.1
