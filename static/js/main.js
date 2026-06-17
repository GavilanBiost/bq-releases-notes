// Global State variables
let releaseEntries = [];
let tweetedItemIds = new Set();
let activeFilter = 'all';
let activeStatusFilter = 'all';
let searchQuery = '';

// SVG Progress Ring calculation details
const CIRCUMFERENCE = 2 * Math.PI * 12; // 75.398

// DOM elements
const feedContainer = document.getElementById('feed-container');
const searchInput = document.getElementById('search-input');
const btnClearSearch = document.getElementById('btn-clear-search');
const filtersContainer = document.getElementById('filters-container');
const btnRefresh = document.getElementById('btn-refresh');
const refreshIcon = document.getElementById('refresh-icon');
const btnExportCsv = document.getElementById('btn-export-csv');
const btnThemeToggle = document.getElementById('btn-theme-toggle');
const themeIcon = document.getElementById('theme-icon');

const tweetModal = document.getElementById('tweet-modal');
const btnCloseModal = document.getElementById('btn-close-modal');
const tweetTextarea = document.getElementById('tweet-text');
const btnCopyTweet = document.getElementById('btn-copy-tweet');
const btnPublishTweet = document.getElementById('btn-publish-tweet');
const charCountText = document.getElementById('char-count');
const progressCircle = document.getElementById('progress-circle');

const tweetsHistoryContainer = document.getElementById('tweets-history');
const toastElement = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');

const statusFiltersContainer = document.getElementById('status-filters-container');
const btnClearHistory = document.getElementById('btn-clear-history');
const btnScrollTop = document.getElementById('btn-scroll-top');

// Stats DOM elements
const statTotal = document.getElementById('stat-total').querySelector('.stat-num');
const statFeatures = document.getElementById('stat-features').querySelector('.stat-num');
const statIssues = document.getElementById('stat-issues').querySelector('.stat-num');
const statAnnouncements = document.getElementById('stat-announcements').querySelector('.stat-num');

// Active item being tweeted
let activeTweetItem = null;

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    initApp();
    setupEventListeners();
});

async function initApp() {
    // Initialize Theme from localStorage
    const savedTheme = localStorage.getItem('theme') || 'dark';
    if (savedTheme === 'light') {
        document.body.classList.add('light-theme');
        if (themeIcon) {
            themeIcon.className = 'fa-solid fa-moon';
        }
    }

    // Initialize character counter ring
    if (progressCircle) {
        progressCircle.style.strokeDasharray = `${CIRCUMFERENCE} ${CIRCUMFERENCE}`;
        progressCircle.style.strokeDashoffset = CIRCUMFERENCE;
    }
    
    showSkeletons();
    
    try {
        // Fetch tweet history first to know which ones are already tweeted
        await fetchTweetHistory();
        // Fetch release notes
        await fetchReleases(false);
    } catch (error) {
        showErrorState("Error al iniciar la aplicación. Por favor, recarga.");
        console.error(error);
    }
}

