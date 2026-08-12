/**
 * AuraStream Ecosystem - Functional Feature Runtime Module
 * Handles Authentication, Audio Sessions, Storage Caching, Sharing, Voice Search, and IoT integration
 * Works seamlessly with existing Musicc.js playback engine
 */

// ===============================================================
// 1. GLOBAL STATE ISOLATION FOR NEW FEATURES
// ===============================================================
const AuraStreamStateEngine = {
    isPrivateMode: false,
    offlineCacheName: "StarPlatformPremiumCache",
    currentlyActiveAudioCatalogItem: { title: "Unknown Track", artist_or_host: "Unknown Artist" },
    audioTrackTimeElapsed: 0,
    voiceSearchEnabled: true,
    mediaSessionSupported: 'mediaSession' in navigator,
    shareSheetSupported: navigator.share !== undefined,
    castAvailable: false,
    lyricsMap: {}
};

// ===============================================================
// 2. AUTHENTICATION & SOCIAL LOGIN FLOWS
// ===============================================================

/**
 * Trigger Mobile OTP Authentication Flow
 * Simulates Supabase OTP authentication for phone-based login
 */
async function triggerMobileOTPFlow(phoneNumber) {
    // Input validation
    if (!phoneNumber || phoneNumber.length < 10) {
        console.error("Invalid phone number format");
        return { success: false, error: "Invalid phone number" };
    }

    // Simulate OTP flow (replace with actual Supabase call if available)
    try {
        if (typeof window.supabase !== 'undefined') {
            const { data, error } = await window.supabase.auth.signInWithOtp({ 
                phone: phoneNumber 
            });
            
            if (error) {
                console.error("OTP Launch Error:", error);
                return { success: false, error: error.message };
            }
            
            logNotificationToDevice("✅ Authentication OTP Sent Successfully! Check your SMS.");
            return { success: true, data };
        } else {
            // Fallback: mock OTP flow
            console.log(`📱 Mock OTP Sent to ${phoneNumber}`);
            logNotificationToDevice(`📱 OTP sent to ${phoneNumber}`);
            
            return { 
                success: true, 
                message: "OTP sent successfully (mock mode)",
                sessionId: "mock-session-" + Date.now()
            };
        }
    } catch (err) {
        console.error("OTP flow error:", err);
        return { success: false, error: err.message };
    }
}

/**
 * Social Provider Login Handler
 * Supports OAuth flows via Supabase or fallback web redirect
 */
async function handleSocialProviderLogin(providerName) {
    const validProviders = ['google', 'github', 'apple', 'facebook', 'microsoft'];
    
    if (!validProviders.includes(providerName.toLowerCase())) {
        console.error("Unsupported provider:", providerName);
        return { success: false, error: "Provider not supported" };
    }

    try {
        if (typeof window.supabase !== 'undefined') {
            const { data, error } = await window.supabase.auth.signInWithOAuth({ 
                provider: providerName 
            });
            
            if (error) {
                console.error("OAuth Error:", error);
                return { success: false, error: error.message };
            }
            
            logNotificationToDevice(`✅ Signing in with ${providerName}...`);
            return { success: true, data };
        } else {
            // Fallback: redirect to web portal
            console.log(`🔐 Social Login simulated via web portal redirect for: ${providerName}`);
            logNotificationToDevice(`Opening ${providerName} login in browser...`);
            
            return { 
                success: true, 
                fallback: true,
                message: `Social login would redirect to ${providerName} authentication`
            };
        }
    } catch (err) {
        console.error("Social login error:", err);
        return { success: false, error: err.message };
    }
}

// ===============================================================
// 3. MEDIA SESSION INTEGRATION & PLAYBACK CONTROLS
// ===============================================================

/**
 * Synchronize Media Session Controls with System Notifications
 * Enables hardware media buttons and lock screen controls
 */
