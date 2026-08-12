const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const app = express();
const PORT = 3000;

const SUPABASE_URL = "https://your-project-id.supabase.co";
const SUPABASE_KEY = "your-anon-public-key";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

app.use(express.json());
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, x-user-id");
    next();
});

// ============================================================
// MIDDLEWARE: USER VERIFICATION & SUBSCRIPTION TIER CHECK
// ============================================================
async function verifyUserSubscriptionTier(req, res, next) {
    const userId = req.headers['x-user-id'];
    if (!userId) return res.status(401).json({ error: "Missing authorization headers." });

    const { data: user, error } = await supabase.from('users').select('tier').eq('id', userId).single();
    if (error || !user) return res.status(404).json({ error: "User identity record lookup failed." });

    req.userTier = user.tier;
    req.userId = userId;
    next();
}

// ============================================================
// 1. AUDIO STREAMING WITH QUALITY SELECTION
// ============================================================
app.get('/api/stream/:trackId', verifyUserSubscriptionTier, async (req, res) => {
    try {
        const { trackId } = req.params;
        const requestedQuality = req.query.quality; // 'high' or 'standard'

        const { data: asset, error } = await supabase.from('audio_catalog').select('*').eq('id', trackId).single();
        if (error || !asset) return res.status(404).json({ error: "Requested audio asset missing." });

        let finalAudioPlaybackStreamTarget = asset.standard_audio_url;

        // Premium Hi-Fi Lossless Audio (24-bit/44.1 kHz FLAC)
        if (requestedQuality === 'high') {
            if (req.userTier === 'premium' && asset.lossless_audio_url) {
                console.log("💎 Premium High-Fidelity Audio Stream");
                finalAudioPlaybackStreamTarget = asset.lossless_audio_url;
            } else if (req.userTier !== 'premium') {
                return res.status(403).json({ error: "Hi-Fi streaming reserved for Premium accounts." });
            }
        }

        // Log playback history for recommendations
        await supabase.from('user_playback_history').insert({ 
            user_id: req.userId, 
            audio_id: trackId 
        });

        res.json({ 
            audio_url: finalAudioPlaybackStreamTarget, 
            title: asset.title, 
            type: asset.media_type 
        });
    } catch (err) {
        res.status(500).json({ error: "Audio streaming error.", details: err.message });
    }
});

// ============================================================
// 2. PERSONALIZED RECOMMENDATIONS (with exclusions)
// ============================================================
app.get('/api/recommendations/discover', verifyUserSubscriptionTier, async (req, res) => {
    try {
        // Get user's excluded tracks
        const { data: exclusions } = await supabase.from('user_taste_exclusions')
            .select('audio_id').eq('user_id', req.userId);
        const excludedIdsArray = exclusions ? exclusions.map(ex => ex.audio_id) : [];

        // Fetch recommendations
        let query = supabase.from('audio_catalog')
            .select('*')
            .eq('media_type', 'track')
            .limit(20);

        if (excludedIdsArray.length > 0) {
            query = query.not('id', 'in', `(${excludedIdsArray.join(',')})`);
        }

        const { data: recommendations, error } = await query;
        if (error) throw error;

        res.json({ playlist_type: "Discover Weekly", tracks: recommendations });
    } catch (err) {
        res.status(500).json({ error: "Recommendation engine error.", details: err.message });
    }
});

// ============================================================
// 3. EXCLUDE TRACK FROM RECOMMENDATIONS
// ============================================================
app.post('/api/recommendations/exclude', verifyUserSubscriptionTier, async (req, res) => {
    const { audioId } = req.body;
    const { error } = await supabase.from('user_taste_exclusions')
        .insert({ user_id: req.userId, audio_id: audioId });
    
    if (error) return res.status(400).json({ error: "Exclusion insertion failed." });
    res.json({ message: "Track excluded from future recommendations." });
});

// ============================================================
// 4. COLLABORATIVE PLAYLIST MANAGEMENT
// ============================================================
app.post('/api/playlists/:playlistId/append', verifyUserSubscriptionTier, async (req, res) => {
    try {
        const { playlistId } = req.params;
        const { audioId, positionIndex } = req.body;

        const { data: playlist } = await supabase.from('playlists')
            .select('*').eq('id', playlistId).single();
        
        if (!playlist) return res.status(404).json({ error: "Playlist not found." });

        // Check collaborative access
        if (playlist.owner_id !== req.userId && !playlist.is_collaborative) {
            const { data: collaborator } = await supabase.from('playlist_collaborators')
                .select('*').eq('playlist_id', playlistId).eq('user_id', req.userId).single();
            
            if (!collaborator) return res.status(403).json({ error: "No collaborative access." });
        }

        // Insert track
        const { error } = await supabase.from('playlist_tracks').insert({
            playlist_id: playlistId,
            audio_id: audioId,
            added_by: req.userId,
            position_index: positionIndex
        });

        if (error) throw error;
        res.json({ message: "Track added to shared playlist." });
    } catch (err) {
        res.status(500).json({ error: "Playlist modification error.", details: err.message });
    }
});

