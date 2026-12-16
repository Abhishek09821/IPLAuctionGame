# ALL-TIME IPL AUCTION
## Product Requirements Document (PRD)

**Version:** 1.0  
**Product Type:** Multiplayer Real-Time Cricket Auction and Point Team Competition  
**Platform:** Responsive Web Application Game.

---

# 1. Product Overview

All-Time IPL Auction is a multiplayer cricket auction game where users compete to create the strongest possible cricket team by purchasing legendary, retired and current-generation cricketers through a live bidding system.

Unlike a conventional IPL auction simulator, this game includes players from different cricketing eras, starting from 2000 onwards.

Users participate in an auction with a fixed virtual budget, strategically purchase players, build a 16-player squad, select their best Playing XI and compete for the title of Auction Champion.

The winner is determined by a transparent, statistics-based team rating engine.

## 2. Core Game Configuration

| Parameter | Default |
|---|---|
| Number of teams | 8 |
| Players per team | 16 |
| Total squad positions | 128 |
| Purse per team | ₹100 Crore or more |
| Master player database | 1,000–1,200 |
| Main auction pool | 150–160 |
| Playing XI | 11 players |
| Bench players | 5 |
| Auction controller | 1 Host |
| Winning mechanism | Automated team rating |

The host is separate from the eight teams by default.

The host can configure auction settings before starting a game.

# 3. Player Database

The application must maintain a master database of approximately 1,000–1,200 professional cricketers who played during or after the 2000 era.

The database must include:

- Active international players.
- Retired international players.
- Former IPL players.
- Legendary Indian cricketers.
- Legendary overseas cricketers.
- Specialist batters.
- Wicketkeepers.
- Fast bowlers.
- Spin bowlers.
- All-rounders.

### Player information

Every player should have:

- Unique player ID.
- Full name.
- Profile.
- Country.
- Primary role.
- Secondary role.
- Batting style.
- Bowling style.
- Career start and end year, where available.
- Active/retired status.
- IPL statistics.
- T20I statistics.
- Domestic T20 statistics, where available.
- Other career statistics.
- Base auction price.
- Calculated player rating.
- Data source and last-updated information.

### Player management

An admin/host dashboard should support:

- Search players by name.
- Filter by country and role.
- Filter by active/retired status.
- View detailed player statistics.
- Add or edit player records.
- Upload player data through CSV.
- Import player images.
- Detect duplicate player records.
- Select players for a particular auction.

Missing statistics must be treated as unavailable, not automatically replaced with fabricated values.

# 4. Auction Room and Multiplayer System

Each game should operate through an individual auction room.

### Room creation

The host can:

1. Create a new auction room.
2. Generate a unique room code.
3. Configure the auction.
4. Select 150 or 160 players from the master database.
5. Set each player's base price.
6. Set the bidding timer and increment rules.
7. Invite eight team owners.

### Joining a room

Participants should be able to:

- Join through a room code.
- Enter a display name.
- Choose or receive a team.
- See the other teams.
- View their allocated budget.
- Wait in the lobby until the host starts the auction.

The host must be able to see which teams have joined.

An auction should not start until all eight teams are ready.

# 5. Live Auction Engine

This is the primary gameplay feature.

The host controls the auction, while all eight teams participate in real-time bidding.

### Auction screen

The interface must show:

**Player information**
- Player photograph.
- Name and country.
- Playing role.
- Batting/bowling details.
- Important career statistics.
- Base price.
- Player rating.

**Live auction information**
- Current highest bid.
- Current highest bidder.
- Remaining auction time.
- Bid increment.
- Sold/unsold status.

**Team information**
- All eight team names.
- Available purse.
- Players purchased.
- Remaining squad slots.
- Current highest bids, where relevant.

### Bidding mechanism

1. Host introduces the next player.
2. Bidding begins at the configured base price.
3. Teams can submit higher bids.
4. Every accepted bid updates the current highest bid.
5. The highest valid bidder wins when the auction timer expires.
6. The winning amount is deducted from that team's purse.
7. The purchased player is added to its squad.
8. The host advances to the next player.

