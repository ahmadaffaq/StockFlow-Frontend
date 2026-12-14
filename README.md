# StockFlow

StockFlow is a React and Vite frontend for inventory, sales, purchasing, seller, customer ledger, and financial reporting workflows. It communicates with a separate API service; this repository does not contain the backend or establish SaaS tenancy, authorization, billing, or data protection.

## Requirements

- Node.js 20 or later
- npm
- A compatible StockFlow API service for authenticated and data-backed workflows

## Local development

```bash
npm install
Copy-Item .env.example .env
npm run start
```

Vite serves the frontend at `http://localhost:3000`. The example environment points API requests to `http://localhost:5000/api`. Set `VITE_API_URL` in `.env` to the base URL of your API, including `/api` where applicable. If it is unset, the frontend requests the same-origin `/api` path; local Vite development proxies that path to `http://localhost:5000`.

Only public configuration belongs in `VITE_*` variables: Vite embeds these values in the client bundle. Never put credentials, signing keys, or private API secrets in frontend environment variables.

Cookie authentication uses `VITE_AUTH_SESSION_ENDPOINT=/api/auth/session` to restore the user after a page refresh. Configure the same variable in the production frontend build environment. The Axios client sends credentials; the API must allow the frontend origin with credentialed CORS.

## Scripts

- `npm run start` starts the Vite development server.
- `npm run build` creates the production bundle in `build/`.
- `npm run preview` serves the production bundle locally for inspection.
- `npm test` invokes the configured Vitest runner.

## Deployment

Build with `npm run build` and publish the `build/` directory to a static host. Configure the host to serve `index.html` for application routes. `vercel.json` contains the SPA rewrite and Vite build/output settings.

On Vercel, `vercel.json` also forwards `/api/*` to the backend deployment, so the browser talks to the API on the frontend's own address. Leave `VITE_API_URL` **unset** in production: if it points at the backend's own `*.vercel.app` address, the sign-in cookie becomes a third-party cookie, which iPhones and many Android browsers block ("No token, authorization denied" after a successful login). If the backend moves, update the `destination` in `vercel.json`.

The API must independently enforce authentication, role permissions, and tenant-level data access. Client-side route checks are only navigation behavior and are not security controls.

## Public SaaS readiness

This repository is the frontend portion of the product. Before offering it to public customers, verify or implement the following in the API and deployment environment:

- Tenant and organization model, onboarding, invitations, and strict tenant isolation on every read and write.
- Server-side authorization, secure session/token lifecycle, password reset, MFA policy, rate limiting, and audit logging.
- Production database backups and restore drills, migrations, monitoring, alerting, and incident response.
- Billing and subscription lifecycle, plan limits, usage metering, and account cancellation/data export.
- Privacy policy, terms, cookie/session disclosures, data retention/deletion, and applicable privacy and tax/accounting requirements.
- Production CORS and allowed-origin policy, HTTPS, security headers, dependency vulnerability review, and secret management.
- Automated coverage for authentication, permissions, tenant boundaries, accounting calculations, and critical inventory/sales flows.
- Accessibility, responsive behavior, browser compatibility, error handling, and customer support operations.

These items need product and backend decisions; a frontend code cleanup cannot certify them as complete.
