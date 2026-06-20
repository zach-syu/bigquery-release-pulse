// BigQuery Release Pulse - Client Logic

document.addEventListener('DOMContentLoaded', () => {
    // --- Application State ---
    const state = {
        releases: [],
        selectedIds: new Set(),
        currentFilter: 'all',
        searchQuery: '',
        theme: 'dark'
    };

    // --- DOM Elements ---
    const elements = {
        themeCheckbox: document.getElementById('theme-checkbox'),
        btnRefresh: document.getElementById('btn-refresh'),
        spinnerIcon: document.getElementById('spinner-icon'),
        updateStatus: document.getElementById('update-status'),
        searchInput: document.getElementById('search-input'),
        clearSearch: document.getElementById('clear-search'),
        filterPills: document.querySelectorAll('.pill'),
        notesGrid: document.getElementById('notes-grid'),
        noResults: document.getElementById('no-results'),
        errorBanner: document.getElementById('error-banner'),
        errorMessage: document.getElementById('error-message'),
        btnRetry: document.getElementById('btn-retry'),
        btnExportCsv: document.getElementById('btn-export-csv'),
        floatingSelectionBar: document.getElementById('floating-selection-bar'),
        selectionCount: document.getElementById('selection-count'),
        btnClearSelection: document.getElementById('btn-clear-selection'),
        btnTweetSelected: document.getElementById('btn-tweet-selected'),
        tweetModal: document.getElementById('tweet-modal'),
        modalTitle: document.getElementById('modal-title'),
        tweetText: document.getElementById('tweet-text'),
        charProgressBar: document.getElementById('char-progress-bar'),
        charCountText: document.getElementById('char-count-text'),
        btnSmartTruncate: document.getElementById('btn-smart-truncate'),
        btnCopyTweet: document.getElementById('btn-copy-tweet'),
        tweetWarning: document.getElementById('tweet-warning'),
        btnCancelModal: document.getElementById('btn-cancel-modal'),
        btnPublishTweet: document.getElementById('btn-publish-tweet'),
        btnCloseModal: document.getElementById('btn-close-modal'),
        toast: document.getElementById('toast'),
        mockTweetTextContent: document.getElementById('mock-tweet-text-content'),
        btnResetFilters: document.getElementById('btn-reset-filters'),
        btnSelectAllVisible: document.getElementById('btn-select-all-visible')
    };

    // --- Theme Logic ---
    function initTheme() {
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme) {
            state.theme = savedTheme;
        } else {
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            state.theme = prefersDark ? 'dark' : 'light';
        }
        applyTheme();
    }

    function applyTheme() {
        document.documentElement.setAttribute('data-theme', state.theme);
        if (elements.themeCheckbox) {
            elements.themeCheckbox.checked = (state.theme === 'light');
        }
        localStorage.setItem('theme', state.theme);
    }

    function handleThemeChange(e) {
        state.theme = e.target.checked ? 'light' : 'dark';
        applyTheme();
        showToast(`Switched to ${state.theme} mode`);
    }

    // --- Toast Notification ---
    let toastTimeout;
    function showToast(message) {
        clearTimeout(toastTimeout);
        elements.toast.textContent = message;
        elements.toast.classList.add('active');
        toastTimeout = setTimeout(() => {
            elements.toast.classList.remove('active');
        }, 3000);
    }

    // --- Date Formatting Helpers ---
    function getRelativeTime(isoString) {
        if (!isoString) return '';
        try {
            const date = new Date(isoString);
            const now = new Date();
            const diffMs = now - date;
            const diffMins = Math.floor(diffMs / 60000);
            const diffHours = Math.floor(diffMs / 3600000);
            const diffDays = Math.floor(diffMs / 86400000);

            if (diffDays > 30) {
                return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            } else if (diffDays > 0) {
                return diffDays === 1 ? 'Yesterday' : `${diffDays} days ago`;
            } else if (diffHours > 0) {
                return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`;
            } else if (diffMins > 0) {
                return diffMins === 1 ? '1 minute ago' : `${diffMins} minutes ago`;
            } else {
                return 'Just now';
            }
        } catch (e) {
            return '';
        }
    }

    // --- API Calls ---
    async function loadReleases(refresh = false) {
        setLoading(true);
        elements.errorBanner.style.display = 'none';
        
        try {
            const url = `/api/releases${refresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Server returned status ${response.status}`);
            }
            const resData = await response.json();
            
            if (resData.success) {
                state.releases = resData.data;
                state.selectedIds.clear(); // reset selections
                updateFloatingBar();
                
                // Update time display
                const updateTime = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
                elements.updateStatus.textContent = `Updated at ${updateTime}`;
                
                renderCards();
            } else {
                throw new Error(resData.error || 'Unknown error occurred');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            elements.errorMessage.textContent = `Failed to load release notes: ${error.message}`;
            elements.errorBanner.style.display = 'flex';
            elements.notesGrid.innerHTML = '';
        } finally {
            setLoading(false);
        }
    }

    function setLoading(isLoading) {
        if (isLoading) {
            elements.spinnerIcon.classList.add('spinning');
            elements.btnRefresh.disabled = true;
            // Render skeleton placeholders
            elements.notesGrid.innerHTML = `
                <div class="skeleton-card"></div>
                <div class="skeleton-card"></div>
                <div class="skeleton-card"></div>
            `;
            elements.noResults.style.display = 'none';
        } else {
            elements.spinnerIcon.classList.remove('spinning');
            elements.btnRefresh.disabled = false;
        }
    }

    // --- Card Rendering ---
    function highlightSearchMatches(htmlContent, query) {
        if (!query || !query.trim()) return htmlContent;
        const escapedQuery = query.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const regex = new RegExp(`(?![^<>]*>)(${escapedQuery})`, 'gi');
        return htmlContent.replace(regex, '<mark>$1</mark>');
    }

    function renderCards() {
        const filtered = state.releases.filter(item => {
            // Category filter
            const matchesCategory = state.currentFilter === 'all' || item.type === state.currentFilter;
            
            // Search query filter
            const q = state.searchQuery.toLowerCase();
            const matchesSearch = !q || 
                item.date.toLowerCase().includes(q) ||
                item.type.toLowerCase().includes(q) ||
                item.text.toLowerCase().includes(q);
                
            return matchesCategory && matchesSearch;
        });

        // Set state for Select All Visible button
        if (elements.btnSelectAllVisible) {
            if (filtered.length === 0) {
                elements.btnSelectAllVisible.style.display = 'none';
            } else {
                elements.btnSelectAllVisible.style.display = 'block';
                const allSelected = filtered.every(item => state.selectedIds.has(item.id));
                elements.btnSelectAllVisible.textContent = allSelected ? "Deselect All" : "Select All";
            }
        }

        if (filtered.length === 0) {
            elements.notesGrid.innerHTML = '';
            elements.noResults.style.display = 'flex';
            return;
        }

        elements.noResults.style.display = 'none';
        
        // Render cards
        elements.notesGrid.innerHTML = filtered.map(item => {
            const isSelected = state.selectedIds.has(item.id);
            const relativeTime = getRelativeTime(item.updated_iso);
            const highlightedHtml = highlightSearchMatches(item.html, state.searchQuery);
            
            return `
                <article class="note-card ${isSelected ? 'selected' : ''}" data-id="${item.id}">
                    <div class="note-header">
                        <div class="note-meta">
                            <span class="note-date">${item.date}</span>
                            ${relativeTime ? `<span class="note-relative-time">${relativeTime}</span>` : ''}
                        </div>
                        <div class="selection-wrapper">
                            <span class="badge badge-${item.type.toLowerCase()}">${item.type}</span>
                            <label class="custom-checkbox" title="Select for tweeting" aria-label="Select update">
                                <input type="checkbox" class="card-select-checkbox" data-id="${item.id}" ${isSelected ? 'checked' : ''}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="20 6 9 17 4 12"/>
                                </svg>
                            </label>
                        </div>
                    </div>
                    <div class="note-body">
                        ${highlightedHtml}
                    </div>
                    <div class="note-footer">
                        <button class="btn btn-secondary btn-sm btn-copy-card" data-id="${item.id}" title="Copy description text">
                            Copy Text
                        </button>
                        <button class="btn btn-primary btn-sm btn-tweet-card btn-tweet" data-id="${item.id}">
                            <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                            </svg>
                            Tweet
                        </button>
                    </div>
                </article>
            `;
        }).join('');

        // Attach event listeners to card actions
        elements.notesGrid.querySelectorAll('.card-select-checkbox').forEach(cb => {
            cb.addEventListener('change', handleCardSelect);
        });

        elements.notesGrid.querySelectorAll('.btn-tweet-card').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = btn.getAttribute('data-id');
                const item = state.releases.find(r => r.id === id);
                if (item) composeTweet([item]);
            });
        });

        elements.notesGrid.querySelectorAll('.btn-copy-card').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = btn.getAttribute('data-id');
                const item = state.releases.find(r => r.id === id);
                if (item) {
                    copyToClipboard(item.text);
                    
                    // Inline visual success feedback
                    btn.classList.add('copied');
                    const origText = btn.textContent;
                    btn.textContent = "✓ Copied!";
                    btn.disabled = true;
                    
                    setTimeout(() => {
                        btn.classList.remove('copied');
                        btn.textContent = origText;
                        btn.disabled = false;
                    }, 2000);
                    
                    showToast("Description copied to clipboard!");
                }
            });
        });
    }

    // --- Card Selection Handler ---
    function handleCardSelect(e) {
        const checkbox = e.target;
        const id = checkbox.getAttribute('data-id');
        const card = checkbox.closest('.note-card');
        
        if (checkbox.checked) {
            state.selectedIds.add(id);
            card.classList.add('selected');
        } else {
            state.selectedIds.delete(id);
            card.classList.remove('selected');
        }

        updateFloatingBar();
    }

    function updateFloatingBar() {
        const count = state.selectedIds.size;
        if (count > 0) {
            elements.selectionCount.textContent = `${count} update${count > 1 ? 's' : ''} selected`;
            elements.floatingSelectionBar.classList.add('active');
        } else {
            elements.floatingSelectionBar.classList.remove('active');
        }
    }

    function clearSelection() {
        state.selectedIds.clear();
        updateFloatingBar();
        // Update all checkbox elements and card visual states
        document.querySelectorAll('.card-select-checkbox').forEach(cb => {
            cb.checked = false;
        });
        document.querySelectorAll('.note-card.selected').forEach(card => {
            card.classList.remove('selected');
        });
        showToast("Selections cleared");
    }

    // --- Tweet Composers & Modals ---
    function composeTweet(items) {
        let text = "";
        
        if (items.length === 1) {
            // Single update format
            const item = items[0];
            const cleanType = item.type === "General" ? "Update" : item.type;
            text = `📢 BigQuery ${cleanType} (${item.date}):\n\n${item.text}\n\nRead more: https://cloud.google.com/bigquery`;
            elements.modalTitle.textContent = "Compose Post";
        } else {
            // Multiple updates format
            const sorted = [...items].sort((a, b) => new Date(b.updated_iso || 0) - new Date(a.updated_iso || 0));
            const header = `📢 Latest BigQuery Release Notes:\n\n`;
            const bullets = sorted.map(item => {
                const typeLabel = item.type !== "General" ? `[${item.type}] ` : "";
                return `• ${typeLabel}${item.text}`;
            });
            const footer = `\n\nRead more: https://cloud.google.com/bigquery`;
            
            // Build temporary text to let user see how it links
            text = header + bullets.join('\n\n') + footer;
            elements.modalTitle.textContent = `Compose Post (${items.length} updates)`;
        }

        elements.tweetText.value = text;
        updateCharCount();
        
        // Open Modal
        elements.tweetModal.style.display = 'flex';
        elements.tweetText.focus();
    }

    function formatTweetTextForPreview(text) {
        // Escape HTML
        let escaped = text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

        // Convert URLs to blue links
        const urlPattern = /(https?:\/\/[^\s]+)/g;
        escaped = escaped.replace(urlPattern, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');

        // Convert #hashtags to X link formatting
        const hashtagPattern = /(#[a-zA-Z0-9_]+)/g;
        escaped = escaped.replace(hashtagPattern, '<a href="https://twitter.com/hashtag/$1" target="_blank">$1</a>');

        // Convert @mentions to X link formatting
        const mentionPattern = /(@[a-zA-Z0-9_]+)/g;
        escaped = escaped.replace(mentionPattern, '<a href="https://twitter.com/$1" target="_blank">$1</a>');

        // Replace newlines with <br>
        return escaped.replace(/\n/g, '<br>');
    }

    function updateCharCount() {
        const text = elements.tweetText.value;
        const count = text.length;
        const limit = 280;
        const remaining = limit - count;

        elements.charCountText.textContent = remaining;

        // Update progress ring
        const progress = Math.min((count / limit) * 100, 100);
        const dashOffset = 100 - progress;
        elements.charProgressBar.setAttribute('stroke-dasharray', `${progress}, 100`);

        // Style warnings
        if (remaining < 0) {
            elements.charCountText.classList.add('danger');
            elements.charProgressBar.classList.add('danger');
            elements.charProgressBar.classList.remove('warning');
            elements.tweetWarning.style.display = 'block';
            elements.btnPublishTweet.disabled = true;
        } else if (remaining <= 30) {
            elements.charCountText.classList.remove('danger');
            elements.charProgressBar.classList.add('warning');
            elements.charProgressBar.classList.remove('danger');
            elements.tweetWarning.style.display = 'none';
            elements.btnPublishTweet.disabled = false;
        } else {
            elements.charCountText.classList.remove('danger');
            elements.charProgressBar.classList.remove('warning', 'danger');
            elements.tweetWarning.style.display = 'none';
            elements.btnPublishTweet.disabled = false;
        }

        // Update Mock Twitter Card Preview
        if (elements.mockTweetTextContent) {
            elements.mockTweetTextContent.innerHTML = formatTweetTextForPreview(text);
        }

        // Update X Share Link href
        updateXShareLink(text);
    }

    // --- Smart Truncate Algorithm ---
    function smartTruncate() {
        const text = elements.tweetText.value;
        if (text.length <= 280) {
            showToast("Text already fits limits!");
            return;
        }

        // Detect if multiple updates format or single update format
        if (text.startsWith("📢 BigQuery")) {
            // Single update format
            // Try to shrink sentences in the description part
            const match = text.match(/(📢 BigQuery [^\n]+:\n\n)([\s\S]+)(\n\nRead more: [^\n]+)/);
            if (match) {
                const header = match[1];
                let desc = match[2];
                const footer = match[3];

                const maxDescLength = 280 - header.length - footer.length - 3; // 3 chars for '...'
                if (maxDescLength > 0) {
                    desc = desc.substring(0, maxDescLength).trim() + "...";
                    elements.tweetText.value = header + desc + footer;
                    updateCharCount();
                    showToast("Shortened to fit!");
                    return;
                }
            }
        }

        if (text.startsWith("📢 Latest BigQuery")) {
            // Multiple updates format
            const match = text.match(/(📢 Latest BigQuery [^\n]+:\n\n)([\s\S]+)(\n\nRead more: [^\n]+)/);
            if (match) {
                const header = match[1];
                const bulletsRaw = match[2];
                const footer = match[3];

                // Split into bullet array
                let bullets = bulletsRaw.split('\n\n');
                
                // Keep trimming the longest bullets or drop bullets entirely until it fits
                const targetTotalLength = 280 - header.length - footer.length;
                
                if (targetTotalLength > 0) {
                    // Try to drop bullets from bottom or truncate each bullet
                    while (bullets.join('\n\n').length > targetTotalLength && bullets.length > 0) {
                        // Find the longest bullet and truncate it by 20%
                        let longestIdx = 0;
                        let maxLen = 0;
                        for (let i = 0; i < bullets.length; i++) {
                            if (bullets[i].length > maxLen) {
                                maxLen = bullets[i].length;
                                longestIdx = i;
                            }
                        }
                        
                        // If it's already quite short, let's just drop it entirely
                        if (bullets[longestIdx].length < 40 && bullets.length > 1) {
                            bullets.splice(longestIdx, 1);
                        } else {
                            // Trim sentences or characters
                            bullets[longestIdx] = bullets[longestIdx].substring(0, Math.floor(bullets[longestIdx].length * 0.75)).trim() + "...";
                        }
                    }
                    
                    elements.tweetText.value = header + bullets.join('\n\n') + footer;
                    updateCharCount();
                    showToast("Shortened selection updates!");
                    return;
                }
            }
        }

        // Generic Fallback Truncation
        const fallbackFooter = " #BigQuery";
        const maxLen = 280 - fallbackFooter.length - 3;
        elements.tweetText.value = text.substring(0, maxLen).trim() + "..." + fallbackFooter;
        updateCharCount();
        showToast("Generic truncation applied!");
    }

    // --- Clipboard Utility ---
    function copyToClipboard(text) {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(text);
        } else {
            // Fallback for older browsers
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed'; // Avoid scrolling to bottom
            document.body.appendChild(textarea);
            textarea.focus();
            textarea.select();
            try {
                document.execCommand('copy');
            } catch (err) {
                console.error('Fallback copy failed', err);
            }
            document.body.removeChild(textarea);
        }
    }

    // --- Web Intent triggers ---
    function updateXShareLink(text) {
        if (elements.btnPublishTweet) {
            if (text.length > 280) {
                elements.btnPublishTweet.removeAttribute('href');
                elements.btnPublishTweet.style.pointerEvents = 'none';
                elements.btnPublishTweet.style.opacity = '0.5';
            } else {
                const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
                elements.btnPublishTweet.setAttribute('href', intentUrl);
                elements.btnPublishTweet.style.pointerEvents = 'auto';
                elements.btnPublishTweet.style.opacity = '1';
            }
        }
    }

    function publishTweet(e) {
        if (!elements.btnPublishTweet.getAttribute('href')) {
            e.preventDefault();
            return;
        }
        elements.tweetModal.style.display = 'none';
        showToast("Opening X (Twitter) composition tab...");
    }

    // --- CSV Export Utility ---
    function exportToCSV() {
        let itemsToExport = [];
        const hasSelection = state.selectedIds.size > 0;
        
        if (hasSelection) {
            itemsToExport = state.releases.filter(item => state.selectedIds.has(item.id));
        } else {
            const q = state.searchQuery.toLowerCase();
            itemsToExport = state.releases.filter(item => {
                const matchesCategory = state.currentFilter === 'all' || item.type === state.currentFilter;
                const matchesSearch = !q || 
                    item.date.toLowerCase().includes(q) ||
                    item.type.toLowerCase().includes(q) ||
                    item.text.toLowerCase().includes(q);
                return matchesCategory && matchesSearch;
            });
        }
        
        if (itemsToExport.length === 0) {
            showToast("No updates to export!");
            return;
        }
        
        const headers = ["Date", "Type", "Description"];
        const escapeCSV = (str) => {
            if (!str) return '""';
            const escaped = str.replace(/"/g, '""');
            return `"${escaped}"`;
        };
        
        const rows = itemsToExport.map(item => [
            escapeCSV(item.date),
            escapeCSV(item.type),
            escapeCSV(item.text)
        ]);
        
        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.join(','))
        ].join('\n');
        
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        
        const filename = hasSelection ? 
            `bigquery_release_notes_selected_${new Date().toISOString().slice(0,10)}.csv` :
            `bigquery_release_notes_${state.currentFilter}_${new Date().toISOString().slice(0,10)}.csv`;
            
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        showToast(`Exported ${itemsToExport.length} updates to CSV!`);
    }

    // --- Event Handlers ---
    if (elements.themeCheckbox) {
        elements.themeCheckbox.addEventListener('change', handleThemeChange);
    }
    if (elements.btnExportCsv) {
        elements.btnExportCsv.addEventListener('click', exportToCSV);
    }
    
    elements.btnRefresh.addEventListener('click', () => {
        loadReleases(true);
        showToast("Fetching latest release notes...");
    });

    elements.btnRetry.addEventListener('click', () => {
        loadReleases(true);
    });

    // Search input handlers
    elements.searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        if (state.searchQuery.length > 0) {
            elements.clearSearch.style.display = 'block';
        } else {
            elements.clearSearch.style.display = 'none';
        }
        renderCards();
    });

    elements.clearSearch.addEventListener('click', () => {
        elements.searchInput.value = '';
        state.searchQuery = '';
        elements.clearSearch.style.display = 'none';
        renderCards();
        elements.searchInput.focus();
    });

    // Filter pills handler
    elements.filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            elements.filterPills.forEach(p => {
                p.classList.remove('active');
                p.setAttribute('aria-checked', 'false');
            });
            pill.classList.add('active');
            pill.setAttribute('aria-checked', 'true');
            state.currentFilter = pill.getAttribute('data-filter');
            renderCards();
        });
    });

    // Floating selection bar handlers
    elements.btnClearSelection.addEventListener('click', clearSelection);
    
    elements.btnTweetSelected.addEventListener('click', () => {
        const selectedItems = state.releases.filter(item => state.selectedIds.has(item.id));
        if (selectedItems.length > 0) {
            composeTweet(selectedItems);
        }
    });

    // Modal listeners
    elements.tweetText.addEventListener('input', updateCharCount);
    elements.btnSmartTruncate.addEventListener('click', smartTruncate);
    
    elements.btnCopyTweet.addEventListener('click', () => {
        copyToClipboard(elements.tweetText.value);
        showToast("Tweet text copied to clipboard!");
    });

    const closeModal = () => {
        elements.tweetModal.style.display = 'none';
    };

    elements.btnCancelModal.addEventListener('click', closeModal);
    elements.btnCloseModal.addEventListener('click', closeModal);
    elements.btnPublishTweet.addEventListener('click', publishTweet);

    // Reset Filters listener
    if (elements.btnResetFilters) {
        elements.btnResetFilters.addEventListener('click', () => {
            elements.searchInput.value = '';
            state.searchQuery = '';
            elements.clearSearch.style.display = 'none';
            
            // Reset filters pill
            elements.filterPills.forEach(p => {
                p.classList.remove('active');
                p.setAttribute('aria-checked', 'false');
            });
            const allPill = document.querySelector('.pill[data-filter="all"]');
            if (allPill) {
                allPill.classList.add('active');
                allPill.setAttribute('aria-checked', 'true');
            }
            state.currentFilter = 'all';
            
            renderCards();
            showToast("Search and filters reset!");
        });
    }

    // Toggle Select All Visible listener
    if (elements.btnSelectAllVisible) {
        elements.btnSelectAllVisible.addEventListener('click', () => {
            const filtered = state.releases.filter(item => {
                const matchesCategory = state.currentFilter === 'all' || item.type === state.currentFilter;
                const q = state.searchQuery.toLowerCase();
                const matchesSearch = !q || 
                    item.date.toLowerCase().includes(q) ||
                    item.type.toLowerCase().includes(q) ||
                    item.text.toLowerCase().includes(q);
                return matchesCategory && matchesSearch;
            });
            
            if (filtered.length === 0) return;
            
            const allSelected = filtered.every(item => state.selectedIds.has(item.id));
            
            if (allSelected) {
                // Deselect visible
                filtered.forEach(item => state.selectedIds.delete(item.id));
                showToast("Deselected visible updates");
            } else {
                // Select visible
                filtered.forEach(item => state.selectedIds.add(item.id));
                showToast(`Selected ${filtered.length} updates`);
            }
            
            updateFloatingBar();
            renderCards();
        });
    }

    // Close modal on click outside content
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) {
            closeUrl();
        }
    });
    
    function closeUrl() {
        closeModal();
    }

    // --- Init Call ---
    initTheme();
    loadReleases(false);
});
