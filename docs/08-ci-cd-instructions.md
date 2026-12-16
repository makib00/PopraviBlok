# CI/CD and production setup (assignment 5)

## Automated checks

- `lint`: ESLint on React / TypeScript frontend.
- `build`: TypeScript and Vite; uploads the `frontend-dist` artifact.
- `test`: 16 frontend Vitest tests with V8 coverage, plus 6 backend SQL migration *static contract* tests. Static tests check SQL contents, not live permissions or Postgres behavior.
- `deploy`: only after successful lint/build/test on a push to main; reuses `frontend-dist` and publishes it to GitHub Pages without rebuilding.

## Required manual setup

1. Create a hosted **Supabase** project (the local Docker instance is not publicly available).
2. Apply the migrations in `supabase/migrations` in filename order to the hosted project. Validate schema and RLS before giving access to real users.
3. GitHub repository -> Settings -> Secrets and variables -> Actions -> New repository secret:
   - `VITE_SUPABASE_URL`: hosted project's API URL.
   - `VITE_SUPABASE_ANON_KEY`: hosted project's **public/publishable** key (NOT a service-role key).
4. In Supabase Auth URL configuration, allow the actual GitHub Pages URL and redirect URLs. This project uses hash routes (`/#/login`).
5. GitHub repository -> Settings -> Pages -> Source **GitHub Actions**. The first production deploy may require creating/authorizing an environment named `production`.
6. Configure Settings -> Environments -> `production` (and deployment protection if desired). Deploy action needs `pages: write` and `id-token: write`.
7. On main branch protection/rulesets require PR and these passing checks: `lint`, `build`, `test`. If these aren't selectable yet, run the workflow on a PR first.
8. Create a separate PR that intentionally fails lint/test, capture proof that the checks block merge, correct it, and record passing checks. Do not merge the intentionally broken revision.
9. Test hosted login, building application, memberships, issue workflow, and permission separation with actual hosted Supabase before declaring the deployment complete.

Expected Pages URL once enabled: `https://makib00.github.io/PopraviBlok/` (not confirmed live).

## Important constraints

- This is a **frontend-only** GitHub Pages deployment. Backend and PostgreSQL are hosted by Supabase and **cannot** be deployed by this workflow alone.
- Never commit `frontend/.env.local`, passwords, or Supabase service-role key.
- `VITE_` variables are included in browser bundles: only use public/publishable credentials.
- The current frontend tests cover labels and pagination. The backend tests are static migration checks, not SQL integration tests. A full production validation still requires testing hosted auth, RLS, database functions and transitions.
- Check the 11 npm audit findings separately before production use.
