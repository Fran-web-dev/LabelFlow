# LabelFlow

Turn raw data into training-ready datasets. LabelFlow gives teams one place to organize image and text data, annotate with bounding boxes, categories, and text spans, review labels, and track dataset quality. Keep approved work versioned and export it as JSON, JSONL, or CSV—or, for object-detection projects, as YOLO and PyTorch COCO packages. Follow a clear path from upload to reviewed, reusable data, so your team can spend less time preparing datasets and more time building machine-learning models.

**Raw Data → Dataset → Annotation → Review → Validation → Export**

Upload images and text, annotate with bounding boxes, classifications and text spans, review work, track quality, and export
machine-readable datasets (JSON, JSONL, CSV) with immutable dataset versions. Approved image datasets can also be exported as YOLO or PyTorch COCO training packages.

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
pnpm db:up                                  # PostgreSQL in Docker on :15432 (avoids the default local PostgreSQL port)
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
- **Exports** (JSON, JSONL, CSV, YOLO, PyTorch COCO) can be limited to approved items and selected classes, and can be generated from a dataset version.
- **Training data**: YOLO and PyTorch exports include approved images, annotations, and train/validation splits. A portable TorchVision Faster R-CNN fine-tuning example is in `scripts/train-torchvision-detection.py`.

### PyTorch MVP flow

1. Create an image object-detection dataset, upload images, and add its classes.
2. Create annotation tasks. Annotate each image and have a reviewer approve the results.
3. In the dataset's **Export** tab, choose **PyTorch COCO** and download the ZIP.
4. Extract it, install a compatible PyTorch/TorchVision build and Pillow, then run from the project root:

   ```bash
   python scripts/train-torchvision-detection.py --data path/to/extracted-dataset --epochs 5
   ```

The sample `cars` dataset has only four images. It can check the pipeline, but it is too small to produce a useful model or meaningful validation results. See the [official PyTorch installation selector](https://pytorch.org/get-started/locally/) to choose the right build for the computer's CPU or GPU.

## Production notes

- Set strong `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, `NODE_ENV=production`, and `CORS_ORIGINS`/`APP_URL` to your web origin.
- Use `STORAGE_DRIVER=s3` with the `S3_*` variables for durable file storage.
- Run `pnpm db:deploy` (not `db:migrate`) during deploys.
- Serve `apps/web/dist` from a CDN or static host and proxy `/api` to the API.