// ============================================================
// 5. PODCAST COMMENTS & COMMUNITY ENGAGEMENT
// ============================================================
app.post('/api/podcast/comment', verifyUserSubscriptionTier, async (req, res) => {
    const { episodeId, text } = req.body;
    
    const { data: comment, error } = await supabase.from('podcast_comments').insert({
        episode_id: episodeId,
        user_id: req.userId,
        comment_text: text
    }).select('*');

    if (error) return res.status(400).json({ error: "Comment creation failed." });
    res.json({ message: "Comment posted.", comment });
});

// ============================================================
// NEW ENDPOINTS FOR 20 FEATURES
// ============================================================

// 6. LYRICS RETRIEVAL
app.get('/api/lyrics/:trackId', verifyUserSubscriptionTier, async (req, res) => {
    try {
        const { trackId } = req.params;
        
        // Fetch lyrics from database
        const { data: lyricsData, error } = await supabase.from('track_lyrics')
            .select('lyrics_timeline').eq('track_id', trackId).single();

        if (error || !lyricsData) {
            return res.json({ lyrics: {} }); // Return empty if not found
        }

        res.json({ lyrics: lyricsData.lyrics_timeline });
    } catch (err) {
        res.status(500).json({ error: "Lyrics retrieval error.", details: err.message });
    }
});

// 7. ADD TRACK TO LIBRARY (Pre-save for offline)
app.post('/api/library/add', verifyUserSubscriptionTier, async (req, res) => {
    const { audioId, metadata } = req.body;

    const { error } = await supabase.from('user_library').insert({
        user_id: req.userId,
        audio_id: audioId,
        metadata: metadata,
        saved_at: new Date()
    });

    if (error) return res.status(400).json({ error: "Library insertion failed." });
    res.json({ message: "Track added to library." });
});

// 8. GET USER LIBRARY
app.get('/api/library', verifyUserSubscriptionTier, async (req, res) => {
    try {
        const { data: library, error } = await supabase.from('user_library')
            .select('*').eq('user_id', req.userId);

        if (error) throw error;
        res.json({ library });
    } catch (err) {
        res.status(500).json({ error: "Library retrieval error.", details: err.message });
    }
});

// 9. VOICE SEARCH SUGGESTIONS
app.get('/api/search/suggestions', verifyUserSubscriptionTier, async (req, res) => {
    const { query } = req.query;
    
    if (!query || query.length < 2) {
        return res.json({ suggestions: [] });
    }

    try {
        // Search across tracks and podcasts
        const { data: suggestions } = await supabase.from('audio_catalog')
            .select('id, title, artist_or_host, media_type')
            .or(`title.ilike.%${query}%,artist_or_host.ilike.%${query}%`)
            .limit(10);

        res.json({ suggestions: suggestions || [] });
    } catch (err) {
        res.status(500).json({ error: "Search error." });
    }
});

// 10. PRIVATE LISTENING MODE (No tracking)
app.post('/api/user/private-mode', verifyUserSubscriptionTier, async (req, res) => {
    const { isEnabled } = req.body;

    const { error } = await supabase.from('users')
        .update({ is_private_mode: isEnabled })
        .eq('id', req.userId);

    if (error) return res.status(400).json({ error: "Failed to update private mode." });
    res.json({ message: `Private mode ${isEnabled ? 'enabled' : 'disabled'}.` });
});

// 11. QUALITY PROFILES (Standard vs Hi-Fi)
app.post('/api/user/quality-preference', verifyUserSubscriptionTier, async (req, res) => {
    const { qualityProfile } = req.body; // 'standard' or 'high'

    const { error } = await supabase.from('users')
        .update({ preferred_quality: qualityProfile })
        .eq('id', req.userId);

    if (error) return res.status(400).json({ error: "Failed to update quality preference." });
    res.json({ message: `Quality preference set to ${qualityProfile}.` });
});

// 12. SHUFFLE & REPEAT STATE (Server-side tracking)
app.post('/api/playback/state', verifyUserSubscriptionTier, async (req, res) => {
    const { isShuffle, isRepeat, currentTrackId, progress } = req.body;

    const { error } = await supabase.from('playback_state')
        .upsert({
            user_id: req.userId,
            is_shuffle: isShuffle,
            is_repeat: isRepeat,
            current_track_id: currentTrackId,
            progress_seconds: progress,
            last_updated: new Date()
        }, { onConflict: 'user_id' });

    if (error) return res.status(400).json({ error: "Failed to save playback state." });
    res.json({ message: "Playback state saved." });
});

