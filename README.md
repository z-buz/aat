# AAT Tracker

Aplicație web pentru urmărirea în timp real a ședințelor de terapie la **Asociația Autism Transilvania**.
Realizată la Code & Cookies 2026, Tema 1.

**Aplicația:** https://aat-tracker.onrender.com

## Problema

Sosirile, durata reală a ședințelor, predările între terapeuți, anulările și excepțiile se urmăresc greu fără un instrument digital rapid. Terapeuții au nevoie de acces de pe telefon, coordonatorii de vedere live, iar conducerea de ore planificate și minute reale pentru calcule financiare.

## Roluri

| Rol | Ce poate face |
|---|---|
| Terapeut | orarul propriu (azi și următoarele 14 zile), sosit / predat, start / stop cu cronometru, preluare confirmată |
| Coordonator | orarele tuturor, vedere live, modificări de program, aprobări, planificare, resurse și reguli |
| Conducere | vedere live, rapoarte și export Excel |

Drepturile sunt verificate pe server, la fiecare cerere.

## Reguli importante

- Un copil nu poate avea două ședințe active (index unic în baza de date).
- O ședință uitată deschisă se închide prin preluare confirmată, cu motiv, și ajunge la coordonator.
- Grup aprobat: o ședință pentru fiecare copil, o singură oră de activitate pentru terapeut.
- O ședință sub 3 minute sau cel puțin 3 opriri în 10 minute sunt semnalate automat.
- Lipsa unui start nu înseamnă automat absență.
- Ora planificată și ora reală se păstrează separat. Programarea inițială rămâne în istoric (`audit_log`).

Regulile de orar (`app/services/rules.py`) verifică relația copil–terapeut, programul terapeutului, intervalele blocate, disponibilitatea copilului, concediile, suprapunerile și perechile interzise în grup.

## Tehnologii

| Parte | Tehnologii |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Backend | Python, FastAPI, SQLAlchemy 2, Alembic |
| Bază de date | PostgreSQL |
| Autentificare | JWT, parole criptate |
| Live | WebSocket |
| Excel | openpyxl |

```
Telefon / Calculator → Next.js → REST + WebSocket → FastAPI → PostgreSQL
```

## Structura

```
backend/
  app/routers/    endpoint-urile API
  app/services/   regulile: ședințe, orar, import, planificator, rapoarte
  app/models/     tabelele
  alembic/        migrări
  data/           fișierul Excel demo
  tests/          scenariile din cerințe
frontend/
  app/            paginile, pe roluri
  components/     componente UI
  lib/            legătura cu API-ul și autentificarea
```

## Rulare locală

Ai nevoie de Python 3.12, Node.js 20.9 sau mai nou și o bază PostgreSQL.

### Backend

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env      # completează DATABASE_URL și SECRET_KEY
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

La pornire se aplică migrările lipsă. Dacă baza nu are utilizatori, se încarcă datele demo.

Documentația API: http://localhost:8000/docs

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Aplicația pornește la http://localhost:3000 și caută backend-ul pe același calculator, portul 8000. Pentru alt server, setează `NEXT_PUBLIC_API_URL` (pe Render, înainte de build).

### Variabile de mediu (backend)

| Variabilă | Implicit | Rol |
|---|---|---|
| `DATABASE_URL` | obligatorie | `postgresql+psycopg://user:parola@host/db?sslmode=require` |
| `SECRET_KEY` | obligatorie | cheia pentru tokenurile JWT |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | 720 | cât durează autentificarea |
| `CORS_ORIGINS` | gol | alte adrese de frontend, separate prin virgulă |
| `AUTO_MIGRATE` | true | migrări automate la pornire |
| `SEED_IF_EMPTY` | true | date demo dacă baza e goală |

## Date demo

```bash
python seed.py                 # conturi, reguli și orarul lunii curente
python seed.py --azi vineri    # pune și orarul de vineri pe azi (util în weekend)
```

| Cont | Rol |
|---|---|
| `coordonator@aat.ro` | coordonator |
| `conducere@aat.ro` | conducere |
| `terapeut.aa@aat.ro`, `terapeut.l@aat.ro`, `terapeut.s@aat.ro` | terapeuți |

Parola pentru toate: `parola123`. Conturile sunt doar pentru demo și nu trebuie folosite cu date reale.

## API, pe scurt

| Rută | Rol |
|---|---|
| `/auth/login`, `/me` | autentificare |
| `/schedule`, `/schedule/me`, `/schedule/import` | orar și import Excel |
| `/sessions/start`, `/sessions/{id}/stop`, `/sessions/{id}/close` | ședințe |
| `/children/{id}/arrived`, `/children/{id}/handed-over` | sosire și predare |
| `/appointments` | creare, mutare, anulare, absență, plecare mai devreme |
| `/exceptions` | aprobare, corectare, respingere |
| `/live`, `/ws/live` | vedere live |
| `/planner` | redistribuire și replanificare |
| `/reports/data`, `/reports/export.xlsx` | rapoarte |

## Raportul Excel

Șase foi: Sumar, Terapeuți, Copii, Ședințe (planificat vs. real), Concedii și zile libere, De verificat.

## Scenariul demo

1. Coordonatorul încarcă orarul din foaia „Demo 10 copii”.
2. Doi terapeuți, de pe telefon, marchează sosirea și pornesc / opresc ședințe.
3. Coordonatorul vede actualizarea live.
4. Un terapeut uită să apese Stop, iar al doilea face preluarea cu motiv.
5. Se programează un grup de doi copii.
6. Conducerea exportă în Excel și verifică minutele reale și numărul de ședințe.

## Teste

Testele folosesc o bază separată, **care este golită**. Nu pune aici baza reală.

```bash
cd backend
TEST_DATABASE_URL=postgresql+psycopg://user@host/aat_test pytest -q
```

Verificări pentru frontend:

```bash
cd frontend
npx tsc --noEmit && npm run lint && npm run build
```

## Ce urmează

- notificări pentru coordonator
- funcționare fără internet, cu sincronizare ulterioară
- rapoarte lunare direct în aplicație

Mulțumim lui Octav Niste (Asociația Autism Transilvania) pentru consultanță.
