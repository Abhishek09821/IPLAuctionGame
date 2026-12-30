<div align="center">

<img src="client/public/assets/trophy-comic.webp" alt="IPL Auction Game Championship Trophy" width="110" />

# IPL Auction Game for Cricket Lovers....

**Real-Time Multiplayer All-Time from 2000-present T20 Player's Cricket Auction & Fantasy Franchise Competition**

Draft from **865 verified T20 & IPL cricketers** (including **82 iconic Legends** with famous nicknames), outbid friends or strategic auto-managers around a live 8-franchise stadium auction table, build your Playing XI, vote across 5 team units, and crown the champion.

![Node.js](https://img.shields.io/badge/Node.js-Express%204-166534?style=flat-square&logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19%20%2B%20Vite%206-15803D?style=flat-square&logo=react&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pg%208-1E3A8A?style=flat-square&logo=postgresql&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-111827?style=flat-square&logo=socket.io&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-0F766E?style=flat-square&logo=tailwindcss&logoColor=white)

</div>

---

## Preview

| Melbourne Mega Oval (Background) | Lord's Pavilion Ground (Background) |
| :---: | :---: |
| ![MCG Comic Illustration](client/public/assets/mcg-comic.webp) | ![Lord's Comic Illustration](client/public/assets/lords-comic.webp) |

---

## Key Features

- **8-Franchise Live Auction Arena** — Interactive oval stadium auction table with all 8 franchise podium seats, real-time raised-paddle highlights, purse & reserve calculators, Franchise Dugout quick-peek modal, Web Audio gavel/bell SFX, and centered **`SOLD!` / `UNSOLD`** collectible card pop-ups.
- **3-Phase Bid-Triggered Auction Timer** — No frantic countdown before anyone bids:
  1. **Open Floor (`waiting` — 10s quiet window):** Teams have 10 seconds to place the opening bid.
  2. **Final Call (`final_call` — 30s countdown):** If no bid arrives in 10s, a 30-second final-call timer starts; if still idle, the player goes **UNSOLD**.
  3. **Active Bidding (`bidding`):** Triggered immediately on the first bid, with live anti-snipe resets and instant Socket.IO synchronization across all clients.
- **Solo vs. Strategic Auto-Managers & Multiplayer Rooms** — Jump straight into a private solo room or share a 6-character room code with friends. Any unfilled slots are automatically handled by competitive franchise auto-managers that respect purse reserves, squad balance, and player ratings. Switch teams freely in the lobby before starting.
- **Real-Time Room Chat & Presence** — Low-latency Socket.IO room sync with live viewer count, unread chat badge, server-clock offset correction, and graceful disconnect/StrictMode reconnect guards.
- **Strict Role Separation (Admin Host vs. Player)** — Admin accounts get full host controls (create public rooms, manage player pool, nominate players, pause/resume, resolve lots, adjust rating weights). Standard players can launch Quick Play rooms, invite friends, toggle auto-mode (`my-auto`), skip decks (`skip-deck`), quit, or delete their own recent rooms—without seeing cluttered admin controls.
- **Unbiased 5-Pillar T20 Rating Engine** — Every player is rated strictly on objective match performance and verified trophies, prioritizing **IPL → Domestic T20 → T20I**, with **zero hardcoded social-media or fame bonuses**.
- **Legend Cards & Iconic Nicknames** — **82 All-Time Legends** carry distinct golden/crimson card treatments and famous nicknames (*“Slinga Malinga”*, *“King Kohli”*, *“Captain Cool”*, *“Hitman”*, *“Mr. 360”*, *“Universe Boss”*). Non-legend players never receive nicknames.
- **5-Category Peer Voting & Playoff Bracket** — After building your Playing XI, every franchise votes across 5 unit categories (self-voting blocked, auto-managers vote intelligently):
  - **Stage 1:** Top 4 teams advance by total unit votes.
  - **Stage 2:** Top 2 finalists are determined by Playing XI average rating.
  - **Final:** Champion is crowned using combined **Vote Score + XI Average Rating**.
- **Comic Cricket Field Theme** — 50/30/10/10 emerald green cricket pitch aesthetic with custom MCG & Lord's comic backdrops, cricket equipment buttons (bat, ball, wickets, crease), skeleton loading states, and wicket-style route transition overlays.

---

## Game Flow

```mermaid
flowchart LR
    A["Landing / Quick Play"] --> B["Room Lobby\n(Pick Franchise & Share Code)"]
    B --> C["Live Auction Table\n(3-Phase Timer & Live Chat)"]
    C --> D["Playing XI Builder\n(Best 11 Selection)"]
    D --> E["5-Category Voting Arena\n(No Self-Votes)"]
    E --> F["Championship Results\n(Top 4 → Top 2 → Winner)"]
```

---

## Unbiased Rating System

Implemented in [`server/services/ratingEngine.js`](server/services/ratingEngine.js), every player's `0–100` rating is transparently computed across **5 pillars**:

| Pillar | Weight | Basis |
| :--- | :---: | :--- |
| **Stats** | `38%` | Batting/bowling average, career volume, per-match output |
| **Impact** | `28%` | Strike rate & boundary % (bat) / economy & dot-ball % (bowl) |
| **Clutch** | `18%` | Objective milestone conversion (`50`/`100` rate) / bowling SR, wickets & economy |
| **Trophies as Player** | `10%` | Verified IPL & T20 World Cup titles won as a player |
| **Trophies as Captain** | `6%` | Verified IPL & T20 World Cup titles won as captain |

### Format Hierarchy & Fairness Rules
- **#1 IPL → #2 Domestic T20 Leagues → #3 T20I** (scaled by opposition tier so associate T20Is cannot outrank IPL regulars).
- **`Career` / `ODI` fallback** is used **only** for players with `1–10` total T20 matches (`modeScale`: `ipl = 1.0`, `t20 = 0.93`, `career = 0.80`).
- Players with `0` T20 matches and match officials/umpires are excluded from the player database.
- **No role penalties:** Occasional wicketkeeping boosts keepers without penalizing elite batters (`AB de Villiers`, `Jos Buttler`), and part-time bowling never drags down batting all-rounders.
- Full pillar breakdowns are visible inside the **Player Database** detail modal.

**Current Top 5 Snapshot (verified from PostgreSQL):**

| Player | Nickname | Overall | Basis |
| :--- | :--- | :---: | :---: |
| Lasith Malinga | *Slinga Malinga* | **82.68** | `ipl` |
| Virat Kohli | *King Kohli* | **80.49** | `ipl` |
| David Warner | *Bull* | **80.35** | `ipl` |
| Jos Buttler | *Jos the Boss* | **79.35** | `ipl` |
| Jasprit Bumrah | *Boom Boom* | **78.97** | `ipl` |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, React Router 7, Tailwind CSS 4, Lucide Icons, Socket.IO Client |
| **Backend** | Node.js, Express 4, Socket.IO 4.8, JWT (`jsonwebtoken`), `bcryptjs`, `multer`, `csv-parse` |
| **Database** | PostgreSQL (`pg` 8) with idempotent SQL schema migrations |
| **Audio & Visuals** | Web Audio API synthesized SFX, optimized `.webp` comic stadium & trophy assets |

---

## Project Structure

```text
IPLAuctionGame/
├── client/
│   ├── public/assets/               # Comic MCG, Lord's, and Championship Trophy (.webp)
│   ├── jsconfig.json                # Path alias config (@/* -> src/*)
│   ├── vite.config.js               # Vite build, dev proxy & @ alias
│   └── src/
│       ├── components/
│       │   ├── common/              # ErrorBoundary, PlayerAvatar, WicketLoader, Skeleton, RouteWicketWindow
│       │   ├── layout/              # Navbar
│       │   └── room/                # RoomChat
│       ├── context/                 # AuthContext, ToastContext
│       ├── pages/
│       │   ├── LandingPage.jsx          # Solo / Friends Quick Play, Join by Code, Hall of Fame
│       │   ├── AuthPage.jsx             # Sign in / Register
│       │   ├── HostDashboard.jsx        # Admin Host room creation & config
│       │   ├── AdminPlayers.jsx         # Player Database, Legend filter, 5-pillar rating modal
│       │   ├── RoomLobby.jsx            # Franchise selector, ready state, invite code
│       │   ├── LiveAuction.jsx          # 8-seat oval table, 3-phase timer, SOLD/UNSOLD popup
│       │   ├── TeamDashboard.jsx        # Individual franchise purse & squad view
│       │   ├── PlayingXIBuilder.jsx     # Playing XI selection & team strength
│       │   ├── VotingArena.jsx          # 5-category peer voting
│       │   └── ResultsLeaderboard.jsx   # Playoff bracket & Champion reveal
│       ├── services/                # api.js, socket.js
│       ├── utils/                   # Web Audio soundFx, cricket helpers
│       ├── App.jsx
│       └── main.jsx
├── docs/
│   └── PRD.md                       # Product Requirements Document
├── server/
│   ├── config/
│   │   ├── constants.js             # Upload limits, DB pool & path constants
│   │   ├── db.js                    # PostgreSQL pool & transaction helpers
│   │   └── env.js                   # Validated, frozen environment config
│   ├── db/
│   │   ├── schema.sql               # Relational schema & idempotent ALTER migrations
│   │   ├── migrate.js               # Migration runner
│   │   ├── seed.js                  # Player & statistics seeder (5-pillar ratings + nicknames)
│   │   └── curateFamousDataset.js
│   ├── middleware/
│   │   ├── auth.js                  # JWT auth, optionalAuth, requireAdmin guards
│   │   └── errorHandler.js          # AppError, asyncHandler, 404 & global error handler
│   ├── routes/
│   │   ├── auth.js                  # Register, login, profile
│   │   ├── players.js               # Player CRUD, filters, CSV import, hardened image upload
│   │   └── rooms.js                 # Rooms, quick-play, bidding, auto-mode, XI, voting, results
│   ├── services/
│   │   ├── auctionEngine.js         # Real-time auction state machine & 3-phase timer scheduler
│   │   ├── autoManagerEngine.js     # Strategic franchise auto-bidder & XI/voting manager
│   │   └── ratingEngine.js          # Unbiased 5-pillar T20 rating calculator & legend nicknames
│   ├── socket/index.js              # Socket.IO room sync, presence, chat & bid handlers
│   ├── app.js                       # Express app factory (security headers, CORS, routes, errors)
│   └── server.js                    # Thin HTTP/Socket.IO bootstrap & graceful shutdown
├── data/                            # Seeded player dataset (JSON)
├── scripts/
│   ├── data/                        # Dataset build scripts
│   └── media/                       # Arena/stadium media scripts
├── .editorconfig
├── .env.example
├── .gitignore
└── package.json
```

---

## Getting Started

### Prerequisites
- **Node.js** `>= 18`
- **PostgreSQL** `>= 14` running locally (or a reachable Postgres connection URL)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Abhishek09821/IPLAuctionGame.git
cd IPLAuctionGame

npm install
npm --prefix client install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and update `DATABASE_URL` and `JWT_SECRET` for your environment:

```bash
cp .env.example .env
```

| Variable | Example Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3001` | Backend Express + Socket.IO server port |
| `DATABASE_URL` | `postgresql://localhost:5432/ipl_auction` | PostgreSQL connection string |
| `JWT_SECRET` | `change-me-in-prod` | Secret used to sign auth JWT tokens |
| `CLIENT_URL` | `http://localhost:5173` | Allowed frontend origin for CORS / Socket.IO |

### 3. Create Database, Migrate & Seed

```bash
createdb ipl_auction
npm run migrate
npm run seed
```

### 4. Run in Development

```bash
npm run dev
```

This starts both servers concurrently:
- **Frontend (Vite):** http://localhost:5173
- **Backend API & Socket.IO:** http://localhost:3001

---

## Available Scripts

| Command | Action |
| :--- | :--- |
| `npm run dev` | Run backend (`node --watch`) and Vite frontend together |
| `npm run dev:server` | Run Express + Socket.IO backend only |
| `npm run dev:client` | Run Vite React dev server only |
| `npm run build` | Build production frontend bundle (`client/dist`) |
| `npm start` | Start backend in production mode |
| `npm run migrate` | Apply database schema migrations (`server/db/migrate.js`) |
| `npm run seed` | Seed players, compute 5-pillar ratings, and assign Legend nicknames |

---

## API Overview

### Auth (`/api/auth`)
| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/register` | Public | Create player account |
| `POST` | `/login` | Public | Authenticate and receive JWT |
| `GET` | `/me` | Auth | Fetch current user |
| `PATCH` | `/profile` | Auth | Update user profile |

### Players (`/api/players`)
| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Paginated, searchable, filterable player catalog |
| `GET` | `/filters` | Public | Available countries, roles, statuses & Legend counts |
| `GET` | `/:id` | Public | Full player profile, format stats & 5-pillar breakdown |
| `GET` | `/settings/rating-weights` | Public | Current team/rating weight settings |
| `PUT` | `/settings/rating-weights` | Admin | Update rating weights |
| `POST` / `PATCH` | `/` · `/:id` | Auth | Create or edit player entries |
| `POST` | `/:id/image` · `/import-csv` | Auth | Upload player portrait / bulk CSV import |
| `DELETE` | `/:id` | Admin | Remove player |

### Rooms, Auction, XI & Voting (`/api/rooms`)
| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Optional Auth | List user's recent rooms & public open lobbies |
| `POST` | `/quick-play` | Auth | Create private Solo / Friends room |
| `POST` | `/` | Admin | Create custom admin-hosted room |
| `GET` | `/by-code/:code` · `/:roomId` | Public | Resolve room by invite code / fetch full room state |
| `POST` | `/:roomId/join` · `/leave-team` · `/ready` | Auth | Join/switch franchise & toggle ready state |
| `POST` | `/:roomId/start` · `/bid` · `/pass-lot` | Auth | Start room, place bid, pass active lot |
| `POST` | `/:roomId/my-auto` · `/skip-deck` · `/quit` | Auth | Toggle personal auto-mode, fast-complete deck, quit |
| `DELETE` | `/:roomId` | Auth | Delete own recent room |
| `POST` | `/:roomId/next-lot` · `/resolve-lot` · `/pause` · `/resume` · `/round2` · `/nominate` · `/finalize` · `/auto-advance` · `/ai-mode` | Admin | Host auction controls |
| `POST` | `/:roomId/chat` | Auth | Send room chat message |
| `GET` / `PUT` | `/:roomId/teams/:teamId` · `/xi` | Public / Auth | View squad / submit Playing XI |
| `POST` | `/:roomId/lock-xis` · `/calculate-results` | Admin | Lock squads / finalize championship bracket |
| `GET` / `POST` | `/:roomId/voting` · `/votes` | Public / Auth | Load voting screen / submit 5-category votes |
| `GET` | `/:roomId/results` | Public | Top 4 → Top 2 → Champion results leaderboard |

### Socket.IO Events
- **Client → Server:** `room:join`, `room:leave`, `room:chat_send`, `auction:place_bid`, `auction:pass_lot`, `auction:next_lot`, `auction:pause`, `auction:resume`
- **Server → Client:** `auction:state`, `auction:lot_started`, `auction:bid`, `auction:final_call`, `auction:lot_resolved`, `auction:queue_empty`, `room:presence`, `room:chat_message`

---

## Deployment (Vercel + Render + Supabase PostgreSQL)

The repository ships with [`render.yaml`](render.yaml) (API Blueprint) and [`client/vercel.json`](client/vercel.json) (React SPA rewrites).

1. **Push your latest code to GitHub.**
2. **Create Database on Supabase:**
   - Create a free project on [supabase.com](https://supabase.com).
   - Click **Connect → Connection string → Session pooler** (port `5432`) and copy the URI with your password.
3. **Deploy Backend on Render:**
   - In Render, click **New → Blueprint** and select this repository.
   - Render creates `ipl-auction-api` (Node web service).
   - Set `DATABASE_URL` to your Supabase Session Pooler URI (`DATABASE_SSL=true` is preconfigured).
   - `startCommand` runs `node server/db/bootstrap.js && npm start`, which applies migrations and seeds all 865 players once on first boot.
   - Note the backend URL (e.g. `https://ipl-auction-api.onrender.com`).
3. **Deploy Frontend on Vercel:**
   - Import the repo in Vercel and set **Root Directory** to `client`.
   - Framework Preset: **Vite** · Output Directory: `dist`.
   - Add environment variable: `VITE_API_URL=https://ipl-auction-api.onrender.com` (no trailing slash).
   - Deploy and copy the live Vercel URL (e.g. `https://ipl-auction-game.vercel.app`).
4. **Connect CORS on Render:**
   - On `ipl-auction-api` → **Environment**, set `CLIENT_URL` to your exact Vercel URL (comma-separated if using multiple domains) and redeploy.
5. **Security Note:** Change the seeded default admin password (`admin@iplauction.local` / `Admin@123`) after your first login.

---

## Disclaimer & License

- Player statistics are sourced from public T20/IPL/international cricket records for educational and gaming purposes only.
- This is an unofficial fan-made cricket auction game and is not affiliated with the IPL, BCCI, or ICC.
- License: To be specified by the repository owner.