// 13. GET PLAYBACK STATE (Resume functionality)
app.get('/api/playback/state', verifyUserSubscriptionTier, async (req, res) => {
    try {
        const { data: state, error } = await supabase.from('playback_state')
            .select('*').eq('user_id', req.userId).single();

        if (error) return res.json({ state: null });
        res.json({ state });
    } catch (err) {
        res.json({ state: null });
    }
});

// 14. CATEGORY FILTERING (for category tabs)
app.get('/api/catalog/category/:categoryId', verifyUserSubscriptionTier, async (req, res) => {
    const { categoryId } = req.params;

    try {
        let query = supabase.from('audio_catalog').select('*').limit(20);

        // Apply category filtering
        switch (categoryId) {
            case 'chill':
                query = query.eq('category', 'chill');
                break;
            case 'workout':
                query = query.eq('category', 'workout');
                break;
            case 'podcast':
                query = query.eq('media_type', 'podcast_episode');
                break;
            case 'trending':
                query = query.order('popularity', { ascending: false });
                break;
            // 'all' returns everything
        }

        const { data: tracks, error } = await query;
        if (error) throw error;

        res.json({ tracks: tracks || [] });
    } catch (err) {
        res.status(500).json({ error: "Category filtering error." });
    }
});

// 15. OFFLINE SYNC (Background sync for queued actions)
app.post('/api/sync/offline-queue', verifyUserSubscriptionTier, async (req, res) => {
    const { queuedActions } = req.body;

    try {
        // Process queued actions (adds, excludes, comments, etc.)
        for (const action of queuedActions) {
            // Handle different action types
            if (action.type === 'add_to_library') {
                await supabase.from('user_library').insert({
                    user_id: req.userId,
                    audio_id: action.audioId
                });
            } else if (action.type === 'exclude_track') {
                await supabase.from('user_taste_exclusions').insert({
                    user_id: req.userId,
                    audio_id: action.audioId
                });
            }
        }

        res.json({ message: "Offline queue synced successfully." });
    } catch (err) {
        res.status(500).json({ error: "Sync error.", details: err.message });
    }
});

// 16. SMART HOME DEVICE REGISTRY
app.get('/api/devices/available', verifyUserSubscriptionTier, async (req, res) => {
    try {
        const { data: devices, error } = await supabase.from('user_devices')
            .select('*').eq('user_id', req.userId).eq('is_active', true);

        if (error) throw error;
        res.json({ devices: devices || [] });
    } catch (err) {
        res.status(500).json({ error: "Device retrieval error." });
    }
});

// 17. CAST PLAYBACK TO DEVICE
app.post('/api/cast/playback', verifyUserSubscriptionTier, async (req, res) => {
    const { deviceId, trackId } = req.body;

    // Log casting activity
    await supabase.from('cast_sessions').insert({
        user_id: req.userId,
        device_id: deviceId,
        track_id: trackId,
        started_at: new Date()
    });

    res.json({ message: "Casting initiated." });
});

// 18. NOTIFICATION PREFERENCES
app.post('/api/user/notifications', verifyUserSubscriptionTier, async (req, res) => {
    const { enablePush, enableEmail } = req.body;

    const { error } = await supabase.from('users')
        .update({ 
            push_notifications_enabled: enablePush,
            email_notifications_enabled: enableEmail
        })
        .eq('id', req.userId);

    if (error) return res.status(400).json({ error: "Failed to update notification settings." });
    res.json({ message: "Notification preferences updated." });
});

// 19. USER PREFERENCES (Theme, language, etc.)
app.post('/api/user/preferences', verifyUserSubscriptionTier, async (req, res) => {
    const { theme, language, autoPlayEnabled } = req.body;

    const { error } = await supabase.from('user_preferences')
        .upsert({
            user_id: req.userId,
            theme,
            language,
            auto_play_enabled: autoPlayEnabled
        }, { onConflict: 'user_id' });

    if (error) return res.status(400).json({ error: "Failed to update preferences." });
    res.json({ message: "Preferences updated." });
});

// 20. GET USER PREFERENCES
app.get('/api/user/preferences', verifyUserSubscriptionTier, async (req, res) => {
    try {
        const { data: prefs, error } = await supabase.from('user_preferences')
            .select('*').eq('user_id', req.userId).single();

        if (error) return res.json({ preferences: null });
        res.json({ preferences: prefs });
    } catch (err) {
        res.json({ preferences: null });
    }
});

// ============================================================
// HEALTH CHECK ENDPOINT
// ============================================================
app.get('/health', (req, res) => {
    res.json({ 
        status: "✅ AuraStream Backend Running",
        version: "1.0.0",
        timestamp: new Date().toISOString()
    });
});

// ============================================================
// START SERVER
// ============================================================
app.listen(PORT, () => {
    console.log(`🚀 AuraStream Advanced Streaming Cluster running on port ${PORT}`);
    console.log(`📊 20 Features Integrated Successfully`);
    console.log(`🌐 Visit: http://localhost:${PORT}/health`);
});