### Bidding rules

- Teams cannot bid beyond their remaining budget.
- Teams cannot purchase more than 16 players.
- A team must retain enough money to complete its remaining squad slots at the configured minimum purchase price.
- A team cannot bid on a player when it has no available squad slots.
- Bid increments must be configurable.
- The first valid bid accepted by the server wins in simultaneous-bid situations.
- A bid near the timer's end can extend the timer by a configurable anti-sniping interval.
- All accepted bids must be recorded.

Suggested starting defaults:
- Bidding timer: 20 seconds.
- Last-second extension: 5 seconds.
- Default increment: ₹0.25 Cr.

The host can modify these values.

### Sold and unsold players

A player is sold to the highest valid bidder when the timer expires.

If there are no valid bids, the player becomes unsold.

The system should maintain:
- Sold players.
- Unsold players.
- Purchased price.
- Winning team.
- Complete bid history.

### Auction completion

The main auction pool contains 150–160 nominated players.

There are 128 total team slots. Therefore, some players may remain unsold.

After the main auction:
- Unsold players can enter an optional second auction round.
- If any team still has vacant squad slots, the host can nominate additional players from the master database.
- The auction cannot be finalized until every team has exactly 16 players and all purse/squad constraints are satisfied.

The host must have a clear auction completion checklist.

# 6. Team Management

Each team receives a dedicated dashboard.

### Team dashboard

Display:
- Team name and logo.
- Team owner.
- Initial purse.
- Remaining purse.
- Total money spent.
- Number of purchased players.
- Remaining slots.
- Full player roster.

### Squad management

Each team should be able to:
- View all 16 players.
- Filter players by role.
- View individual player statistics.
- View purchase prices.
- View the total squad value.
- Compare purchased players.
- Select the final Playing XI.

# 7. Playing XI Selection

After the auction is finalized, each team gets a Playing XI selection interface.

The team owner must select exactly 11 players from the 16-player squad.

The remaining five players become substitutes/bench players.

The interface should allow:
- Drag-and-drop player selection.
- Role-based sorting.
- Player comparison.
- Batting order assignment.
- Captain selection.
- Wicketkeeper designation.

The XI must be validated before submission.

Suggested validation:
- Exactly 11 selected players.
- One designated wicketkeeper.
- At least five available bowling options, including all-rounders.

An optional IPL-style rules setting can enforce a maximum of four overseas players in the Playing XI.

Teams cannot edit their submitted XI after the host locks submissions.

# 8. Team Rating and Champion Calculation

This is the most important competitive feature.

The game must use an automated, transparent and explainable rating engine.

Team ratings must be based on player performance and Playing XI composition, not popularity, player price or reputation alone.

### Individual player rating

Each player should have separate performance scores based on their role.

**Batters**
- Batting average.
- Strike rate.
- Total runs.
- Consistency.
- Boundary contribution, when available.

**Bowlers**
- Bowling average.
- Economy rate.
- Strike rate.
- Wickets.
- Dot-ball contribution, when available.

**All-rounders**
- Batting contribution.
- Bowling contribution.
- Overall versatility.

**Wicketkeepers**
- Batting performance.
- Keeping performance, when reliable data is available.

T20 and IPL performances should be prioritized for this IPL-style competition.

Where suitable, different competitions and eras should be normalized to avoid unfair comparisons between players.

Player ratings should be on a 0–100 scale, with a confidence indicator based on available statistics.

### Team rating formula

Initial configurable weight distribution:

| Component | Weight |
|---|---:|
| Batting strength | 30% |
| Bowling strength | 30% |
| All-rounder depth | 15% |
| Wicketkeeping | 10% |
| Team balance | 15% |
| **Total** | **100%** |

All component ratings must be calculated on a 0–100 scale.

The final rating is:

Final Team Rating =
(Batting × 0.30) +
(Bowling × 0.30) +
(All-rounder Depth × 0.15) +
(Wicketkeeping × 0.10) +
(Team Balance × 0.15)

The rating model should be configurable by the admin.