function setupEventListeners() {
    // Refresh button
    btnRefresh.addEventListener('click', () => {
        fetchReleases(true);
    });

    // Search input
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        if (searchQuery.length > 0) {
            btnClearSearch.style.display = 'block';
        } else {
            btnClearSearch.style.display = 'none';
        }
        renderFeed();
    });

    // Clear search button
    btnClearSearch.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        btnClearSearch.style.display = 'none';
        renderFeed();
        searchInput.focus();
    });

    // Filter pills
    filtersContainer.addEventListener('click', (e) => {
        const pill = e.target.closest('.filter-pill');
        if (!pill) return;
        
        // Remove active class from all pills
        document.querySelectorAll('.filter-pill').forEach(btn => btn.classList.remove('active'));
        pill.classList.add('active');
        
        activeFilter = pill.getAttribute('data-filter');
        renderFeed();
    });

    // Modal Close
    btnCloseModal.addEventListener('click', () => {
        tweetModal.close();
    });

    // Modal click outside fallback for Safari/older browsers (Light dismiss)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
        tweetModal.addEventListener('click', (event) => {
            if (event.target !== tweetModal) return;
            
            const rect = tweetModal.getBoundingClientRect();
            const isClickInside = (
                rect.top <= event.clientY &&
                event.clientY <= rect.top + rect.height &&
                rect.left <= event.clientX &&
                event.clientX <= rect.left + rect.width
            );
            
            if (!isClickInside) {
                tweetModal.close();
            }
        });
    }

    // Modal textarea dynamic character counter
    tweetTextarea.addEventListener('input', updateCharCounter);

    // Copy tweet button
    btnCopyTweet.addEventListener('click', () => {
        const text = tweetTextarea.value;
        navigator.clipboard.writeText(text)
            .then(() => {
                showToast("¡Tuit copiado al portapapeles!", "success");
            })
            .catch(err => {
                console.error("Error al copiar texto: ", err);
                showToast("No se pudo copiar el texto", "error");
            });
    });

    // Publish tweet button
    btnPublishTweet.addEventListener('click', publishAndRegisterTweet);

    // Export CSV button
    if (btnExportCsv) {
        btnExportCsv.addEventListener('click', exportToCSV);
    }

    // Theme toggle button
    if (btnThemeToggle) {
        btnThemeToggle.addEventListener('click', toggleTheme);
    }

    // Status filter pills click listener
    if (statusFiltersContainer) {
        statusFiltersContainer.addEventListener('click', (e) => {
            const pill = e.target.closest('.filter-pill');
            if (!pill) return;
            
            document.querySelectorAll('#status-filters-container .filter-pill').forEach(btn => btn.classList.remove('active'));
            pill.classList.add('active');
            
            activeStatusFilter = pill.getAttribute('data-status');
            renderFeed();
        });
    }

    // Clear history button listener
    if (btnClearHistory) {
        btnClearHistory.addEventListener('click', clearTweetHistory);
    }

    // Scroll back to top button listener
    if (btnScrollTop) {
        btnScrollTop.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    // Window scroll listener for Scroll to Top visibility
    window.addEventListener('scroll', () => {
        if (window.scrollY > 300) {
            btnScrollTop.classList.add('show');
        } else {
            btnScrollTop.classList.remove('show');
        }
    });
}

// ==========================================================================
// Data Fetching Functions
// ==========================================================================

async function fetchReleases(forceRefresh = false) {
    if (forceRefresh) {
        refreshIcon.classList.add('spinning');
        btnRefresh.disabled = true;
        showSkeletons();
    }
    
    try {
        const response = await fetch(`/api/releases?refresh=${forceRefresh}`);
        const result = await response.json();
        
        if (result.status === 'success') {
            releaseEntries = result.data;
            calculateStats();
            renderFeed();
            if (forceRefresh) {
                showToast("Notas de la versión actualizadas con éxito.", "success");
            }
        } else {
            throw new Error(result.message || "Error desconocido del servidor");
        }
    } catch (error) {
        console.error("Error fetching release notes:", error);
        showErrorState("No se pudieron cargar las notas de la versión. Revisa tu conexión de red.");
        showToast("Error de conexión al actualizar el feed.", "error");
    } finally {
        if (forceRefresh) {
            refreshIcon.classList.remove('spinning');
            btnRefresh.disabled = false;
        }
    }
}

async function fetchTweetHistory() {
    try {
        const response = await fetch('/api/tweets');
        const result = await response.json();
        
        if (result.status === 'success') {
            tweetedItemIds = new Set(result.data.map(t => t.item_id));
            renderTweetHistory(result.data);
        }
    } catch (error) {
        console.error("Error fetching tweet history:", error);
    }
}

// ==========================================================================
// Render & DOM Manipulation
// ==========================================================================

