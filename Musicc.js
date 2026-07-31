// ==========================================================================
// 1. SYSTEM GATEWAY DATA PARAMS & ARCHITECTURE TOKENS
// ==========================================================================
const BASE_BACKEND_ENDPOINT = "http://localhost:3000";
let activeUserIdentificationToken = "user-uuid-placeholder-from-database"; // Replace with signed user id context

let userConfiguredPlaybackQuality = "standard"; // 'standard' (MP3) or 'high' (FLAC Hi-Fi)
let targetAudioContext = null;
let activeAudioSourceNode = null;
let masterGainNormalizationNode = null;
let memoryDecodedAudioBuffer = null;

let audioTrackStartTime = 0;
let audioTrackTimeElapsed = 0;
let isAudioProcessingActive = false;
let realTimeTimelineClockInterval = null;

// ENHANCED QUEUE PROPERTIES
let platformActiveListeningQueue = [];
let platformShuffledListeningQueue = [];
let activeQueueIndexPointer = 0;
let isShuffleEngineEnabled = false;
let isRepeatEngineEnabled = false;
let currentlyActiveAudioCatalogItem = null;

function initializeHardwareAudioPipeline() {
    if (!targetAudioContext) {
        targetAudioContext = new (window.AudioContext || window.webkitAudioContext)();
        masterGainNormalizationNode = targetAudioContext.createGain();
        masterGainNormalizationNode.gain.value = 0.85; 
        masterGainNormalizationNode.connect(targetAudioContext.destination);
    }
}

// ==========================================================================
// 2. DATA INFRASTRUCTURE & OFFLINE SANDBOX ENGINE (INDEXEDDB CACHE)
// ==========================================================================
function openPlatformSandboxDatabase() {
    return new Promise((resolve, reject) => {
        const dbOpeningRequest = indexedDB.open("StarPlatformPremiumCache", 1);
        dbOpeningRequest.onupgradeneeded = event => {
            const dbInstance = event.target.result;
            dbInstance.createObjectStore("offline_tracks_cache"); // Stores binary blobs for offline playback
        };
        dbOpeningRequest.onsuccess = event => resolve(event.target.result);
        dbOpeningRequest.onerror = event => reject(event.target.error);
    });
}

async function writeTrackToOfflineCache(trackId, audioBinaryDataBuffer) {
    try {
        const db = await openPlatformSandboxDatabase();
        const transactionStore = db.transaction("offline_tracks_cache", "readwrite");
        transactionStore.objectStore("offline_tracks_cache").put(audioBinaryDataBuffer, trackId);
    } catch (err) { console.warn("Offline allocation cache layer bypassed:", err); }
}

async function readTrackFromOfflineCache(trackId) {
    const db = await openPlatformSandboxDatabase();
    return new Promise((resolve) => {
        const transactionStore = db.transaction("offline_tracks_cache", "readonly");
        const fetchRequest = transactionStore.objectStore("offline_tracks_cache").get(trackId);
        fetchRequest.onsuccess = () => resolve(fetchRequest.result);
        fetchRequest.onerror = () => resolve(null);
    });
}