Important:
- Avoid double-counting players across rating components.
- Use role-specific calculations.
- Normalize statistics appropriately.
- Penalize missing role coverage only through transparent team-balance rules.
- Do not generate arbitrary ratings for players with insufficient data.
- Explain why a team received its final score.

### Team balance

Team balance should consider:
- Number of specialist batters.
- Number of bowling options.
- All-rounder availability.
- Wicketkeeping coverage.
- Overall role distribution.

### Final leaderboard

Once all eight teams submit their XI:

1. Calculate component scores.
2. Calculate overall team rating.
3. Generate the leaderboard.
4. Rank all eight teams.
5. Declare the champion.

The results page should display:
- Winning team.
- Overall rating.
- All eight team rankings.
- Component-wise rating breakdown.
- Best batting lineup.
- Best bowling lineup.
- Best all-rounder combination.
- Individual player highlights.

Tie-breakers should use team-balance score first. If the final scores remain identical, declare a shared champion rather than inventing a winner.

# 9. Application Screens

The application should contain the following screens:

### 1. Landing Page
- Game introduction.
- Create auction room.
- Join auction room.
- Previous game results, where available.

### 2. Authentication
- User registration.
- Login.
- Profile management.

### 3. Host Dashboard
- Create and manage rooms.
- Select auction players.
- Configure auction settings.
- Manage participants.
- Start, pause and control auctions.
- View auction history.

### 4. Room Lobby
- Room code.
- Eight team slots.
- Participant status.
- Team information.
- Ready status.

### 5. Live Auction
- Player profile.
- Live bidding panel.
- Countdown timer.
- Current highest bid.
- All team budgets.
- Sold/unsold announcement.
- Auction queue.

### 6. Team Dashboard
- Team purse.
- Squad roster.
- Player purchase history.
- Squad statistics.
- Remaining squad positions.

### 7. Playing XI Builder
- 16-player roster.
- Drag-and-drop XI selection.
- Role validation.
- Captain and wicketkeeper selection.
- Submission.

### 8. Results and Leaderboard
- Champion announcement.
- Team ratings.
- Component breakdown.
- All-team rankings.
- Player highlights.

### 9. Admin/Player Database
- Player search.
- Player editing.
- CSV imports.
- Auction pool management.
- Statistics management.

# 10. Suggested Database Structure

Use a relational database with proper foreign keys and transactions.

Recommended entities:

**users**
- id
- username
- email
- profile_image

**players**
- id
- name
- country
- role
- batting_style
- bowling_style
- career_start
- career_end
- status
- image_url
- base_price

**player_statistics**
- id
- player_id
- format
- competition
- matches
- runs
- batting_average
- strike_rate
- wickets
- bowling_average
- economy
- bowling_strike_rate

**auction_rooms**
- id
- room_code
- host_id
- status
- purse
- squad_size
- auction_player_limit
- created_at

**teams**
- id
- room_id
- owner_id
- team_name
- remaining_purse
- total_spent

**auction_lots**
- id
- room_id
- player_id
- base_price
- status
- winning_team_id
- sold_price
- auction_order

**bids**
- id
- lot_id
- team_id
- bid_amount
- created_at

**team_rosters**
- id
- team_id
- player_id
- purchase_price

**playing_xis**
- id
- team_id
- player_id
- batting_position
- is_captain
- is_wicketkeeper

**team_ratings**
- id
- team_id
- batting_score
- bowling_score
- allrounder_score
- wicketkeeping_score
- balance_score
- final_score

**auction_events**
- id
- room_id
- event_type
- event_payload
- created_at

Add the indexes and uniqueness constraints required to prevent duplicate purchases and inconsistent rosters.

# 11. Real-Time Architecture

Live auction functionality must be reliable.

The server is the single source of truth for:
- Bid acceptance.
- Highest bid.
- Timer state.
- Team budgets.
- Squad sizes.
- Player sold status.

Use WebSockets or an equivalent real-time subscription system.

All bidding operations must be atomic.

