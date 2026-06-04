# EasyPOS

AI-powered Cloud-Based POS + Inventory + Accounting System.

**Stack:** Next.js (App Router) + MongoDB (Mongoose) + Tailwind CSS

## Setup

```bash
npm run install-all
```

Create `next-app/.env.local` based on `next-app/.env.example`:

```
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>/easypos
JWT_SECRET=change-me-in-production
DEFAULT_TENANT_SUBDOMAIN=default
```

## Development

```bash
npm run dev
```

## Build & Start

```bash
npm run build
npm start
```

## Deployment

- **Vercel** — project linked under `next-app/.vercel`. Set `MONGODB_URI` and `JWT_SECRET` in Vercel environment variables.