// ==========================================================================
// 3. MEDIA PROCESSING PIPELINE & QUALITY DISTRIBUTOR ENGINE
// ==========================================================================
async function playCatalogAsset(catalogItem) {
    initializeHardwareAudioPipeline();
    shutdownActiveAudioEngineProcess();

    currentlyActiveAudioCatalogItem = catalogItem;
    document.getElementById("songTitle").textContent = catalogItem.title;
    document.getElementById("songArtist").textContent = catalogItem.artist_or_host || catalogItem.artist;
    document.getElementById("albumArt").src = catalogItem.cover_image_url || catalogItem.image;

    let targetPlaybackBinaryBuffer = null;

    // Premium Offline Framework Check: Try to fetch from browser memory cache first
    const offlineCacheMatch = await readTrackFromOfflineCache(catalogItem.id);
    if (offlineCacheMatch) {
        console.log("💾 Asset retrieved from local secure cache (Offline Mode Active).");
        targetPlaybackBinaryBuffer = offlineCacheMatch.slice(0);
    } else {
        // Online Routing: Pull streaming URL from Express Backend proxy gateway router
        try {
            const endpointUrl = `${BASE_BACKEND_ENDPOINT}/api/stream/${catalogItem.id}?quality=${userConfiguredPlaybackQuality}`;
            const serverResponse = await fetch(endpointUrl, {
                headers: { 'x-user-id': activeUserIdentificationToken }
            });

            if (!serverResponse.ok) {
                const faultPayload = await serverResponse.json();
                alert(`Playback Error: ${faultPayload.error}`);
                return;
            }

            const dataMap = await serverResponse.json();
            const binaryPayloadStream = await fetch(dataMap.audio_url);
            targetPlaybackBinaryBuffer = await binaryPayloadStream.arrayBuffer();

            // Premium Offline Capability: Background save the file for disconnected listening compatibility
            await writeTrackToOfflineCache(catalogItem.id, targetPlaybackBinaryBuffer.slice(0));
        } catch (networkErr) {
            console.error("Audio streaming retrieval pipeline dropped:", networkErr);
            return;
        }
    }

    // Decode and start hardware playback nodes
    targetAudioContext.decodeAudioData(targetPlaybackBinaryBuffer, (decodedBuffer) => {
        memoryDecodedAudioBuffer = decodedBuffer;
        document.getElementById("trackDurationTracker").textContent = formatTimeDisplay(decodedBuffer.duration);
        executeAudioSourceBufferNode(0);
    }, (err) => console.error("Hardware framework audio decoding fault exception:", err));

    if (catalogItem.media_type === 'podcast_episode') {
        renderPodcastCommentsInterfacePanel(catalogItem.id);
    } else {
        document.getElementById("podcastCommentsSandbox").style.display = "none";
    }
}

function executeAudioSourceBufferNode(offsetSeconds) {
    if (!memoryDecodedAudioBuffer) return;

    activeAudioSourceNode = targetAudioContext.createBufferSource();
    activeAudioSourceNode.buffer = memoryDecodedAudioBuffer;

    // AUDIO NORMALIZATION MATH ENGINE
    // Scans audio samples data arrays to scale volume nodes securely
    const peakCalculatedAmplitude = measureTrackPeakAmplitudeThreshold(memoryDecodedAudioBuffer);
    const calibrationScaler = 1.0 / Math.max(0.01, peakCalculatedAmplitude);
    masterGainNormalizationNode.gain.value = Math.min(1.1, calibrationScaler * 0.75);

    activeAudioSourceNode.connect(masterGainNormalizationNode);
    audioTrackStartTime = targetAudioContext.currentTime - offsetSeconds;
    activeAudioSourceNode.start(0, offsetSeconds);

    isAudioProcessingActive = true;
    updatePlayPauseButtonUIState(true);
    orchestrateProgressTimerLoop(true);
}

function shutdownActiveAudioEngineProcess() {
    if (activeAudioSourceNode && isAudioProcessingActive) {
        activeAudioSourceNode.stop();
        activeAudioSourceNode.disconnect();
    }
    isAudioProcessingActive = false;
    orchestrateProgressTimerLoop(false);
    updatePlayPauseButtonUIState(false);
}

function measureTrackPeakAmplitudeThreshold(audioBuffer) {
    let globalPeak = 0.0;
    for (let channel = 0; channel < audioBuffer.numberOfChannels; channel++) {
        const sampleData = audioBuffer.getChannelData(channel);
        for (let i = 0; i < sampleData.length; i++) {
            const absoluteSampleValue = Math.abs(sampleData[i]);
            if (absoluteSampleValue > globalPeak) globalPeak = absoluteSampleValue;
        }
    }
    return globalPeak;
}

