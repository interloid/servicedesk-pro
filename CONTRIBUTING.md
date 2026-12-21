# Contributing

Thanks for helping with ServiceDesk. This guide covers how to propose a change and what a pull request needs before it can merge. The [README](README.md) is the full developer guide: read its [Read this first](README.md#read-this-first) section before you write any code.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- **Licence.** This repository is not open source. See [LICENSE](LICENSE). Outside contributions need prior written permission from Interloid. By opening a pull request, you agree that Interloid may use, change and distribute your contribution under the project's licence.
- **Security issues.** Don't open a public issue for a vulnerability. Report it privately to the maintainers. Security findings are tracked in [docs/security/security-remediation-tracker.md](docs/security/security-remediation-tracker.md).
- **Real data.** Never put customer, tenant or user data, secrets, or keys in issues, pull requests, screenshots, test fixtures or commits.

## Set up

Follow [Local setup](README.md#local-setup) in the README. In short:

```bash
nvm use                       # Node 24, npm 11
npm install
cp .env.example .env.local    # Then add the keys from `supabase start`
supabase start
npm run dev
```

Check `.env.local` before you run seed scripts or write data. If it holds hosted project keys, you will change that project.

## Workflow

The project is trunk-based. `main` is always deployable, and every merge to it deploys to the development environment.

1. Branch from `main` with a short, descriptive name: `feat/…`, `fix/…`, `docs/…`, `test/…`, `chore/…` or `perf/…`.
2. Keep each pull request to one change. Split unrelated work into separate pull requests.
3. Open the pull request against `main`. It merges once CI passes and a maintainer approves it.

### Commit messages

Use the [Conventional Commits](https://www.conventionalcommits.org) style, as in the existing history:

```text
feat: add priority and SLA compliance to home
fix(billing): keep the renewal date after a failed payment
test(e2e): cover platform roles and in-person view routes
```

Write the subject in the imperative mood and describe what changes for the user or developer.

### Pre-commit hook

Husky runs `npm run format` across the whole repository, then `npm test`, on every commit. Check `git status` afterwards for formatting changes to files you didn't touch, and leave them out of your commit unless they belong to it.

## Making changes

Follow the [coding conventions](README.md#coding-conventions) and [UI rules](README.md#ui-rules) in the README. The points reviewers check most often:

- **Next.js.** This project uses Next.js 16, which has breaking changes from older releases. Read the relevant guide in `node_modules/next/dist/docs/` before changing framework code. Request handling lives in `src/proxy.ts`.
- **Feature modules.** Keep feature code in its module, and keep route files in `src/app/` thin.
- **Server Actions.** Validate input again on the server. Client validation is only for convenience.
- **Server-only code.** Import it with `import "server-only"`, and read environment variables through `src/config/`, not `process.env`.
- **Service role client.** `src/lib/supabase/admin.ts` bypasses RLS. Scope every query to the correct tenant yourself, and never use it in browser code.
- **Imports.** Use the `@/` alias.

### Database changes

- Never edit an applied migration. Add a new one in `supabase/migrations/`, and update the matching file in `supabase/schemas/`.
- Every new tenant table needs row-level security policies, and tests for them. Follow the [new table checklist](README.md#new-table-checklist).
- Add authorization cases to `supabase/tests/authz/cases/` for new policies, functions with elevated rights, and storage rules.

### Edge Functions

- Keep `verify_jwt = true` on scheduled functions. `paypal-webhook` is the only exception.
- Follow [Add an Edge Function](README.md#add-an-edge-function) in the README.

### Environment variables

Follow [Add an environment variable](README.md#add-an-environment-variable): add it to `.env.example`, to `src/config/`, and to the deployment setup in [docs/deployment.md](docs/deployment.md).

## Testing

Run these before you open a pull request:

```bash
npm run lint
npm run format:check
npx tsc --noEmit
npm test
npm run build
```

Run the suites that match your change:

| Change                                    | Also run                                     |
| ----------------------------------------- | -------------------------------------------- |
| Migrations, RLS policies, grants, storage | `npm run test:authz`                         |
| User flows, pages, routing or roles       | `npm run e2e:stack`, then `npm run test:e2e` |
| Visible UI                                | `npm run test:visual`                        |
| Portal chatbot prompts or tools           | `npm run eval:ai`                            |
| Queries on busy pages                     | `npm run test:load -- smoke`                 |

Add or update tests with your change. The [Testing](README.md#testing) section explains each suite and how to write end-to-end tests.

CI runs lint, formatting, type checks, unit tests, the production build, the authorization suite, a dependency and secret scan, and the end-to-end tests. All of them must pass.

## Pull requests

In the description, include:

- What changed and why, with a link to the issue if there is one
- How you tested it
- Screenshots or a short recording for UI changes
- Any migration, new environment variable, new secret, or manual deploy step

Update the docs in the same pull request when behaviour changes: the README, `docs/deployment.md`, the [demo script](docs/demo-script.md), or the security docs.

## Dependencies

Dependabot opens grouped pull requests for minor and patch updates each week, and a separate one for each major update. When you add a dependency yourself, explain why in the pull request. `npm run audit` must report no high or critical advisories in production dependencies.