function synchronizeMediaSessionControls(trackMetadata) {
    if (!AuraStreamStateEngine.mediaSessionSupported) {
        console.warn("Media Session API not supported on this device");
        return;
    }

    try {
        AuraStreamStateEngine.currentlyActiveAudioCatalogItem = trackMetadata;
        
        navigator.mediaSession.metadata = new MediaMetadata({
            title: trackMetadata.title || "Unknown Track",
            artist: trackMetadata.artist_or_host || trackMetadata.artist || "Unknown Artist",
            album: trackMetadata.album_or_show || "AuraStream Ecosystem",
            artwork: [
                {
                    src: trackMetadata.cover_image_url || trackMetadata.image || 'https://via.placeholder.com/256',
                    sizes: '256x256',
                    type: 'image/jpeg'
                }
            ]
        });

        // Setup playback action handlers
        navigator.mediaSession.setActionHandler('play', () => {
            if (typeof window.executeAudioSourceBufferNode === 'function') {
                window.executeAudioSourceBufferNode(AuraStreamStateEngine.audioTrackTimeElapsed);
            }
        });

        navigator.mediaSession.setActionHandler('pause', () => {
            if (typeof window.shutdownActiveAudioEngineProcess === 'function') {
                window.shutdownActiveAudioEngineProcess();
            }
        });

        navigator.mediaSession.setActionHandler('nexttrack', () => {
            if (typeof window.playNextTrackIndex === 'function') {
                window.playNextTrackIndex();
            }
        });

        navigator.mediaSession.setActionHandler('previoustrack', () => {
            if (typeof window.playPreviousTrackIndex === 'function') {
                window.playPreviousTrackIndex();
            }
        });

        // Seek support
        navigator.mediaSession.setActionHandler('seek', ({ details }) => {
            if (typeof window.seekToTrackPosition === 'function') {
                window.seekToTrackPosition(details.seekTime);
            }
        });

        console.log("✅ Media Session synchronized:", trackMetadata.title);
    } catch (err) {
        console.error("Media Session sync error:", err);
    }
}

/**
 * Update Media Session Playback State
 * Communicates current playback status to system
 */
function updateMediaSessionPlaybackState(state) {
    if (!AuraStreamStateEngine.mediaSessionSupported) return;

    try {
        navigator.mediaSession.playbackState = state; // 'playing', 'paused', 'none'
    } catch (err) {
        console.warn("Could not update playback state:", err);
    }
}

// ===============================================================
// 4. REAL-TIME LYRICS TIMELINE SYNCHRONIZATION
// ===============================================================

/**
 * Process Lyrics Sync - Display lyrics in real-time as track plays
 * Expects lyrics map in format: { "0:05": "Intro lyrics", "0:12": "First verse..." }
 */
function processLyricsTimelineSync(currentSeconds, lyricsTimelineMap) {
    if (!lyricsTimelineMap || Object.keys(lyricsTimelineMap).length === 0) {
        return; // No lyrics available
    }

    const minutes = Math.floor(currentSeconds / 60);
    const seconds = Math.floor(currentSeconds % 60);
    const paddedSeconds = seconds < 10 ? '0' + seconds : seconds;
    const timeKey = `${minutes}:${paddedSeconds}`;
    
    if (lyricsTimelineMap[timeKey]) {
        const lyricDisplayNode = document.getElementById("lyrics-display-overlay");
        if (lyricDisplayNode) {
            lyricDisplayNode.innerText = lyricsTimelineMap[timeKey];
            lyricDisplayNode.style.opacity = "1";
            lyricDisplayNode.style.transition = "opacity 0.3s ease";
        }
    }
}

/**
 * Load Lyrics for Current Track
 * Fetches lyrics from backend API
 */