// ==========================================================================
// 4. REVAMPED QUALITY CONFIGURATION & ENHANCED QUEUE MANAGEMENT ENGINES
// ==========================================================================
function setStreamQualityProfile(selectedQuality) {
    userConfiguredPlaybackQuality = selectedQuality;
    document.getElementById("qualityBtnStandard").classList.toggle("active", selectedQuality === 'standard');
    document.getElementById("qualityBtnHiFi").classList.toggle("active", selectedQuality === 'high');
    
    // Smooth Transition: Instantly restart current audio track with upgraded stream format profile configuration
    if (currentlyActiveAudioCatalogItem) {
        const timeSnapshot = audioTrackTimeElapsed;
        playCatalogAsset(currentlyActiveAudioCatalogItem).then(() => {
            shutdownActiveAudioEngineProcess();
            audioTrackTimeElapsed = timeSnapshot;
            executeAudioSourceBufferNode(timeSnapshot);
        });
    }
}

function toggleQueueShuffleEngine() {
    isShuffleEngineEnabled = !isShuffleEngineEnabled;
    const shuffleBtn = document.getElementById("queueShuffleBtn");
    shuffleBtn.style.color = isShuffleEngineEnabled ? "var(--accent-color)" : "inherit";
    
    if (isShuffleEngineEnabled) {
        // Generate a pseudo-randomized index sequence array mapper
        platformShuffledListeningQueue = [...platformActiveListeningQueue]
            .map((track, originalIdx) => ({ track, originalIdx }))
            .sort(() => Math.random() - 0.5);
    }
}

function toggleQueueRepeatEngine() {
    isRepeatEngineEnabled = !isRepeatEngineEnabled;
    const repeatBtn = document.getElementById("queueRepeatBtn");
    repeatBtn.style.color = isRepeatEngineEnabled ? "var(--accent-color)" : "inherit";
}

function playNextTrackIndex() {
    if (isRepeatEngineEnabled) {
        audioTrackTimeElapsed = 0;
        executeAudioSourceBufferNode(0);
        return;
    }

    if (isShuffleEngineEnabled && platformShuffledListeningQueue.length > 0) {
        activeQueueIndexPointer = (activeQueueIndexPointer + 1) % platformShuffledListeningQueue.length;
        playCatalogAsset(platformShuffledListeningQueue[activeQueueIndexPointer].track);
    } else if (activeQueueIndexPointer + 1 < platformActiveListeningQueue.length) {
        activeQueueIndexPointer++;
        playCatalogAsset(platformActiveListeningQueue[activeQueueIndexPointer]);
    }
}

function playPreviousTrackIndex() {
    if (activeQueueIndexPointer - 1 >= 0) {
        activeQueueIndexPointer--;
        const nextAsset = isShuffleEngineEnabled ? platformShuffledListeningQueue[activeQueueIndexPointer].track : platformActiveListeningQueue[activeQueueIndexPointer];
        playCatalogAsset(nextAsset);
    }
}

// ==========================================================================
// 5. ALGORITHMIC TASTE RECOMMENDATION PROFILE EXCLUSIONS
// ==========================================================================
async function excludeActiveTrackFromAlgorithmicTasteProfile() {
    if (!currentlyActiveAudioCatalogItem) return;
    try {
        const response = await fetch(`${BASE_BACKEND_ENDPOINT}/api/recommendations/exclude`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user-id': activeUserIdentificationToken },
            body: JSON.stringify({ audioId: currentlyActiveAudioCatalogItem.id })
        });
        if (response.ok) {
            alert("Taste Exclusion Filter Applied. This asset will not influence your Discover Weekly profile recommendations configuration markers.");
            playNextTrackIndex(); // Auto-advance to clear out excluded track from current active node
            loadDiscoverWeeklyRecommendationsGrid();
        }
    } catch (err) { console.error("Taste exclusion interface error:", err); }
}