function showSkeletons() {
    feedContainer.innerHTML = '';
    for (let i = 0; i < 3; i++) {
        const skeletonGroup = document.createElement('div');
        skeletonGroup.className = 'skeleton-date-group';
        skeletonGroup.innerHTML = `
            <div class="skeleton-header shimmer"></div>
            <div class="release-cards">
                <div class="skeleton-card shimmer"></div>
                <div class="skeleton-card shimmer"></div>
            </div>
        `;
        feedContainer.appendChild(skeletonGroup);
    }
}

function showErrorState(message) {
    feedContainer.innerHTML = `
        <div class="no-results-state">
            <i class="fa-solid fa-circle-exclamation" style="color: var(--color-issue);"></i>
            <h3>Algo salió mal</h3>
            <p>${message}</p>
            <button class="btn btn-secondary" onclick="window.location.reload()"><i class="fa-solid fa-arrows-rotate"></i> Reintentar</button>
        </div>
    `;
}

function calculateStats() {
    let total = 0;
    let features = 0;
    let issues = 0;
    let announcements = 0;

    releaseEntries.forEach(entry => {
        entry.items.forEach(item => {
            total++;
            const typeLower = item.type.toLowerCase();
            if (typeLower === 'feature') features++;
            else if (typeLower === 'issue') issues++;
            else if (typeLower === 'announcement' || typeLower === 'deprecation') announcements++;
        });
    });

    statTotal.textContent = total;
    statFeatures.textContent = features;
    statIssues.textContent = issues;
    statAnnouncements.textContent = announcements;
}

