-- 1. USER PROFILES & SUBSCRIPTION MANAGEMENT
CREATE TYPE subscription_tier AS ENUM ('free', 'premium');

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    tier subscription_tier DEFAULT 'free',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 2. AUDIO ARCHIVE DECK (Songs, Podcasts & Lossless Assets)
CREATE TYPE audio_type AS ENUM ('track', 'podcast_episode');

CREATE TABLE audio_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    artist_or_host TEXT NOT NULL,
    album_or_show TEXT,
    cover_image_url TEXT,
    standard_audio_url TEXT NOT NULL,          -- Compressed audio path (MP3)
    lossless_audio_url TEXT,                  -- Premium High-Fidelity Asset Path (FLAC)
    media_type audio_type DEFAULT 'track',
    is_unreleased BOOLEAN DEFAULT false,       -- For Independent Artist Countdown/Pitch features
    release_date TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 3. COLLABORATIVE & SHARED PLAYLIST INTERACTION TABLES
CREATE TABLE playlists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    owner_id UUID REFERENCES users(id) ON DELETE CASCADE,
    is_collaborative BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Junction table mapping tracks cleanly to playlists with an ordered positional sequencing index
CREATE TABLE playlist_tracks (
    id BIGSERIAL PRIMARY KEY,
    playlist_id UUID REFERENCES playlists(id) ON DELETE CASCADE,
    audio_id UUID REFERENCES audio_catalog(id) ON DELETE CASCADE,
    added_by UUID REFERENCES users(id),
    position_index INT NOT NULL,
    UNIQUE(playlist_id, position_index)
);

-- Collaborative permissions access reference ledger
CREATE TABLE playlist_collaborators (
    playlist_id UUID REFERENCES playlists(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (playlist_id, user_id)
);

-- 4. PERSONALIZED ALGORITHMIC EXCLUSIONS & METRICS
CREATE TABLE user_taste_exclusions (
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    audio_id UUID REFERENCES audio_catalog(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, audio_id)
);

CREATE TABLE user_playback_history (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    audio_id UUID REFERENCES audio_catalog(id) ON DELETE CASCADE,
    played_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 5. COMMUNITY ENGAGEMENT: PODCAST INTERACTION MATRIX
CREATE TABLE podcast_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    episode_id UUID REFERENCES audio_catalog(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    comment_text TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);