The application must handle:
- Multiple participants bidding simultaneously.
- Disconnected users.
- Rejoining an active room.
- Reconnecting and restoring the current auction state.
- Host pause and resume.
- Timer synchronization.
- Duplicate bid submissions.

Do not trust client-side calculations for any financial or auction state.

# 12. Security and Permissions

Roles:

**Host**
- Create and manage rooms.
- Select players.
- Control auction.
- Pause/resume.
- Finalize auction.
- Lock team submissions.

**Team Owner**
- Join assigned team.
- Place bids.
- View team information.
- Manage their own squad.
- Submit Playing XI.

**Admin**
- Manage player database.
- Manage users and platform settings.

A team owner must never be able to change another team's bids, budget, roster or Playing XI.

Use appropriate database access policies and server-side authorization.

# 13. User Interface Requirements

The application should feel like a premium professional cricket gaming platform.

Design direction:
- Dark sports-stadium-inspired interface.
- Professional auction dashboard.
- Strong typography and readable statistics.
- Player cards with photographs.
- Live countdown animation.
- Clear bid hierarchy.
- Distinct team colors.
- Responsive layouts.

Avoid:
- Generic AI-generated dashboard layouts.
- Excessive gradients.
- Unnecessary animations.
- Too many decorative elements.
- Emoji-heavy interfaces.
- Cluttered auction screens.

The live auction screen should prioritize speed, clarity and visibility of bids.

Desktop should be the primary auction experience, with responsive mobile support.

# 14. Non-Functional Requirements

- Real-time updates across all participants.
- Reliable server-side auction transactions.
- No duplicate player purchases.
- Accurate purse calculations.
- Persistent auction history.
- Safe reconnection after network interruptions.
- Fast player search and filtering.
- Pagination for large player databases.
- Appropriate indexes for frequently queried data.
- Secure room access.
- Responsive UI.
- Clear error messages.

# 15. Development Priorities

Build the product in these stages:

**Phase 1 — Foundation**
- Project structure.
- Database schema.
- Authentication.
- Player database.
- CSV import.
- Player management.

**Phase 2 — Auction Rooms**
- Room creation.
- Room joining.
- Eight-team lobby.
- Host controls.
- Auction configuration.

**Phase 3 — Live Auction**
- Auction queue.
- Real-time bidding.
- Timer.
- Sold/unsold handling.
- Budget management.
- Squad updates.
- Reconnection support.

**Phase 4 — Team Building**
- Squad dashboard.
- Playing XI builder.
- Player comparisons.
- Submission locking.

**Phase 5 — Rating Engine**
- Player scoring.
- Role-based ratings.
- Team balance.
- Final team scoring.
- Leaderboard.
- Champion declaration.

**Phase 6 — Polish**
- UI refinements.
- Error handling.
- Responsive layout.
- Deployment configuration.

# 16. MVP Acceptance Criteria

The MVP is considered complete when:

1. The system can store and manage 1,000–1,200 players.
2. The host can create a room and invite eight teams.
3. The host can select 150 or 160 auction players.
4. Every team starts with ₹100 Cr.
5. Live bidding works across all eight teams.
6. Simultaneous bids are handled safely.
7. Sold players are assigned correctly.
8. Purse and squad limits are always enforced.
9. Unsold players can be reauctioned.
10. Every team can complete a 16-player squad.
11. Each team can submit its best XI.
12. The rating engine calculates all component scores.
13. The leaderboard correctly ranks all eight teams.
14. The champion is declared automatically.
15. Auction and team data persist after refreshing or reconnecting.

# 17. Important Product Principles

- Do not fabricate player statistics.
- Keep player ratings explainable.
- Keep the auction server-authoritative.
- Do not allow duplicate player purchases.
- Do not allow invalid spending.
- Preserve auction history.
- Keep game rules configurable.
- Prioritize a working end-to-end multiplayer auction over unnecessary secondary features.

**Core Product Goal:**

Create the ultimate All-Time IPL Auction experience where cricket fans can assemble their dream teams from different generations, compete through live bidding and prove who can build the strongest Playing XI.
