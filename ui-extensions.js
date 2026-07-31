/**
 * AuraStream Ecosystem - UI & Layout Mobile Extension Engine
 * Injects mobile navigation, dual-header categories, and controls safely into the DOM.
 * Compatible with existing Musicc.js playback engine
 */
(function () {
    document.addEventListener("DOMContentLoaded", () => {
        // ===============================================================
        // 1. INJECT DUAL-HEADER DISCOVERY CATEGORY MATRIX
        // ===============================================================
        const mainContentArea = document.querySelector(".music-app-container") || document.body;
        if (mainContentArea) {
            const dualHeaderTabs = document.createElement("div");
            dualHeaderTabs.className = "dual-header-tabs";
            dualHeaderTabs.id = "dual-header-container";
            dualHeaderTabs.style.cssText = `
                display: flex;
                gap: 12px;
                padding: 16px;
                background: rgba(255,255,255,0.05);
                backdrop-filter: blur(10px);
                position: sticky;
                top: 0;
                z-index: 100;
                overflow-x: auto;
                border-bottom: 1px solid rgba(255,255,255,0.1);
            `;
            
            // Create category tabs that can filter recommendations
            const categories = [
                { id: 'all', label: 'All', emoji: '🎵' },
                { id: 'chill', label: 'Chill Vibes', emoji: '☕' },
                { id: 'workout', label: 'Workout', emoji: '💪' },
                { id: 'podcast', label: 'Podcasts', emoji: '🎙️' },
                { id: 'trending', label: 'Trending', emoji: '🔥' }
            ];
            
            categories.forEach((cat, idx) => {
                const tabDiv = document.createElement("div");
                tabDiv.className = "tab-header";
                tabDiv.setAttribute("data-cat", cat.id);
                tabDiv.style.cssText = `
                    cursor: pointer;
                    padding: 8px 16px;
                    border-radius: 20px;
                    color: #fff;
                    font-size: 0.9rem;
                    white-space: nowrap;
                    transition: all 0.3s ease;
                    border: 1px solid transparent;
                `;
                
                if (idx === 0) {
                    tabDiv.style.background = "#ff7675";
                    tabDiv.style.color = "#fff";
                    tabDiv.style.fontWeight = "600";
                }
                
                tabDiv.innerHTML = `${cat.emoji} ${cat.label}`;
                
                tabDiv.addEventListener("click", function(e) {
                    e.preventDefault();
                    // Remove active state from all tabs
                    dualHeaderTabs.querySelectorAll(".tab-header").forEach(t => {
                        t.style.background = "transparent";
                        t.style.color = "#fff";
                        t.style.fontWeight = "400";
                    });
                    
                    // Set active state on clicked tab
                    this.style.background = "#ff7675";
                    this.style.color = "#fff";
                    this.style.fontWeight = "600";
                    
                    // Call filter function if it exists
                    const categoryId = this.getAttribute("data-cat");
                    if (typeof window.filterCatalogCategory === "function") {
                        window.filterCatalogCategory(categoryId);
                    } else {
                        console.log("Category filter activated:", categoryId);
                    }
                });
                
                dualHeaderTabs.appendChild(tabDiv);
            });
            
            // Insert after search bar if it exists
            const searchBar = mainContentArea.querySelector(".search-bar-wrapper");
            if (searchBar && searchBar.nextSibling) {
                mainContentArea.insertBefore(dualHeaderTabs, searchBar.nextSibling);
            } else {
                mainContentArea.insertBefore(dualHeaderTabs, mainContentArea.firstChild);
            }
        }

        // ===============================================================
        // 2. INJECT BOTTOM NAVIGATION BAR FOR MOBILE VIEWPORTS (<768px)
        // ===============================================================
        const bottomNavBar = document.createElement("div");
        bottomNavBar.className = "mobile-bottom-nav";
        bottomNavBar.id = "mobile-nav-container";
        bottomNavBar.style.cssText = `
            position: fixed;
            bottom: 0;
            left: 0;
            right: 0;
            height: 60px;
            background: rgba(15, 15, 15, 0.95);
            backdrop-filter: blur(15px);
            border-top: 1px solid rgba(255,255,255,0.1);
            display: none;
            justify-content: space-around;
            align-items: center;
            z-index: 999;
            padding: 0 10px;
        `;
        
        bottomNavBar.innerHTML = `
            <div class="nav-item-mobile" onclick="switchView('discover')" style="color: #fff; text-align:center; font-size:11px; cursor:pointer; flex: 1; padding: 8px;">
                <div style="font-size: 24px;">🎵</div>
                <div style="margin-top: 2px;">Home</div>
            </div>
            <div class="nav-item-mobile" onclick="switchView('collaborative-hub')" style="color: #fff; text-align:center; font-size:11px; cursor:pointer; flex: 1; padding: 8px;">
                <div style="font-size: 24px;">👥</div>
                <div style="margin-top: 2px;">Shared</div>
            </div>
            <div class="nav-item-mobile" onclick="switchView('podcasts-deck')" style="color: #fff; text-align:center; font-size:11px; cursor:pointer; flex: 1; padding: 8px;">
                <div style="font-size: 24px;">📚</div>
                <div style="margin-top: 2px;">Library</div>
            </div>
            <div class="nav-item-mobile" id="mobile-voice-trigger" style="color: #ff7675; text-align:center; font-size:11px; cursor:pointer; flex: 1; padding: 8px;">
                <div style="font-size: 24px;">🎤</div>
                <div style="margin-top: 2px;">Voice</div>
            </div>
        `;
        
        document.body.appendChild(bottomNavBar);

        // ===============================================================
        // 3. RESPONSIVE LAYOUT HANDLER
        // ===============================================================
        const handleResponsiveLayout = () => {
            const isMobileViewport = window.innerWidth <= 768;
            
            if (isMobileViewport) {
                // Mobile layout
                bottomNavBar.style.display = "flex";
                const sidebar = document.querySelector(".sidebar");
                if (sidebar) sidebar.style.display = "none";
                
                // Adjust main container padding to avoid overlap with bottom nav
                const mainContainer = document.querySelector(".music-app-container");
                if (mainContainer) {
                    mainContainer.style.paddingBottom = "80px";
                }
                
                // Hide now-playing card on very small screens, or make it compact
                const nowPlayingCard = document.querySelector(".now-playing-card");
                if (nowPlayingCard && window.innerWidth < 480) {
                    nowPlayingCard.style.position = "fixed";
                    nowPlayingCard.style.bottom = "60px";
                    nowPlayingCard.style.left = "0";
                    nowPlayingCard.style.right = "0";
                    nowPlayingCard.style.borderRadius = "0";
                    nowPlayingCard.style.margin = "0";
                }
            } else {
                // Desktop layout
                bottomNavBar.style.display = "none";
                const sidebar = document.querySelector(".sidebar");
                if (sidebar) sidebar.style.display = "flex";
                
                const mainContainer = document.querySelector(".music-app-container");
                if (mainContainer) {
                    mainContainer.style.paddingBottom = "140px";
                }
                
                const nowPlayingCard = document.querySelector(".now-playing-card");
                if (nowPlayingCard) {
                    nowPlayingCard.style.position = "fixed";
                    nowPlayingCard.style.bottom = "0";
                    nowPlayingCard.style.left = "80px";
                    nowPlayingCard.style.right = "0";
                    nowPlayingCard.style.borderRadius = "16px 16px 0 0";
                    nowPlayingCard.style.margin = "0";
                }
            }
        };
        
        // Initial check and responsive listener
        window.addEventListener("resize", handleResponsiveLayout);
        setTimeout(() => handleResponsiveLayout(), 100); // Delay to ensure DOM is ready

        // ===============================================================
        // 4. MOBILE-SPECIFIC GESTURE SUPPORT
        // ===============================================================
        // Add swipe-to-navigate support for mobile
        let touchStartX = 0;
        let touchEndX = 0;
        
        document.addEventListener("touchstart", (e) => {
            touchStartX = e.changedTouches[0].screenX;
        }, false);
        
        document.addEventListener("touchend", (e) => {
            touchEndX = e.changedTouches[0].screenX;
            handleSwipeNavigation(touchStartX, touchEndX);
        }, false);
        
        function handleSwipeNavigation(startX, endX) {
            const swipeThreshold = 50;
            const diff = startX - endX;
            
            if (Math.abs(diff) > swipeThreshold) {
                // Implement swipe navigation if needed
                // This can trigger view switches or playlist navigation
                if (typeof window.handleSwipeNavigation === "function") {
                    window.handleSwipeNavigation(diff > 0 ? "left" : "right");
                }
            }
        }
    });

    // ===============================================================
    // PUBLIC API: Category Filtering (Hook for backend integration)
    // ===============================================================
    window.filterCatalogCategory = function(categoryId) {
        console.log("Filtering catalog by category:", categoryId);
        // This function can be overridden in features-runtime.js
        // to implement actual filtering logic
    };

    window.handleSwipeNavigation = function(direction) {
        console.log("Swipe navigation:", direction);
    };
})();
