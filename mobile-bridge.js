/**
 * AuraStream Ecosystem - Universal Platform Native Pipeline Bridge Wrapper
 * Synchronizes browser runtime sandboxes with Android/iOS WebViews and native modules
 * Supports Cordova, Capacitor, and Progressive Web App setups
 */

const AuraStreamMobileBridge = {
    /**
     * Post a message to the native platform layer
     * Handles iOS (WebKit), Android (AndroidBridge), and PWA fallbacks
     */
    postMessage: function (payload) {
        try {
            // Validate payload
            if (!payload || typeof payload !== 'object') {
                console.error("Invalid payload structure");
                return { success: false, error: "Invalid payload" };
            }

            // iOS WebKit Bridge (Cordova/Capacitor)
            if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.cordova) {
                try {
                    window.webkit.messageHandlers.cordova.postMessage(JSON.stringify(payload));
                    console.log("📱 Message sent to iOS native layer:", payload.action);
                    return { success: true, platform: "ios" };
                } catch (err) {
                    console.error("iOS bridge error:", err);
                }
            }

            // Android Bridge (Cordova/Capacitor)
            if (window.AndroidBridge && typeof window.AndroidBridge.receiveWebPayload === 'function') {
                try {
                    window.AndroidBridge.receiveWebPayload(JSON.stringify(payload));
                    console.log("🤖 Message sent to Android native layer:", payload.action);
                    return { success: true, platform: "android" };
                } catch (err) {
                    console.error("Android bridge error:", err);
                }
            }

            // Capacitor Bridge
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('App')) {
                try {
                    window.Capacitor.Plugins.App.addListener('pause', () => {
                        console.log("🔄 App paused");
                    });
                    console.log("📱 Capacitor bridge available");
                    return { success: true, platform: "capacitor" };
                } catch (err) {
                    console.error("Capacitor error:", err);
                }
            }

            // PWA Fallback
            console.log("💻 PWA local execution (no native bridge):", payload);
            return { success: true, platform: "pwa", fallback: true };

        } catch (exception) {
            console.error("Fatal cross-boundary pipeline processing error:", exception);
            return { success: false, error: exception.message, platform: "unknown" };
        }
    },

    /**
     * Request device capabilities/permissions
     */
    requestCapability: function (capabilityName) {
        const payload = {
            action: "REQUEST_CAPABILITY",
            capability: capabilityName,
            timestamp: Date.now()
        };

        return this.postMessage(payload);
    },

    /**
     * Get platform information
     */
    getPlatformInfo: function () {
        return {
            userAgent: navigator.userAgent,
            platform: navigator.platform,
            isMobile: /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent),
            language: navigator.language,
            onLine: navigator.onLine,
            memory: navigator.deviceMemory ? `${navigator.deviceMemory}GB` : "unknown",
            cores: navigator.hardwareConcurrency || "unknown"
        };
    }
};

// ===============================================================
// 1. NATIVE NOTIFICATION SYSTEM
// ===============================================================

/**
 * Send Native Push Notification
 * Uses platform-specific push notification APIs
 */
function sendNativePushNotification(options) {
    const {
        title = "AuraStream",
        body = "Notification",
        icon = "https://via.placeholder.com/128",
        badge = "https://via.placeholder.com/48",
        tag = "aura-notification",
        requireInteraction = false
    } = options;

    const payload = {
        action: "SEND_PUSH_NOTIFICATION",
        notification: {
            title,
            body,
            icon,
            badge,
            tag,
            requireInteraction
        },
        timestamp: Date.now()
    };

    AuraStreamMobileBridge.postMessage(payload);

    // Also try Web Notification API if available
    if ('Notification' in window && Notification.permission === 'granted') {
        try {
            new Notification(title, {
                body,
                icon,
                badge,
                tag,
                requireInteraction
            });
        } catch (err) {
            console.warn("Notification API error:", err);
        }
    }
}

// ===============================================================
// 2. DEVICE SENSOR & MOTION INTEGRATION
// ===============================================================

/**
 * Initialize Device Motion Tracking
 * Handles shake-to-control and orientation-aware playback
 */