// ==========================================================================
// 6. SYNCHRONIZATION RUNTIMES, TIME FORMATTERS & INTERFACE SWITCHERS
// ==========================================================================
function orchestrateProgressTimerLoop(startPolling) {
    clearInterval(realTimeTimelineClockInterval);
    if (!startPolling) return;

    const seeker = document.getElementById("mainSeeker");
    const elapsedLabel = document.getElementById("timeElapsedTracker");

    realTimeTimelineClockInterval = setInterval(() => {
        if (!isAudioProcessingActive || !memoryDecodedAudioBuffer) return;
        audioTrackTimeElapsed = targetAudioContext.currentTime - audioTrackStartTime;
        
        const progressPercent = (audioTrackTimeElapsed / memoryDecodedAudioBuffer.duration) * 100;
        seeker.value = progressPercent;
        elapsedLabel.textContent = formatTimeDisplay(audioTrackTimeElapsed);

        if (audioTrackTimeElapsed >= memoryDecodedAudioBuffer.duration) {
            playNextTrackIndex();
        }
    }, 250);
}

function formatTimeDisplay(secondsCount) {
    const mins = Math.floor(secondsCount / 60);
    const secs = Math.floor(secondsCount % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function updatePlayPauseButtonUIState(isPlaying) {
    const icon = document.querySelector("#masterPlayPause i");
    if (icon) icon.className = isPlaying ? "fas fa-pause-circle" : "fas fa-circle-play";
}

function switchView(viewIdentity) {
    document.querySelectorAll(".app-view").forEach(v => v.style.display = "none");
    document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));

    document.getElementById(`view-${viewIdentity}`).style.display = "block";
    const navItem = document.getElementById(`nav-${viewIdentity.split('-')[0]}`);
    if (navItem) navItem.classList.add("active");
}

// ==========================================================================
// 7. INITIALIZATION RUNTIMES & BOOTSTRAP ASSEMBLERS
// ==========================================================================
async function loadDiscoverWeeklyRecommendationsGrid() {
    const grid = document.getElementById("recommendationsContainerGrid");
    if (!grid) return;
    try {
        const response = await fetch(`${BASE_BACKEND_ENDPOINT}/api/recommendations/discover`, {
            headers: { 'x-user-id': activeUserIdentificationToken }
        });
        const data = await response.json();
        
        grid.innerHTML = "";
        platformActiveListeningQueue = data.tracks || [];

        platformActiveListeningQueue.forEach((track, index) => {
            const card = document.createElement("div");
            card.className = "song-card";
            card.onclick = () => { activeQueueIndexPointer = index; playCatalogAsset(track); };
            card.innerHTML = `
                <div class="image-wrapper"><img src="${track.cover_image_url || 'https://via.placeholder.com/150'}" alt="Cover"></div>
                <h5 class="truncate-text">${track.title}</h5>
                <p class="truncate-text artist-label">${track.artist_or_host}</p>
            `;
            grid.appendChild(card);
        });
    } catch (err) { console.error("Error populating recommendation tracks matrix maps:", err); }
}

document.addEventListener("DOMContentLoaded", () => {
    loadDiscoverWeeklyRecommendationsGrid();

    // Bind playback hardware event maps smoothly
    document.getElementById("masterPlayPause").addEventListener("click", () => {
        if (!memoryDecodedAudioBuffer) return;
        if (isAudioProcessingActive) {
            audioTrackTimeElapsed = targetAudioContext.currentTime - audioTrackStartTime;
            shutdownActiveAudioEngineProcess();
        } else {
            executeAudioSourceBufferNode(audioTrackTimeElapsed);
        }
    });

    document.getElementById("mainSeeker").addEventListener("input", (e) => {
        if (!memoryDecodedAudioBuffer) return;
        const targetPercent = e.target.value;
        const jumpTargetTimeSeconds = (targetPercent / 100) * memoryDecodedAudioBuffer.duration;
        shutdownActiveAudioEngineProcess();
        audioTrackTimeElapsed = jumpTargetTimeSeconds;
        executeAudioSourceBufferNode(jumpTargetTimeSeconds);
    });
});