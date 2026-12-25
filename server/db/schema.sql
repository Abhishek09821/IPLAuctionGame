-- All-Time IPL Auction - PostgreSQL Database Schema

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(60) UNIQUE NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  profile_image TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Master Players
CREATE TABLE IF NOT EXISTS players (
  id SERIAL PRIMARY KEY,
  external_id VARCHAR(64) UNIQUE NOT NULL,
  name VARCHAR(140) NOT NULL,
  short_name VARCHAR(100),
  country VARCHAR(80) NOT NULL DEFAULT 'Unknown',
  primary_role VARCHAR(32) NOT NULL CHECK (primary_role IN ('Batter', 'Wicketkeeper', 'All-Rounder', 'Fast Bowler', 'Spin Bowler', 'Bowler')),
  secondary_role VARCHAR(32),
  batting_style VARCHAR(60),
  bowling_style VARCHAR(60),
  career_start INTEGER,
  career_end INTEGER,
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Retired')),
  image_url TEXT,
  base_price NUMERIC(6, 2) NOT NULL DEFAULT 0.50 CHECK (base_price >= 0.10),
  is_legend BOOLEAN NOT NULL DEFAULT FALSE,
  nickname VARCHAR(80),
  calculated_rating NUMERIC(5, 2),
  rating_confidence NUMERIC(5, 2),
  rating_breakdown JSONB,
  data_source VARCHAR(160),
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_players_name ON players (LOWER(name));
CREATE INDEX IF NOT EXISTS idx_players_country ON players (country);
CREATE INDEX IF NOT EXISTS idx_players_role ON players (primary_role);
CREATE INDEX IF NOT EXISTS idx_players_status ON players (status);
CREATE INDEX IF NOT EXISTS idx_players_rating ON players (calculated_rating DESC NULLS LAST);

-- 3. Player Statistics (Missing stats remain NULL, never fabricated)
CREATE TABLE IF NOT EXISTS player_statistics (
  id SERIAL PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  format VARCHAR(32) NOT NULL CHECK (format IN ('IPL', 'T20I', 'Domestic T20', 'ODI', 'Career')),
  competition VARCHAR(100) NOT NULL,
  matches INTEGER,
  innings INTEGER,
  runs INTEGER,
  not_outs INTEGER,
  balls_faced INTEGER,
  batting_average NUMERIC(6, 2),
  strike_rate NUMERIC(6, 2),
  fours INTEGER,
  sixes INTEGER,
  fifties INTEGER,
  hundreds INTEGER,
  wickets INTEGER,
  balls_bowled INTEGER,
  runs_conceded INTEGER,
  bowling_average NUMERIC(6, 2),
  economy NUMERIC(5, 2),
  bowling_strike_rate NUMERIC(6, 2),
  dot_ball_pct NUMERIC(5, 2),
  catches INTEGER,
  stumpings INTEGER,
  UNIQUE (player_id, format, competition)
);

CREATE INDEX IF NOT EXISTS idx_player_stats_player ON player_statistics (player_id);
CREATE INDEX IF NOT EXISTS idx_player_stats_format ON player_statistics (format);

-- 4. Platform Settings (Configurable rating weights & defaults)
CREATE TABLE IF NOT EXISTS platform_settings (
  key VARCHAR(64) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Auction Rooms
CREATE TABLE IF NOT EXISTS auction_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(12) UNIQUE NOT NULL,
  name VARCHAR(140) NOT NULL,
  host_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(24) NOT NULL DEFAULT 'lobby'
    CHECK (status IN ('lobby', 'live', 'paused', 'round1_done', 'completed', 'xi_selection', 'voting', 'xi_locked', 'finished')),
  is_auto_room BOOLEAN NOT NULL DEFAULT FALSE,
  purse NUMERIC(6, 2) NOT NULL DEFAULT 100.00,
  squad_size INTEGER NOT NULL DEFAULT 16 CHECK (squad_size BETWEEN 11 AND 25),
  auction_player_limit INTEGER NOT NULL DEFAULT 150 CHECK (auction_player_limit BETWEEN 30 AND 300),
  min_base_price NUMERIC(6, 2) NOT NULL DEFAULT 0.25,
  bid_timer_seconds INTEGER NOT NULL DEFAULT 20 CHECK (bid_timer_seconds BETWEEN 5 AND 120),
  anti_snipe_seconds INTEGER NOT NULL DEFAULT 5 CHECK (anti_snipe_seconds BETWEEN 0 AND 30),
  bid_increment NUMERIC(5, 2) NOT NULL DEFAULT 0.25 CHECK (bid_increment >= 0.05),
  enforce_overseas_limit BOOLEAN NOT NULL DEFAULT TRUE,
  max_overseas_xi INTEGER NOT NULL DEFAULT 4,
  rating_weights JSONB NOT NULL DEFAULT '{"batting":0.30,"bowling":0.30,"allrounder":0.15,"wicketkeeping":0.10,"balance":0.15}',
  current_lot_id INTEGER,
  lot_ends_at TIMESTAMPTZ,
  timer_phase VARCHAR(16) NOT NULL DEFAULT 'idle',
  paused_remaining_ms INTEGER,
  round_number INTEGER NOT NULL DEFAULT 1,
  auto_advance BOOLEAN NOT NULL DEFAULT TRUE,
  ai_fill BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rooms_code ON auction_rooms (room_code);
CREATE INDEX IF NOT EXISTS idx_rooms_host ON auction_rooms (host_id);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON auction_rooms (status);

-- 6. Teams (8 per room by default)
CREATE TABLE IF NOT EXISTS teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  slot_index INTEGER NOT NULL CHECK (slot_index BETWEEN 1 AND 8),
  owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  owner_display_name VARCHAR(80),
  team_name VARCHAR(80) NOT NULL,
  short_name VARCHAR(10) NOT NULL,
  color VARCHAR(16) NOT NULL DEFAULT '#38bdf8',
  logo_url TEXT,
  initial_purse NUMERIC(6, 2) NOT NULL DEFAULT 100.00,
  remaining_purse NUMERIC(6, 2) NOT NULL DEFAULT 100.00 CHECK (remaining_purse >= 0),
  total_spent NUMERIC(6, 2) NOT NULL DEFAULT 0.00 CHECK (total_spent >= 0),
  is_ready BOOLEAN NOT NULL DEFAULT FALSE,
  is_auto BOOLEAN NOT NULL DEFAULT FALSE,
  auto_profile JSONB,
  xi_submitted BOOLEAN NOT NULL DEFAULT FALSE,
  xi_locked BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (room_id, slot_index),
  UNIQUE (room_id, owner_id)
);

CREATE INDEX IF NOT EXISTS idx_teams_room ON teams (room_id);
CREATE INDEX IF NOT EXISTS idx_teams_owner ON teams (owner_id);

-- 7. Auction Lots (Pool of players for a room)
CREATE TABLE IF NOT EXISTS auction_lots (
  id SERIAL PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  base_price NUMERIC(6, 2) NOT NULL CHECK (base_price >= 0.10),
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'sold', 'unsold')),
  winning_team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  sold_price NUMERIC(6, 2),
  current_bid NUMERIC(6, 2),
  current_bidder_team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  auction_order INTEGER NOT NULL,
  round_number INTEGER NOT NULL DEFAULT 1,
  UNIQUE (room_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_lots_room_status ON auction_lots (room_id, status, auction_order);

-- 8. Bids History
CREATE TABLE IF NOT EXISTS bids (
  id SERIAL PRIMARY KEY,
  lot_id INTEGER NOT NULL REFERENCES auction_lots(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  bid_amount NUMERIC(6, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bids_lot ON bids (lot_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bids_room ON bids (room_id, created_at DESC);

-- 9. Team Rosters (Strict uniqueness prevents duplicate player purchases)
CREATE TABLE IF NOT EXISTS team_rosters (
  id SERIAL PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  purchase_price NUMERIC(6, 2) NOT NULL,
  lot_id INTEGER REFERENCES auction_lots(id) ON DELETE SET NULL,
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, player_id),
  UNIQUE (team_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_rosters_team ON team_rosters (team_id);

-- 10. Playing XIs
CREATE TABLE IF NOT EXISTS playing_xis (
  id SERIAL PRIMARY KEY,
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  batting_position INTEGER NOT NULL CHECK (batting_position BETWEEN 1 AND 11),
  is_captain BOOLEAN NOT NULL DEFAULT FALSE,
  is_wicketkeeper BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (team_id, player_id),
  UNIQUE (team_id, batting_position)
);

CREATE INDEX IF NOT EXISTS idx_xis_team ON playing_xis (team_id);

-- 11. Team Ratings & Playoff Bracket (Leaderboard & Champion)
CREATE TABLE IF NOT EXISTS team_ratings (
  id SERIAL PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  team_id UUID UNIQUE NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  batting_score NUMERIC(5, 2) NOT NULL,
  bowling_score NUMERIC(5, 2) NOT NULL,
  allrounder_score NUMERIC(5, 2) NOT NULL,
  wicketkeeping_score NUMERIC(5, 2) NOT NULL,
  balance_score NUMERIC(5, 2) NOT NULL,
  final_score NUMERIC(6, 2) NOT NULL,
  rating_avg NUMERIC(5, 2) NOT NULL DEFAULT 0,
  vote_count INTEGER NOT NULL DEFAULT 0,
  vote_score NUMERIC(6, 2) NOT NULL DEFAULT 0,
  combined_score NUMERIC(6, 2) NOT NULL DEFAULT 0,
  qualification_stage VARCHAR(32) NOT NULL DEFAULT 'group',
  rank INTEGER NOT NULL,
  is_shared_champion BOOLEAN NOT NULL DEFAULT FALSE,
  explanation JSONB NOT NULL,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_team_ratings_room ON team_ratings (room_id, rank ASC);

-- 11b. Category-by-Category Peer Voting (8 teams vote, self-voting forbidden)
CREATE TABLE IF NOT EXISTS xi_votes (
  id SERIAL PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  voter_team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  category VARCHAR(32) NOT NULL CHECK (category IN ('opening_pair', 'middle_order', 'all_rounders', 'spinners', 'pace_attack')),
  voted_team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (voter_team_id <> voted_team_id),
  UNIQUE (room_id, voter_team_id, category)
);

CREATE INDEX IF NOT EXISTS idx_xi_votes_room ON xi_votes (room_id, category);

-- 12. Auction Events (Audit log)
CREATE TABLE IF NOT EXISTS auction_events (
  id SERIAL PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  event_type VARCHAR(48) NOT NULL,
  event_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_room ON auction_events (room_id, created_at DESC);

-- 13. Real-Time Room Chat Messages
CREATE TABLE IF NOT EXISTS room_messages (
  id SERIAL PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  sender_name VARCHAR(80) NOT NULL,
  team_short VARCHAR(10),
  team_color VARCHAR(16),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_room_messages_room ON room_messages (room_id, created_at DESC);

-- Idempotent column & constraint migrations for existing databases
ALTER TABLE players ADD COLUMN IF NOT EXISTS is_legend BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE players ADD COLUMN IF NOT EXISTS nickname VARCHAR(80);
ALTER TABLE auction_rooms ADD COLUMN IF NOT EXISTS is_auto_room BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE auction_rooms ADD COLUMN IF NOT EXISTS timer_phase VARCHAR(16) NOT NULL DEFAULT 'idle';
ALTER TABLE auction_rooms DROP CONSTRAINT IF EXISTS auction_rooms_status_check;
ALTER TABLE auction_rooms ADD CONSTRAINT auction_rooms_status_check CHECK (status IN ('lobby', 'live', 'paused', 'round1_done', 'completed', 'xi_selection', 'voting', 'xi_locked', 'finished'));
ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS rating_avg NUMERIC(5, 2) NOT NULL DEFAULT 0;
ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS vote_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS vote_score NUMERIC(6, 2) NOT NULL DEFAULT 0;
ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS combined_score NUMERIC(6, 2) NOT NULL DEFAULT 0;
ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS qualification_stage VARCHAR(32) NOT NULL DEFAULT 'group';
ALTER TABLE team_ratings ALTER COLUMN final_score TYPE NUMERIC(6, 2);