function initializeDeviceMotionTracking() {
    // Shake detection for skip/shuffle controls
    let lastX = 0, lastY = 0, lastZ = 0;
    let lastTime = 0;
    const SHAKE_THRESHOLD = 50;

    if (window.DeviceMotionEvent) {
        window.addEventListener('devicemotion', (event) => {
            const x = event.accelerationIncludingGravity.x;
            const y = event.accelerationIncludingGravity.y;
            const z = event.accelerationIncludingGravity.z;
            const currTime = event.timestamp;
            const diffTime = currTime - lastTime;

            if (diffTime > 100) {
                const speed = Math.abs(x + y + z - lastX - lastY - lastZ) / diffTime * 10000;

                if (speed > SHAKE_THRESHOLD) {
                    console.log("📱 Device shake detected - speed:", speed);
                    
                    // Trigger action: skip track on shake
                    if (typeof window.playNextTrackIndex === 'function') {
                        console.log("⏭️  Skipping track (shake)");
                        window.playNextTrackIndex();
                    }

                    AuraStreamMobileBridge.postMessage({
                        action: "DEVICE_SHAKE_DETECTED",
                        intensity: speed,
                        timestamp: currTime
                    });
                }

                lastX = x;
                lastY = y;
                lastZ = z;
                lastTime = currTime;
            }
        });

        console.log("✅ Device motion tracking enabled");
    } else {
        console.warn("Device Motion API not supported");
    }
}

/**
 * Initialize Device Orientation Tracking
 * Adapts layout based on device orientation
 */
function initializeDeviceOrientationTracking() {
    if (window.DeviceOrientationEvent) {
        window.addEventListener('orientationchange', () => {
            const orientation = window.innerHeight > window.innerWidth ? 'portrait' : 'landscape';
            console.log("📱 Device orientation:", orientation);

            AuraStreamMobileBridge.postMessage({
                action: "ORIENTATION_CHANGED",
                orientation,
                timestamp: Date.now()
            });

            // Trigger UI adjustment if handler exists
            if (typeof window.handleOrientationChange === 'function') {
                window.handleOrientationChange(orientation);
            }
        });

        console.log("✅ Device orientation tracking enabled");
    }
}

// ===============================================================
// 3. NETWORK STATUS MONITORING
// ===============================================================

/**
 * Monitor Network Status
 * Tracks online/offline status and connection type
 */
function monitorNetworkStatus() {
    // Online/Offline events
    window.addEventListener('online', () => {
        console.log("🟢 Device is ONLINE");
        
        AuraStreamMobileBridge.postMessage({
            action: "NETWORK_STATUS_CHANGED",
            status: "online",
            timestamp: Date.now()
        });

        showNetworkStatus("🟢 Back Online", "#4CAF50");
    });

    window.addEventListener('offline', () => {
        console.log("🔴 Device is OFFLINE");
        
        AuraStreamMobileBridge.postMessage({
            action: "NETWORK_STATUS_CHANGED",
            status: "offline",
            timestamp: Date.now()
        });

        showNetworkStatus("🔴 Connection Lost", "#f44336");
    });

    // Network Information API (if available)
    if ('connection' in navigator || 'mozConnection' in navigator || 'webkitConnection' in navigator) {
        const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

        connection.addEventListener('change', () => {
            const effectiveType = connection.effectiveType; // '4g', '3g', '2g', 'slow-2g'
            console.log("📶 Network type changed:", effectiveType);

            AuraStreamMobileBridge.postMessage({
                action: "NETWORK_TYPE_CHANGED",
                effectiveType,
                timestamp: Date.now()
            });
        });

        console.log("✅ Network monitoring enabled. Current:", connection.effectiveType);
    }
}

/**
 * Show Network Status UI
 */
function showNetworkStatus(message, color) {
    const statusIndicator = document.querySelector("[data-network-status]");
    if (statusIndicator) {
        statusIndicator.textContent = message;
        statusIndicator.style.color = color;
        statusIndicator.style.display = "block";

        setTimeout(() => {
            statusIndicator.style.display = "none";
        }, 5000);
    }
}

// ===============================================================
// 4. LOCAL STORAGE & SYNC INTEGRATION
// ===============================================================

/**
 * Sync Data with Native Platform Storage
 * Uses SQLite on native apps, IndexedDB on web
 */
async function syncDataWithNativePlatform(storageKey, data) {
    const payload = {
        action: "SYNC_LOCAL_STORAGE",
        storageKey,
        data: JSON.stringify(data),
        timestamp: Date.now()
    };

    AuraStreamMobileBridge.postMessage(payload);

    // Also sync to IndexedDB for web
    try {
        const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open('AuraStreamSyncDB', 1);
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
            request.onupgradeneeded = () => {
                request.result.createObjectStore('syncedData');
            };
        });

        const tx = db.transaction('syncedData', 'readwrite');
        tx.objectStore('syncedData').put(data, storageKey);

        console.log("✅ Data synced to platform:", storageKey);
        return { success: true };
    } catch (err) {
        console.error("Sync error:", err);
        return { success: false, error: err.message };
    }
}

