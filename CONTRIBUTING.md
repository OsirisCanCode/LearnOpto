# Contributing to LearnOpto

Thank you for your interest in contributing to LearnOpto. Whether you are fixing a bug, improving link verification, adding test coverage, or refining accessibility, contributions are welcome.

By participating in this project, you agree to abide by the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to contribute

- **Report bugs** using the [bug report issue template](.github/ISSUE_TEMPLATE/bug_report.yml).
- **Propose improvements or features** using the [feature request template](.github/ISSUE_TEMPLATE/feature_request.yml).
- **Improve code & tests** — especially link verification (`backend/src/services/linkCheck.ts`), AI resource parsing (`backend/src/services/aiResources.ts`), recommendations (`backend/src/services/recommendationEngine.ts`), and frontend accessibility or UX.
- **Report security vulnerabilities privately** by following [SECURITY.md](SECURITY.md) rather than opening a public issue.

## Local development setup

### Prerequisites

- **Node.js 24** (matches [CI](.github/workflows/ci.yml))
- A **PostgreSQL** database (local Postgres or a [Neon](https://neon.tech/) dev branch)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/)
- Google and/or GitHub OAuth app credentials (only needed if testing sign-in locally; public routes like `/sample` work without sign-in)

### 1. Fork and clone

```bash
git clone https://github.com/<your-username>/LearnOpto.git
cd LearnOpto
```

### 2. Install dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 3. Configure environment variables

Copy the example environment file and fill in your local values (each variable is documented inline):

```bash
cp backend/.dev.vars.example backend/.dev.vars
```

- `DATABASE_URL`: A Neon dev branch pooled connection string or a local Postgres URL such as `postgresql://postgres@localhost:5432/learnopto` (`localhost` URLs automatically use `node-postgres`).
- `JWT_SECRET`: Any random string of 32+ characters.
- `GEMINI_API_KEYS`: One or more Gemini API keys (comma-separated).
- `AUTH_COOKIE_DOMAIN`: Leave empty locally so session cookies stay on `localhost`.

### 4. Apply migrations and start dev servers

```bash
cd backend && npx prisma migrate deploy && npm run dev     # API on http://localhost:8787
```

In a second terminal:

```bash
cd frontend && npm run dev                                 # App on http://localhost:8080
```

For production Cloudflare Workers deployment details, see [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md).

## Running checks

Run the same checks that CI runs before opening a pull request:

```bash
# Backend: Prisma generate, TypeScript type-check, and Node test runner
npm --prefix backend run build && npm --prefix backend test

# Frontend: TypeScript type-check, ESLint, and production build
(cd frontend && npx tsc --noEmit -p tsconfig.app.json && npm run lint && npm run build)
```

## Project structure

- `frontend/` — React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack React Query, and SEO snapshot scripts (`frontend/scripts/`).
- `backend/` — Express API on Cloudflare Workers (`nodejs_compat`), Prisma 7 schema & migrations (`backend/prisma/`), services (`backend/src/services/`), and unit tests (`backend/test/*.test.ts`).
- `docs/` — Deployment guide and README screenshots.
- `.github/` — CI workflow and issue/PR templates.

## Pull request guidelines

1. Create a focused branch from `main` (`git checkout -b fix/short-description`).
2. Keep changes scoped to one problem or improvement.
3. Add or update unit tests in `backend/test/*.test.ts` when changing backend behavior.
4. Make sure all backend and frontend CI checks pass locally.
5. Do not commit secrets, `.dev.vars`, or unrelated build/editor artifacts.
6. Open a pull request against `main` using the [PR template](.github/PULL_REQUEST_TEMPLATE.md).

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
