# Crown Castle API

Use Node 24 and npm ci. Set MONGODB_URL, JWT_SECRET and JWT_EXPIRES_IN for this environment before starting with npm run dev. Set TRUST_PROXY to match the number of trusted proxies, or 0 for direct local access. Store mail, Spaces and AI credentials outside Git.

For a local preview without admin records, set `PREVIEW_MONGODB_URL` in the ignored `.env.local` to a running local database such as `mongodb://127.0.0.1:27017/crown_preview`. Run `npm run dev:local`. The API binds to loopback and uses the preview database for listings, inbox messages and dashboard database writes. It checks sign-in and active status against the users in the configured `MONGODB_URL` through a separate lookup connection without creating collections or indexes there. Use a read-only account for this connection when available. No admin credentials are copied into the preview. Restarting the preview invalidates its sessions.

The normal `npm start` and `npm run dev` commands still use `MONGODB_URL` for all data. Preview uploads use a local-preview folder in the configured object store. Preview cleanup skips original photos. Mail delivery still uses the configured mail server.

The browser posts to `/admin-api/auth/login` on Next.js. Next forwards the request to `NEXT_PUBLIC_API_URL/auth/login` and stores the session in an HttpOnly cookie. Set the frontend API root to `http://localhost:4200/api` when the backend runs locally on port 4200.

ADMIN_EMAILS is the shared destination for all enquiries. Subjects use [PK] or [UAE]. The inbox accepts market=PK or market=AE, or no filter to include older untagged leads.

## Verification

Run npm test for unit checks. Set CC_TEST_MONGO_PORT to the port of a disposable local mongod to also run integration and migration tests. These use unique database names on 127.0.0.1, remove only their own test databases and mock email.

## Existing records

Run node scripts/migrate-markets.js to preview without writes or index creation. Review the destination and currency conflicts before applying. After backing up, node scripts/migrate-markets.js --apply fills missing UAE markets, sets AED on eligible legacy projects, generates missing project slugs, and adds missing indexes. Projects with a conflicting currency retain their currency and market for review. Existing market memberships and slugs are preserved. The migration does not add listings or create admins.
