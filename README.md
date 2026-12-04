<div align="center">
  <img src="apps/web/public/labelflow-cover.svg" alt="LabelFlow — from raw data to training-ready datasets" width="100%" />

  <p><strong>Prepare better data for machine learning.</strong></p>
  <p>Upload, label, review, and export image and text datasets with your team.</p>

  <p>
    <a href="#getting-started">Get started</a> ·
    <a href="#what-you-can-do">Features</a> ·
    <a href="#training-exports">Training exports</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
    <img src="https://img.shields.io/badge/PyTorch-ready-EE4C2C?logo=pytorch&logoColor=white" alt="PyTorch exports" />
  </p>
</div>

---

LabelFlow is an open-source workspace for turning raw images and text into reviewed, versioned datasets. Organize projects, annotate examples, review labels with your team, and export data for downstream machine-learning workflows.

**Upload → Annotate → Review → Approve → Export**

## What you can do

- **Manage datasets** for image and text classification, object detection, and text-span labeling.
- **Label with context** using normalized bounding boxes, categories, and exact text spans.
- **Coordinate teams** with organization workspaces, role-based access, assigned tasks, and edit locks.
- **Review before training** with approval workflows and dataset quality analytics.
- **Keep releases reproducible** with immutable dataset versions and exports based on approved items.
- **Use the data elsewhere** with JSON, JSONL, CSV, YOLO, and PyTorch COCO exports.

## Getting started

### Requirements

- Node.js `>=20.19`
- pnpm `>=9`
- Docker, or PostgreSQL 16

### Run locally

```bash
pnpm install
pnpm db:up
cp apps/api/.env.example apps/api/.env
pnpm db:migrate
pnpm db:seed
pnpm dev
```

On Windows PowerShell, copy the environment file with:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
```

Open the app at [http://localhost:5173](http://localhost:5173). The API runs on port `4000`; interactive API documentation is at [http://localhost:4000/api/docs](http://localhost:4000/api/docs).

> `pnpm db:seed` resets the development database and loads sample data. Do not use it with a database that contains data you need to keep.

### Sample data

The seed command loads a demo workspace with sample datasets and team roles. See `apps/api/prisma/seed.ts` for local development account setup.

## Training exports

For object detection, export approved annotations as **YOLO** or **PyTorch COCO**. The export includes images, labels, and train/validation splits. A TorchVision Faster R-CNN example is available at [`scripts/train-torchvision-detection.py`](scripts/train-torchvision-detection.py).

```bash
python scripts/train-torchvision-detection.py --data path/to/extracted-dataset --epochs 5
```

The included `cars` sample has only four images. It demonstrates the export and training flow, but it is too small to train a useful model or evaluate model quality. Install a PyTorch build suited to your machine using the [official PyTorch selector](https://pytorch.org/get-started/locally/).

## How the project is organized

| Path | Contents |
| --- | --- |
| `apps/web` | React application |
| `apps/api` | Express API, Prisma schema, migrations, and seed data |
| `packages/shared` | Shared validation schemas, permissions, enums, and geometry helpers |
| `scripts` | Training and data utilities |

### Stack

React 18, TypeScript, Vite, Tailwind, TanStack Query, Zustand, Express, Zod, PostgreSQL, and Prisma.

## Security and data isolation

Every API request is authenticated and scoped to a selected organization. The API verifies active membership and applies organization filters to tenant data. Roles (`ADMIN`, `PROJECT_MANAGER`, `ANNOTATOR`, and `REVIEWER`) determine which actions each member can perform.

## Useful commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Run the API and web app in watch mode |
| `pnpm build` | Build all workspace packages |
| `pnpm typecheck` | Run TypeScript checks |
| `pnpm test` | Run unit and API tests |
| `pnpm test:e2e` | Run Playwright end-to-end tests |
| `pnpm db:reset` | Recreate and reseed the development database |

## Production notes

- Set strong `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values.
- Set `NODE_ENV=production`, `APP_URL`, and `CORS_ORIGINS` for your deployment.
- Configure `STORAGE_DRIVER=s3` and the `S3_*` variables for durable object storage.
- Apply production migrations with `pnpm db:deploy`.
- Serve `apps/web/dist` from your web host and route `/api` requests to the API service.