/**
 * Retrieve Synced Data from Native Platform
 */
async function retrieveNativeSyncedData(storageKey) {
    try {
        const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open('AuraStreamSyncDB', 1);
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
        });

        const tx = db.transaction('syncedData', 'readonly');
        const data = await new Promise((resolve) => {
            const request = tx.objectStore('syncedData').get(storageKey);
            request.onsuccess = () => resolve(request.result);
        });

        return { success: true, data };
    } catch (err) {
        console.error("Retrieve sync error:", err);
        return { success: false, error: err.message };
    }
}

// ===============================================================
// 5. BACKGROUND SYNC & TASK SCHEDULING
// ===============================================================

/**
 * Register Background Sync Task
 * Uses Web Background Sync API for deferred operations
 */
async function registerBackgroundSyncTask(taskName, taskData) {
    if (!('serviceWorker' in navigator) || !('SyncManager' in window)) {
        console.warn("Background Sync API not supported");
        return { success: false, reason: "API not supported" };
    }

    try {
        const registration = await navigator.serviceWorker.ready;

        // Store task data in IndexedDB
        await syncDataWithNativePlatform(`bgSync_${taskName}`, taskData);

        // Register sync event
        await registration.sync.register(taskName);

        console.log("✅ Background sync task registered:", taskName);
        return { success: true, taskName };
    } catch (err) {
        console.error("Background sync registration error:", err);
        return { success: false, error: err.message };
    }
}

// ===============================================================
// 6. REQUEST NOTIFICATION & PERMISSION HANDLERS
// ===============================================================

/**
 * Request Native Notification Permission
 * Handles iOS and Android notification permissions
 */
async function requestNativeNotificationPermission() {
    try {
        // Request Web Notification permission first
        if ('Notification' in window && Notification.permission === 'default') {
            const permission = await Notification.requestPermission();

            if (permission === 'granted') {
                console.log("✅ Notification permission granted");
                logNotificationToDevice("🔔 Notifications enabled!");

                // Also request on native side
                AuraStreamMobileBridge.postMessage({
                    action: "REQUEST_NOTIFICATION_PERMISSION",
                    timestamp: Date.now()
                });

                return { success: true, permission: 'granted' };
            } else {
                console.log("⛔ Notification permission denied");
                return { success: false, permission: 'denied' };
            }
        }

        return { success: true, permission: Notification.permission };
    } catch (err) {
        console.error("Permission request error:", err);
        return { success: false, error: err.message };
    }
}

/**
 * Request Camera/Microphone Permissions
 */
async function requestMediaPermission(mediaType) {
    // mediaType: 'camera' or 'microphone'
    try {
        const constraints = mediaType === 'camera' 
            ? { video: true } 
            : { audio: true };

        await navigator.mediaDevices.getUserMedia(constraints);

        console.log(`✅ ${mediaType} permission granted`);
        AuraStreamMobileBridge.postMessage({
            action: "MEDIA_PERMISSION_GRANTED",
            mediaType,
            timestamp: Date.now()
        });

        return { success: true, mediaType };
    } catch (err) {
        console.error(`${mediaType} permission error:`, err);
        return { success: false, error: err.message };
    }
}

// ===============================================================
// 7. INITIALIZE ALL MOBILE FEATURES
// ===============================================================
document.addEventListener("DOMContentLoaded", () => {
    console.log("🚀 AuraStream Mobile Bridge loaded");
    console.log("📱 Platform info:", AuraStreamMobileBridge.getPlatformInfo());

    // Initialize mobile-specific features
    initializeDeviceMotionTracking();
    initializeDeviceOrientationTracking();
    monitorNetworkStatus();

    // Request notification permission on startup (optional)
    // requestNativeNotificationPermission();

    // Test message to native layer
    AuraStreamMobileBridge.postMessage({
        action: "BRIDGE_READY",
        appVersion: "1.0.0",
        timestamp: Date.now()
    });
});

// ===============================================================
// PUBLIC API EXPORT
// ===============================================================
window.AuraStreamMobileBridge = AuraStreamMobileBridge;

window.AuraStreamMobileAPI = {
    sendNativePushNotification,
    initializeDeviceMotionTracking,
    initializeDeviceOrientationTracking,
    monitorNetworkStatus,
    syncDataWithNativePlatform,
    retrieveNativeSyncedData,
    registerBackgroundSyncTask,
    requestNativeNotificationPermission,
    requestMediaPermission,
    getPlatformInfo: () => AuraStreamMobileBridge.getPlatformInfo()
};

console.log("✅ AuraStream Mobile API ready. Access via window.AuraStreamMobileAPI");
