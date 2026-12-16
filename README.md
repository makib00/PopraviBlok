# PopraviBlok

Spletna aplikacija za prijavo, obravnavo in sledenje teÅ¾avam v veÄstanovanjskih blokih (pokvarjena luÄ, puÅ¡Äanje, okvara dvigala ...). Stanovalci teÅ¾ave prijavijo, upravnik jim doloÄi prioriteto in jih dodeli serviserju, serviser jih odpravi, stanovalec pa odpravo potrdi. Vsaka sprememba se zapiÅ¡e v zgodovino, zato je vedno jasno, kdo je kaj naredil in kdaj.

Projekt je nastal kot naloga pri predmetu na fakulteti.

## UporabniÅ¡ke vloge
Stanovalec, upravnik, serviser in administrator. Vloge so vezane na Älanstvo v bloku.

## Tehnologije
| PodroÄje | Tehnologija |
|---|---|
| Frontend | React, Vite, TypeScript, React Router, supabase-js |
| Backend | Supabase (REST API, Postgres funkcije, RLS politike) |
| Podatkovna baza | PostgreSQL (Supabase) |
| Avtentikacija | Supabase Auth |
| E-poÅ¡tna obvestila | Resend (Supabase Edge Function) |
| Lokalni razvoj | Docker, Supabase CLI |

## Dokumentacija
| Dokument | Vsebina |
|---|---|
| [01 â€“ Zasnova reÅ¡itve](docs/01-zasnova-resitve.md) | Ideja, problem, uporabniki, delovanje |
| [02 â€“ Funkcionalnosti in obseg](docs/02-funkcionalnosti-in-obseg.md) | Vloge, funkcionalnosti, nadgradnje, out of scope |
| [03 â€“ Podatkovni model](docs/03-podatkovni-model.md) | Entitete, povezave, polja |
| [04 â€“ Arhitektura in tehnoloÅ¡ki sklad](docs/04-arhitektura-in-tehnoloski-sklad.md) | Arhitektura, lokalni zagon, sklad |
| [05 â€“ UporabniÅ¡ke zgodbe](docs/05-uporabniske-zgodbe.md) | Zgodbe z acceptance criteria |
| [05 â€“ Wireframes](docs/05-wireframes.md) | Osnutki zaslonov |
| [Arhitekturne odloÄitve (ADR)](docs/adr/) | Utemeljitve kljuÄnih odloÄitev |


## Lokalni zagon
```bash
npm install
npx supabase start
npx supabase db reset
cp frontend/.env.example frontend/.env.local   # vnesi VITE_SUPABASE_URL in ANON_KEY iz `npx supabase status`
cd frontend && npm install && npm run dev      # http://localhost:5173
```
### Zahteve
- Node.js 20+
- Docker (zagnan)
- Git

### Administrator
Registriraj se v aplikaciji, v Supabase Studiu (http://localhost:54323) nastavi `profiles.is_admin = true`.

### Struktura
`/frontend`, `/supabase` (migracije, seed, config), `/docs`

### Delovni proces
GitHub Project (Board): To Do â†’ Doing â†’ Done: <povezava>
## CI/CD (naloga 5)

[![CI/CD](https://github.com/makib00/PopraviBlok/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/makib00/PopraviBlok/actions/workflows/ci-cd.yml)

Workflow: lint (ESLint), build (TypeScript + Vite + artifact), test (Vitest with coverage and static SQL contract tests), deploy (GitHub Pages, only on main after all checks pass; deploy reuses build artifact). Production deploy is **not configured** until GitHub Actions secrets, hosted Supabase and Pages are set up.

Deployment URL (expected after configuration, **not yet verified**): https://makib00.github.io/PopraviBlok/

Setup instructions and limitations: [docs/08-ci-cd-instructions.md](docs/08-ci-cd-instructions.md).
