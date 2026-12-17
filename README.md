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

## Agentno programiranje

Projekt je pripravljen za delo s kodirnim agentom **Claude Code** (Anthropic). Agent bere navodila
projekta, uporablja projektne skille in MCP strežnik, funkcionalnosti pa razvija po specifikacijah v `docs/specs/`.

### Zagon Claude Code
- **CLI:** v korenu repozitorija zaženi `claude` (namestitev: `npm install -g @anthropic-ai/claude-code`).
- **VS Code:** razširitev *Claude Code*, nato odpri mapo repozitorija in začni novo sejo.
- Ob prvem zagonu odobri projektna MCP strežnika `playwright` in `popraviblok-dev` iz `.mcp.json`
  (slednjega pred tem zgradi: `cd mcp-server && npm ci && npm run build`).

### Navodila za agenta
| Datoteka | Namen |
|---|---|
| [AGENTS.md](AGENTS.md) | Glavna navodila: namestitev, ukazi (lint/build/test), struktura, konvencije, obvezni testi in operacije, ki zahtevajo izrecno odobritev (migracije, produkcijska baza, skrivnosti, GitHub workflowi, odvisnosti, commit/push). |
| [CLAUDE.md](CLAUDE.md) | Vsebuje samo `@AGENTS.md`, da Claude Code naloži ista navodila. |

### Skilli (`.claude/skills/`)
| Skill | Uporaba |
|---|---|
| [`vitest-tests`](.claude/skills/vitest-tests/SKILL.md) | Pisanje Vitest testov po konvencijah projekta (okolje node, `renderToStaticMarkup`, injicirane odvisnosti, slovenska besedila, oznake AC v imenih testov). |
| [`react-ui-feature`](.claude/skills/react-ui-feature/SKILL.md) | Varno dodajanje UI funkcionalnosti v React: preverba obsega, ponovna uporaba stilov, dostopnost, obvezna verifikacija (lint, build, testi, brskalnik). |

Skill se v Claude Code zažene samodejno, ko opis ustreza nalogi, ali ročno z `/vitest-tests` oz. `/react-ui-feature`.

### MCP: Playwright
[`.mcp.json`](.mcp.json) konfigurira strežnik `@playwright/mcp@0.0.87` (brskalnik Microsoft Edge,
izoliran profil, brez poverilnic). Agent z njim odpre aplikacijo, klika in zajema posnetke zaslona.
Namestitev, preverjanje (`/mcp` → `playwright` *connected*) in odpravljanje težav:
[docs/mcp-setup.md](docs/mcp-setup.md).

### MCP: popraviblok-dev (lasten strežnik)
Lokalni TypeScript MCP strežnik v [`mcp-server/`](mcp-server/) avtomatizira delovni proces agenta
(specifikacija → naloge → preverba obsega). Ne potrebuje poverilnic, omrežja ali baze; piše samo v `docs/specs/`.

| Zmožnost | Vrsta | Namen |
|---|---|---|
| `scaffold_spec` | orodje (pisanje) | Ustvari `docs/specs/<NNN-ime>/` s predlogami `spec.md`, `plan.md`, `tasks.md`. |
| `update_task` | orodje (pisanje) | Označi eno nalogo v `tasks.md` kot `[x]` / `[~]` / `[ ]` (z opombo, `dryRun`). |
| `check_scope` | orodje (samo branje) | Spremenjene datoteke glede na git bazo, razvrščene v *dovoljeno* / *potrebna odobritev*. |
| `popraviblok://rules/protected-paths` | vir (JSON) | Zaščitene poti iz AGENTS.md z razlogi (ista pravila uporablja `check_scope`). |

Namestitev, orodja in omejitve: [mcp-server/README.md](mcp-server/README.md) ·
preverjanje v Claude Code (`/mcp` → `popraviblok-dev` *connected*): [docs/mcp-setup.md](docs/mcp-setup.md#custom-mcp-server-popraviblok-dev).

### Specifikacije funkcionalnosti
Vsaka funkcionalnost ima mapo `docs/specs/<NNN-ime>/` s `spec.md` (merljivi kriteriji sprejemljivosti),
`plan.md` (tehnični načrt) in `tasks.md` (zaporedne naloge z označenim napredkom).

| Spec | Funkcionalnost | Stanje |
|---|---|---|
| [001-copy-issue-link](docs/specs/001-copy-issue-link/) | Gumb **Kopiraj povezavo** na strani prijave kopira povezavo do prijave in prikaže sporočilo o uspehu/napaki. | Implementirano, čaka pregled |
