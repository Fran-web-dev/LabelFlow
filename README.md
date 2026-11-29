# LabelFlow

AI dataset management and annotation platform: **Raw Data → Dataset → Annotation → Review → Validation → Export**.

Upload images and text, annotate with bounding boxes, classifications and text spans, review work, track quality, and export
machine-readable datasets (JSON, JSONL, CSV) with immutable dataset versions.

## Stack

| Layer | Tech |
| --- | --- |
| Web | React 18, TypeScript, Vite, Tailwind, TanStack Query, Zustand, React Hook Form, Lucide |
| API | Node, Express, TypeScript, Zod, Swagger/OpenAPI |
| Data | PostgreSQL 16, Prisma |
| Storage | Local filesystem (dev) or any S3-compatible bucket |
| Tests | Vitest, Supertest, React Testing Library, Playwright |

```
apps/api        Express API, Prisma schema, migrations, seed
apps/web        React app
packages/shared Zod schemas, enums, RBAC permissions, geometry helpers (used by API and web)
```

## Quick start

Requirements: Node ≥ 20.19, pnpm ≥ 9, Docker (or any PostgreSQL 16).

```bash
pnpm install
pnpm db:up                                  # PostgreSQL in Docker on :5432
cp apps/api/.env.example apps/api/.env      # Windows: copy apps\api\.env.example apps\api\.env
pnpm db:migrate                             # apply migrations
pnpm db:seed                                # demo data (wipes the dev database)
pnpm dev                                    # API :4000 + web :5173
```

Open http://localhost:5173. API docs: http://localhost:4000/api/docs (OpenAPI JSON at `/api/openapi.json`).

### Demo accounts (password `labelflow123`)

| Email | Role |
| --- | --- |
| admin@labelflow.dev | Admin |
| pm@labelflow.dev | Project manager |
| annotator@labelflow.dev | Annotator |
| reviewer@labelflow.dev | Reviewer |

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | API and web in watch mode |
| `pnpm build` | Production build of all packages |
| `pnpm typecheck` / `pnpm lint` | Strict TypeScript checks |
| `pnpm test` | Shared, API (needs `TEST_DATABASE_URL`) and web unit tests |
| `pnpm test:e2e` | Playwright against a running API + freshly seeded DB (`pnpm db:reset`) |
| `pnpm db:reset` | Drop, migrate and reseed the dev database |

## Core concepts

- **Organizations** isolate all data. The client sends `X-Organization-Id`; the API always verifies membership and filters every query by `organizationId`.
- **Roles**: `ADMIN`, `PROJECT_MANAGER`, `ANNOTATOR`, `REVIEWER`. Permissions live in `packages/shared/src/permissions.ts` and are enforced by the API; the UI only hides what the API would reject.
- **Auth**: short-lived JWT access tokens plus rotating refresh tokens in an httpOnly cookie (`lf_refresh`). Refresh tokens are stored hashed; reusing a rotated token revokes the whole family.
- **Uploads**: JPG, PNG, WEBP, TXT, CSV, JSON, JSONL. Content is validated by file signature and parsing, not just extension. Size limit `MAX_UPLOAD_MB`.
- **Tasks**: `PENDING → IN_PROGRESS → SUBMITTED → APPROVED | REJECTED` (rejected tasks go back to the annotator). Editing requires a task lock (`TASK_LOCK_MINUTES`) so two people can't overwrite each other.
- **Annotations**: bounding boxes are stored normalized (0–1) relative to the image; text spans store exact `start`/`end` character offsets.
- **Analytics** are computed from the database. Approval rate reflects reviewer decisions, not model accuracy. Cohen's κ is reported as unavailable until items are labeled by more than one annotator.
- **Exports** (JSON, JSONL, CSV) can be limited to approved items and selected classes, and can be generated from a dataset version.

## Production notes

- Set strong `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, `NODE_ENV=production`, and `CORS_ORIGINS`/`APP_URL` to your web origin.
- Use `STORAGE_DRIVER=s3` with the `S3_*` variables for durable file storage.
- Run `pnpm db:deploy` (not `db:migrate`) during deploys.
- Serve `apps/web/dist` from a CDN or static host and proxy `/api` to the API.