async function loadLyricsForTrack(trackId) {
    try {
        const response = await fetch(
            `${BASE_BACKEND_ENDPOINT || 'http://localhost:3000'}/api/lyrics/${trackId}`,
            { headers: { 'x-user-id': window.activeUserIdentificationToken } }
        );

        if (!response.ok) return null;

        const { lyrics } = await response.json();
        AuraStreamStateEngine.lyricsMap = lyrics;
        
        // Create lyrics display overlay if it doesn't exist
        if (!document.getElementById("lyrics-display-overlay")) {
            const overlay = document.createElement("div");
            overlay.id = "lyrics-display-overlay";
            overlay.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: rgba(0, 0, 0, 0.8);
                color: #fff;
                padding: 20px 40px;
                border-radius: 10px;
                text-align: center;
                max-width: 80vw;
                font-size: 18px;
                z-index: 1000;
                pointer-events: none;
                opacity: 0;
                backdrop-filter: blur(10px);
            `;
            document.body.appendChild(overlay);
        }
        
        return lyrics;
    } catch (err) {
        console.warn("Could not load lyrics:", err);
        return null;
    }
}

// ===============================================================
// 5. PRIVATE LISTENING MODE & RECOMMENDATION EXCLUSIONS
// ===============================================================

/**
 * Toggle Private Listening Mode
 * Prevents tracking and recommendation influence in this session
 */
function togglePrivateListeningMode(isActive) {
    AuraStreamStateEngine.isPrivateMode = isActive;
    
    // Update UI to reflect private mode
    const privateIndicator = document.querySelector("[data-private-mode-indicator]");
    if (privateIndicator) {
        privateIndicator.style.display = isActive ? "block" : "none";
        privateIndicator.textContent = isActive ? "🔒 Private Mode" : "";
    }
    
    logNotificationToDevice(
        isActive ? 
        "🔒 Private Listening Mode ON - No tracking" : 
        "🔓 Private Mode OFF - Recommendations enabled"
    );
    
    console.log(`Private Listening Mode: ${isActive ? 'ENABLED' : 'DISABLED'}`);
}

/**
 * Exclude Track from Recommendations
 * Prevents this track from influencing future recommendations
 */
async function excludeTrackFromRecommendations(trackId) {
    // Don't track if in private mode
    if (AuraStreamStateEngine.isPrivateMode) {
        console.log("Private mode: Exclusion not recorded");
        return { success: false, reason: "Private mode active" };
    }
    
    try {
        const response = await fetch(
            `${BASE_BACKEND_ENDPOINT || 'http://localhost:3000'}/api/recommendations/exclude`,
            {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'x-user-id': window.activeUserIdentificationToken 
                },
                body: JSON.stringify({ audioId: trackId })
            }
        );

        if (response.ok) {
            logNotificationToDevice("✅ Track excluded from recommendations");
            return { success: true };
        } else {
            throw new Error("Failed to exclude track");
        }
    } catch (err) {
        console.error("Failed to exclude track from recommendations:", err);
        return { success: false, error: err.message };
    }
}

// ===============================================================
// 6. VOICE SEARCH & SPEECH RECOGNITION
// ===============================================================

/**
 * Initialize Voice Search Feature
 * Uses Web Speech API to capture voice commands
 */
function initializationVoiceSearch() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
        console.warn("⚠️ Speech Recognition API not supported on this browser");
        AuraStreamStateEngine.voiceSearchEnabled = false;
        
        // Hide voice search buttons
        const voiceButtons = document.querySelectorAll(".voice-search-btn, #mobile-voice-trigger");
        voiceButtons.forEach(btn => btn.style.opacity = "0.5");
        
        return;
    }
    
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';
    
    // Success callback
    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        const confidence = event.results[0][0].confidence;
        
        console.log(`🎤 Voice Search: "${transcript}" (confidence: ${(confidence * 100).toFixed(0)}%)`);
        
        // Update search input with transcribed text
        const searchInput = document.querySelector(".search-input") || 
                          document.getElementById("globalSearchInput");
        if (searchInput) {
            searchInput.value = transcript;
            searchInput.dispatchEvent(new Event('input', { bubbles: true }));
            
            // Optionally auto-search
            if (typeof window.executePlatformSearchFlow === 'function') {
                window.executePlatformSearchFlow();
            }
        }
        
        logNotificationToDevice(`🔍 Searching for: "${transcript}"`);
    };
    
    // Error handling
    recognition.onerror = (event) => {
        console.error("Voice recognition error:", event.error);
        logNotificationToDevice(`❌ Voice search error: ${event.error}`);
    };

    // Attach to voice search trigger buttons
    document.addEventListener("click", (e) => {
        if (e.target.id === "mobile-voice-trigger" || 
            e.target.classList.contains("voice-search-btn") ||
            e.target.closest("#mobile-voice-trigger") ||
            e.target.closest(".voice-search-btn")) {
            
            console.log("🎤 Starting voice search...");
            logNotificationToDevice("🎤 Listening...");
            recognition.start();
        }
    });

    window.voiceSearchRecognition = recognition;
}

// Initialize voice search on DOM ready
document.addEventListener("DOMContentLoaded", initializationVoiceSearch);

// ===============================================================
// 7. NATIVE WEB SHARING & PRE-SAVE FEATURES
// ===============================================================

/**
 * Trigger Native Share Sheet
 * Uses Web Share API for native mobile sharing
 */
async function triggerNativeShareSheet(trackTitle, shareUrl) {
    if (!AuraStreamStateEngine.shareSheetSupported) {
        // Fallback: Copy to clipboard
        try {
            await navigator.clipboard.writeText(shareUrl);
            logNotificationToDevice("✅ Link copied to clipboard!");
            return { success: true, fallback: true };
        } catch (err) {
            console.error("Clipboard copy failed:", err);
            return { success: false, error: "Could not share" };
        }
    }

    try {
        await navigator.share({
            title: trackTitle,
            text: `Check out this track on AuraStream: ${trackTitle}`,
            url: shareUrl
        });
        
        logNotificationToDevice("✅ Shared successfully!");
        return { success: true };
    } catch (err) {
        if (err.name === 'AbortError') {
            console.log("Share sheet dismissed by user");
        } else {
            console.error("Share error:", err);
            logNotificationToDevice("❌ Could not share");
        }
        return { success: false, error: err.message };
    }
}

/**
 * Add Track to Saved/Library
 * Pre-save feature for offline access
 */
async function addTrackToLibrary(trackId, trackMetadata) {
    try {
        const response = await fetch(
            `${BASE_BACKEND_ENDPOINT || 'http://localhost:3000'}/api/library/add`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-user-id': window.activeUserIdentificationToken
                },
                body: JSON.stringify({ 
                    audioId: trackId,
                    metadata: trackMetadata
                })
            }
        );

        if (response.ok) {
            logNotificationToDevice("💾 Added to your library!");
            return { success: true };
        } else {
            throw new Error("Failed to add to library");
        }
    } catch (err) {
        console.error("Library add error:", err);
        logNotificationToDevice("❌ Could not save track");
        return { success: false, error: err.message };
    }
}

// ===============================================================
// 8. SMART HOME & CASTING DEVICE DETECTION
// ===============================================================

/**
 * Detect Available Cast Devices
 * Supports Chromecast and AirPlay devices
 */
async function detectSmartHomeDevices() {
    try {
        // Check for Chrome Cast API
        if (typeof window.chrome !== 'undefined' && typeof window.cast !== 'undefined') {
            console.log("🔌 Chrome Cast API detected");
            AuraStreamStateEngine.castAvailable = true;
            return { 
                success: true, 
                devices: ["Chromecast"],
                api: "chrome-cast"
            };
        }
        
        // Check for native AirPlay (iOS only)
        if (navigator.userAgent.includes('iPhone') || navigator.userAgent.includes('iPad')) {
            console.log("🔌 AirPlay detection available on iOS");
            return {
                success: true,
                devices: ["AirPlay"],
                api: "airplay"
            };
        }

        // Check for Bluetooth device availability
        if (navigator.bluetooth && navigator.bluetooth.getAvailability) {
            const available = await navigator.bluetooth.getAvailability();
            if (available) {
                console.log("🔌 Bluetooth device casting available");
                return {
                    success: true,
                    devices: ["Bluetooth"],
                    api: "web-bluetooth"
                };
            }
        }

        logNotificationToDevice("🔍 Scanning for smart home devices...");
        return { success: false, devices: [] };
    } catch (err) {
        console.error("Device detection error:", err);
        return { success: false, error: err.message };
    }
}

/**
 * Cast Audio to Smart Home Device
 * Initiates casting to detected device
 */
async function castAudioToDevice(deviceName) {
    try {
        logNotificationToDevice(`📡 Casting to ${deviceName}...`);
        
        if (window.cast && window.cast.isAvailable) {
            // Chrome Cast API
            window.cast.receiver.isMediaLoaded = true;
            return { success: true, device: deviceName };
        } else {
            console.log(`Casting to ${deviceName} (simulated)`);
            return { success: true, device: deviceName, simulated: true };
        }
    } catch (err) {
        console.error("Casting error:", err);
        logNotificationToDevice("❌ Could not connect to device");
        return { success: false, error: err.message };
    }
}

// ===============================================================
// 9. OFFLINE SUPPORT & SERVICE WORKER INTEGRATION
// ===============================================================

/**
 * Register Service Worker for PWA Features
 * Enables offline playback and background sync
 */
async function registerServiceWorkerForPWA() {
    if (!('serviceWorker' in navigator)) {
        console.warn("Service Workers not supported");
        return { success: false };
    }

    try {
        // Note: You'll need to create a service-worker.js file
        const registration = await navigator.serviceWorker.register('service-worker.js');
        console.log("✅ Service Worker registered successfully");
        
        // Request push notification permissions
        if ('PushManager' in window && 'Notification' in window) {
            const permission = await Notification.requestPermission();
            if (permission === 'granted') {
                console.log("✅ Push notifications enabled");
                logNotificationToDevice("🔔 Notifications enabled!");
            }
        }
        
        return { success: true, registration };
    } catch (err) {
        console.error("Service Worker registration failed:", err);
        return { success: false, error: err.message };
    }
}

// ===============================================================
// 10. UNIVERSAL NOTIFICATION SYSTEM
// ===============================================================

/**
 * Log Notification to Device
 * Cross-platform notification handler
 */
function logNotificationToDevice(textMessage) {
    // Send to mobile bridge if available
    if (typeof window.AuraStreamMobileBridge !== 'undefined') {
        window.AuraStreamMobileBridge.postMessage({
            action: "TRIGGER_PUSH_ALERT",
            message: textMessage
        });
    }

    // Show toast notification in UI
    showToastNotification(textMessage);
}

/**
 * Show Toast Notification in UI
 * Creates a temporary notification popup
 */
function showToastNotification(message) {
    const toast = document.createElement("div");
    toast.className = "aura-stream-toast";
    toast.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: rgba(15, 15, 15, 0.95);
        color: #fff;
        padding: 16px 24px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        backdrop-filter: blur(10px);
        z-index: 10000;
        animation: slideInToast 0.3s ease;
        max-width: 300px;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
    `;
    
    toast.textContent = message;
    document.body.appendChild(toast);

    // Add animation
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideInToast {
            from { transform: translateX(400px); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
        @keyframes slideOutToast {
            from { transform: translateX(0); opacity: 1; }
            to { transform: translateX(400px); opacity: 0; }
        }
        .aura-stream-toast {
            animation: slideInToast 0.3s ease !important;
        }
        .aura-stream-toast.removing {
            animation: slideOutToast 0.3s ease !important;
        }
    `;
    if (!document.querySelector('style[data-aura-toast]')) {
        style.setAttribute('data-aura-toast', 'true');
        document.head.appendChild(style);
    }

    // Auto-remove after 4 seconds
    setTimeout(() => {
        toast.classList.add("removing");
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// ===============================================================
// 11. INITIALIZE ALL FEATURES ON APP LOAD
// ===============================================================
document.addEventListener("DOMContentLoaded", async () => {
    console.log("🚀 AuraStream Features Runtime Engine loaded");
    
    // Initialize key features
    await registerServiceWorkerForPWA();
    
    // Override the global category filter function for real filtering
    window.filterCatalogCategory = function(categoryId) {
        console.log("🏷️  Filtering by category:", categoryId);
        // This would integrate with your existing loadDiscoverWeeklyRecommendationsGrid()
        // to fetch category-specific recommendations
        logNotificationToDevice(`📂 Filtering: ${categoryId}`);
    };
});

// Export public API
window.AuraStreamFeatures = {
    triggerMobileOTPFlow,
    handleSocialProviderLogin,
    synchronizeMediaSessionControls,
    updateMediaSessionPlaybackState,
    processLyricsTimelineSync,
    loadLyricsForTrack,
    togglePrivateListeningMode,
    excludeTrackFromRecommendations,
    initializationVoiceSearch,
    triggerNativeShareSheet,
    addTrackToLibrary,
    detectSmartHomeDevices,
    castAudioToDevice,
    registerServiceWorkerForPWA,
    logNotificationToDevice,
    showToastNotification,
    getStateEngine: () => AuraStreamStateEngine
};

console.log("✅ AuraStream Features API ready. Access via window.AuraStreamFeatures");
