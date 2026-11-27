# CYNDENTÉ

Elite Dental Sourcing Network. Independent mobile application and backend.

The revised 31-page design edition governs conflicts with the earlier edition. Use the [startup master instructions](production/startup-locked.md) and the [dedicated backend runbook](production/backend.md) for release. Production access and payments depend on verified deployment. No shared STAARWAARDD infrastructure or credentials.

Run `npm ci`, `npm run check`, and `npm test` for local verification. To run the browser end-to-end test, export the web bundle with `EXPO_PUBLIC_CYNDENTE_API_URL=https://cyndente.test npx expo export --clear --platform web`, install Playwright Chromium or set `CYNDENTE_CHROMIUM` to a local Chromium executable, and run `npm run test:web`. The browser test uses in-process PostgreSQL and a captured mail adapter. Set `CYNDENTE_TEST_DATABASE_URL` to a loopback PostgreSQL URL for a dedicated empty `cyndente_test` database to exercise the same tests with the PostgreSQL server driver.