function renderFeed() {
    feedContainer.innerHTML = '';
    
    let displayedGroupsCount = 0;
    
    releaseEntries.forEach(entry => {
        // Filter elements in this entry
        const filteredItems = entry.items.filter(item => {
            // Apply category pill filter
            if (activeFilter !== 'all') {
                // Announcements category includes Announcements and Deprecations
                if (activeFilter === 'Announcement') {
                    if (item.type !== 'Announcement' && item.type !== 'Deprecation') return false;
                } else if (item.type !== activeFilter) {
                    return false;
                }
            }
            
            // Apply text search query filter
            if (searchQuery) {
                const plainTextDesc = htmlToPlainText(item.description).toLowerCase();
                const typeText = item.type.toLowerCase();
                const dateText = entry.date.toLowerCase();
                
                if (!plainTextDesc.includes(searchQuery) && 
                    !typeText.includes(searchQuery) && 
                    !dateText.includes(searchQuery)) {
                    return false;
                }
            }
            
            // Apply tweet status filter
            if (activeStatusFilter !== 'all') {
                const isTweeted = tweetedItemIds.has(item.id);
                if (activeStatusFilter === 'tweeted' && !isTweeted) return false;
                if (activeStatusFilter === 'pending' && isTweeted) return false;
            }
            
            return true;
        });

        if (filteredItems.length === 0) return;
        
        displayedGroupsCount++;

        // Render date group
        const dateGroup = document.createElement('article');
        dateGroup.className = 'date-group';
        
        const dateHeader = document.createElement('div');
        dateHeader.className = 'date-header';
        dateHeader.innerHTML = `
            <h3>${entry.date}</h3>
            <div class="date-line"></div>
            ${entry.link ? `<a href="${entry.link}" target="_blank" rel="noopener noreferrer" class="date-link" title="Ver en documentación oficial">Ver Feed <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
        `;
        dateGroup.appendChild(dateHeader);
        
        const releaseCards = document.createElement('div');
        releaseCards.className = 'release-cards';
        
        filteredItems.forEach(item => {
            const isTweeted = tweetedItemIds.has(item.id);
            const card = document.createElement('section');
            card.className = `release-card type-${item.type.toLowerCase()}`;
            card.setAttribute('aria-label', `Actualización de tipo ${item.type}`);
            
            const badgeIcon = getBadgeIcon(item.type);
            
            card.innerHTML = `
                <div class="card-header-row">
                    <span class="tag tag-${item.type.toLowerCase()}">
                        <i class="${badgeIcon}"></i> ${item.type}
                    </span>
                    <div class="card-actions">
                        ${isTweeted ? `
                            <span class="tweet-status-badge">
                                <i class="fa-brands fa-x-twitter"></i> Tuiteado
                            </span>
                        ` : ''}
                        <button class="btn-copy-card" onclick="copyCardToClipboard('${encodeURIComponent(item.description)}')" title="Copiar contenido al portapapeles" aria-label="Copiar contenido de esta actualización">
                            <i class="fa-regular fa-copy"></i> Copiar
                        </button>
                        <button class="btn-tweet" onclick="openTweetComposer('${entry.date}', '${item.type}', '${encodeURIComponent(item.description)}', '${item.id}')" aria-label="Preparar tuit sobre esta actualización">
                            <i class="fa-brands fa-x-twitter"></i> Tuitar
                        </button>
                    </div>
                </div>
                <div class="card-content-area">
                    ${item.description}
                </div>
            `;
            
            releaseCards.appendChild(card);
        });
        
        dateGroup.appendChild(releaseCards);
        feedContainer.appendChild(dateGroup);
    });

    if (displayedGroupsCount === 0) {
        feedContainer.innerHTML = `
            <div class="no-results-state">
                <i class="fa-solid fa-magnifying-glass-minus"></i>
                <h3>No se encontraron resultados</h3>
                <p>Prueba a buscar con otras palabras clave o cambia los filtros seleccionados.</p>
            </div>
        `;
    }
}

function renderTweetHistory(tweets) {
    tweetsHistoryContainer.innerHTML = '';
    
    // Toggle global clear history button in sidebar
    if (btnClearHistory) {
        if (tweets.length > 0) {
            btnClearHistory.style.display = 'inline-flex';
        } else {
            btnClearHistory.style.display = 'none';
        }
    }
    
    if (tweets.length === 0) {
        tweetsHistoryContainer.innerHTML = `
            <div class="empty-state">
                <i class="fa-brands fa-x-twitter"></i>
                <p>No se han registrado publicaciones aún</p>
            </div>
        `;
        return;
    }
    
    tweets.forEach(tweet => {
        const timeAgo = formatTimeAgo(tweet.timestamp);
        const card = document.createElement('article');
        card.className = 'history-card';
        card.setAttribute('title', 'Haz clic para ver o volver a redactar');
        card.innerHTML = `
            <header class="history-header">
                <span class="history-tag tag-${(tweet.item_type || 'update').toLowerCase()}">${tweet.item_type || 'Update'}</span>
                <div class="history-actions">
                    <button class="btn-history-delete" onclick="deleteTweet(event, '${tweet.id}')" title="Eliminar del historial" aria-label="Eliminar tuit del historial">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </div>
            </header>
            <p class="history-text">${tweet.text}</p>
            <span class="history-time" title="${new Date(tweet.timestamp * 1000).toLocaleString()}">${timeAgo}</span>
        `;
        
        card.addEventListener('click', (e) => {
            // Prevent triggering if click was on delete button
            if (e.target.closest('.btn-history-delete')) return;
            openTweetComposerWithText(tweet.text, tweet.item_id, tweet.release_date, tweet.item_type);
        });
        
        tweetsHistoryContainer.appendChild(card);
    });
}

// ==========================================================================
// Tweet Composer & Mockup Functions
// ==========================================================================

function openTweetComposer(dateStr, typeStr, descEncoded, itemId) {
    const rawDescription = decodeURIComponent(descEncoded);
    const plainTextDescription = htmlToPlainText(rawDescription);
    
    // Auto generate the default tweet content
    const hashtags = "#BigQuery #GoogleCloud";
    
    // Compose standard prefix and suffix
    let prefix = "";
    if (typeStr.toLowerCase() === 'feature') {
        prefix = `🚀 Nueva Feature de BigQuery (${dateStr}): `;
    } else if (typeStr.toLowerCase() === 'issue') {
        prefix = `⚠️ BigQuery Issue (${dateStr}): `;
    } else if (typeStr.toLowerCase() === 'announcement') {
        prefix = `📢 Anuncio de BigQuery (${dateStr}): `;
    } else if (typeStr.toLowerCase() === 'deprecation') {
        prefix = `🛑 Depreciación en BigQuery (${dateStr}): `;
    } else {
        prefix = `💡 BigQuery Update (${dateStr}): `;
    }
    
    // Character math:
    // Limit is 280. Max snippet length = 280 - prefix - suffix - spacing/dots
    const spacing = "\n\n";
    const availableLength = 280 - prefix.length - hashtags.length - spacing.length - 4; // 4 char buffer
    
    let snippet = plainTextDescription;
    if (plainTextDescription.length > availableLength) {
        snippet = plainTextDescription.substring(0, availableLength - 3).trim() + "...";
    }
    
    const draftText = `${prefix}${snippet}${spacing}${hashtags}`;
    
    // Load to modal
    tweetTextarea.value = draftText;
    activeTweetItem = {
        id: itemId,
        date: dateStr,
        type: typeStr
    };
    
    updateCharCounter();
    tweetModal.showModal();
}

function updateCharCounter() {
    const text = tweetTextarea.value;
    const length = text.length;
    const remaining = 280 - length;
    
    // Update counter text
    charCountText.textContent = remaining;
    
    // Handle counter text colors based on limits
    charCountText.className = 'char-count-text';
    if (remaining < 0) {
        charCountText.classList.add('danger');
    } else if (remaining < 20) {
        charCountText.classList.add('warning');
    }
    
    // Handle progress ring color and offset
    const percentage = Math.min(length / 280, 1);
    const strokeDashoffset = CIRCUMFERENCE - (percentage * CIRCUMFERENCE);
    progressCircle.style.strokeDashoffset = strokeDashoffset;
    
    if (length >= 280) {
        progressCircle.style.stroke = '#f4212e'; // Red
    } else if (length >= 260) {
        progressCircle.style.stroke = '#ffd400'; // Amber/Yellow
    } else {
        progressCircle.style.stroke = '#1d9bf0'; // Twitter standard blue
    }
    
    // Disable/Enable publish button
    if (length > 280 || length === 0) {
        btnPublishTweet.disabled = true;
        btnPublishTweet.style.opacity = '0.5';
        btnPublishTweet.style.cursor = 'not-allowed';
    } else {
        btnPublishTweet.disabled = false;
        btnPublishTweet.style.opacity = '1';
        btnPublishTweet.style.cursor = 'pointer';
    }
}

async function publishAndRegisterTweet() {
    if (!activeTweetItem) return;
    
    const text = tweetTextarea.value;
    
    // Double check length
    if (text.length > 280 || text.length === 0) {
        showToast("El tuit debe tener entre 1 y 280 caracteres.", "error");
        return;
    }
    
    btnPublishTweet.disabled = true;
    
    try {
        // 1. Post to Twitter Web Intent (opens in new tab)
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterIntentUrl, '_blank');
        
        // 2. Register publication in the database
        const response = await fetch('/api/tweets', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                item_id: activeTweetItem.id,
                text: text,
                release_date: activeTweetItem.date,
                item_type: activeTweetItem.type
            })
        });
        
        const result = await response.json();
        
        if (result.status === 'success') {
            tweetedItemIds.add(activeTweetItem.id);
            // Refresh feed display to show "Tuiteado" badge
            renderFeed();
            // Fetch updated history list
            await fetchTweetHistory();
            
            showToast("¡Tuit publicado y registrado con éxito!", "success");
            tweetModal.close();
        } else {
            throw new Error(result.message || "Error al registrar");
        }
    } catch (error) {
        console.error("Error recording tweet:", error);
        showToast("Error al registrar el tuit en el historial local", "error");
    } finally {
        btnPublishTweet.disabled = false;
    }
}

// ==========================================================================
// Helper Utility Functions
// ==========================================================================

function htmlToPlainText(html) {
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = html;
    
    // Pre-formatting cleanup for linebreaks
    // Replace <p> tags with new lines
    const paragraphs = tempDiv.getElementsByTagName("p");
    for (let p of paragraphs) {
        p.innerText = p.innerText + " ";
    }
    
    let text = tempDiv.textContent || tempDiv.innerText || "";
    // Clean multiple consecutive whitespaces and double newlines
    text = text.replace(/[ \t]+/g, " ");
    text = text.replace(/\n\s*\n+/g, "\n");
    return text.trim();
}

function getBadgeIcon(typeStr) {
    const typeLower = typeStr.toLowerCase();
    switch (typeLower) {
        case 'feature': return 'fa-solid fa-circle-plus';
        case 'issue': return 'fa-solid fa-triangle-exclamation';
        case 'announcement': return 'fa-solid fa-bullhorn';
        case 'deprecation': return 'fa-solid fa-circle-minus';
        default: return 'fa-solid fa-circle-info';
    }
}

function formatTimeAgo(timestamp) {
    const seconds = Math.floor(Date.now() / 1000 - timestamp);
    
    let interval = Math.floor(seconds / 31536000);
    if (interval >= 1) return `hace ${interval} año${interval > 1 ? 's' : ''}`;
    
    interval = Math.floor(seconds / 2592000);
    if (interval >= 1) return `hace ${interval} mes${interval > 1 ? 'es' : ''}`;
    
    interval = Math.floor(seconds / 86400);
    if (interval >= 1) return `hace ${interval} día${interval > 1 ? 's' : ''}`;
    
    interval = Math.floor(seconds / 3600);
    if (interval >= 1) return `hace ${interval} hora${interval > 1 ? 's' : ''}`;
    
    interval = Math.floor(seconds / 60);
    if (interval >= 1) return `hace ${interval} minuto${interval > 1 ? 's' : ''}`;
    
    return "hace un momento";
}

function showToast(message, type = "success") {
    toastMessage.textContent = message;
    
    // Clear existing type classes
    toastElement.className = 'toast';
    
    // Add context class
    if (type === 'success') {
        toastElement.classList.add('toast-success');
        document.getElementById('toast-icon').className = 'fa-solid fa-circle-check toast-icon';
    } else if (type === 'error') {
        toastElement.classList.add('toast-error');
        document.getElementById('toast-icon').className = 'fa-solid fa-circle-xmark toast-icon';
    } else {
        toastElement.classList.add('toast-info');
        document.getElementById('toast-icon').className = 'fa-solid fa-circle-info toast-icon';
    }
    
    toastElement.classList.add('show');
    
    // Dismiss toast after 3.5 seconds
    setTimeout(() => {
        toastElement.classList.remove('show');
    }, 3500);
}

// ==========================================================================
// New Utility Functions: Copy Card & Export CSV
// ==========================================================================

function copyCardToClipboard(descEncoded) {
    const rawDescription = decodeURIComponent(descEncoded);
    const plainText = htmlToPlainText(rawDescription);
    
    navigator.clipboard.writeText(plainText)
        .then(() => {
            showToast("¡Contenido copiado al portapapeles!", "success");
        })
        .catch(err => {
            console.error("Error al copiar texto:", err);
            showToast("No se pudo copiar el contenido", "error");
        });
}

function exportToCSV() {
    const csvRows = [];
    
    // Headers with UTF-8 support
    csvRows.push(['Fecha', 'Tipo', 'Descripción', 'Enlace']);
    
    let exportCount = 0;
    
    releaseEntries.forEach(entry => {
        const filteredItems = entry.items.filter(item => {
            // Apply category pill filter
            if (activeFilter !== 'all') {
                if (activeFilter === 'Announcement') {
                    if (item.type !== 'Announcement' && item.type !== 'Deprecation') return false;
                } else if (item.type !== activeFilter) {
                    return false;
                }
            }
            
            // Apply text search filter
            if (searchQuery) {
                const plainTextDesc = htmlToPlainText(item.description).toLowerCase();
                const typeText = item.type.toLowerCase();
                const dateText = entry.date.toLowerCase();
                
                return plainTextDesc.includes(searchQuery) || 
                       typeText.includes(searchQuery) || 
                       dateText.includes(searchQuery);
            }
            
            return true;
        });
        
        filteredItems.forEach(item => {
            const plainTextDesc = htmlToPlainText(item.description);
            // Double quote values and escape existing quotes by doubling them
            const cleanDate = entry.date.replace(/"/g, '""');
            const cleanType = item.type.replace(/"/g, '""');
            const cleanDesc = plainTextDesc.replace(/"/g, '""');
            const cleanLink = (entry.link || '').replace(/"/g, '""');
            
            csvRows.push([`"${cleanDate}"`, `"${cleanType}"`, `"${cleanDesc}"`, `"${cleanLink}"`]);
            exportCount++;
        });
    });
    
    if (exportCount === 0) {
        showToast("No hay datos para exportar con los filtros actuales.", "error");
        return;
    }
    
    // Excel-compatible UTF-8 BOM
    const csvContent = "\uFEFF" + csvRows.map(e => e.join(",")).join("\n");
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    
    const dateStr = new Date().toISOString().split('T')[0];
    const categoryName = activeFilter === 'all' ? 'todas' : activeFilter.toLowerCase();
    link.setAttribute("download", `bq_releases_${categoryName}_${dateStr}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast(`¡Exportadas ${exportCount} notas de versión a CSV!`, "success");
}

function toggleTheme() {
    const isLight = document.body.classList.toggle('light-theme');
    
    if (isLight) {
        if (themeIcon) themeIcon.className = 'fa-solid fa-moon';
        localStorage.setItem('theme', 'light');
        showToast("Modo Claro activado", "info");
    } else {
        if (themeIcon) themeIcon.className = 'fa-solid fa-sun';
        localStorage.setItem('theme', 'dark');
        showToast("Modo Oscuro activado", "info");
    }
}

function openTweetComposerWithText(text, itemId, dateStr, typeStr) {
    tweetTextarea.value = text;
    activeTweetItem = {
        id: itemId,
        date: dateStr,
        type: typeStr
    };
    updateCharCounter();
    tweetModal.showModal();
}

async function deleteTweet(event, tweetId) {
    event.stopPropagation(); // Prevent opening modal
    if (!confirm("¿Deseas eliminar esta publicación del historial?")) return;
    
    try {
        const response = await fetch(`/api/tweets/${tweetId}`, {
            method: 'DELETE'
        });
        const result = await response.json();
        
        if (result.status === 'success') {
            showToast("Publicación eliminada", "success");
            await fetchTweetHistory();
            renderFeed(); // Refresh the tweeted status badges in feed
        } else {
            throw new Error(result.message || "Error al borrar");
        }
    } catch (error) {
        console.error("Error deleting tweet:", error);
        showToast("Error al eliminar el registro", "error");
    }
}

async function clearTweetHistory() {
    if (!confirm("¿Estás seguro de que deseas vaciar todo el historial de tuits? Esta acción eliminará permanentemente todos los registros locales.")) return;
    
    try {
        const response = await fetch('/api/tweets', {
            method: 'DELETE'
        });
        const result = await response.json();
        
        if (result.status === 'success') {
            showToast("Historial vaciado correctamente", "success");
            await fetchTweetHistory();
            renderFeed(); // Refresh the tweeted status badges in feed
        } else {
            throw new Error(result.message || "Error al vaciar");
        }
    } catch (error) {
        console.error("Error clearing history:", error);
        showToast("Error al vaciar el historial", "error");
    }
}
