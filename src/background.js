import { getOdooMode, getUrlForMode, toggleNormalDebug } from './utils/urlHandler.js';
import { processIcon } from './utils/imageProcessor.js';

// Default Theme
const DEFAULT_THEME_ID = 'monkey';

let currentThemeId = DEFAULT_THEME_ID;
let clickTimer = null;
const CLICK_DELAY = 250; // ms to wait for double click
let settingsLoaded = false;
let settingsPromise = null;

// Cache for processed icon ImageData objects
// Key: iconPath, Value: ImageData
const iconCache = new Map();

// Processing Queue for deduplication
// Key: iconPath, Value: Promise<ImageData|null>
const processingQueue = new Map();

// --- Initialization & Storage ---

async function loadSettings() {
  const data = await chrome.storage.sync.get('themeId');
  let newThemeId = DEFAULT_THEME_ID;

  if (data.themeId) {
    // Migration: man -> person
    if (data.themeId === 'man') {
      newThemeId = 'person';
      chrome.storage.sync.set({ themeId: 'person' });
    } else {
      newThemeId = data.themeId;
    }
  }

  // If theme changed (or initial load), clear cache to ensure we fetch new icons
  if (currentThemeId !== newThemeId) {
    iconCache.clear();
    processingQueue.clear(); // Invalidate any pending requests for old theme
    currentThemeId = newThemeId;
  }
  
  settingsLoaded = true;
}

// Start loading settings immediately
settingsPromise = loadSettings();

chrome.runtime.onInstalled.addListener(async () => {
  await settingsPromise;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) updateIcon(tabs[0]);
  });
});

chrome.runtime.onStartup.addListener(async () => {
  await settingsPromise;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.themeId) {
    const newThemeId = changes.themeId.newValue;
    if (currentThemeId !== newThemeId) {
        currentThemeId = newThemeId;
        // Clear cache so we don't serve old theme icons
        iconCache.clear();
        processingQueue.clear();
        
        // Update all tabs to reflect the new theme immediately
        chrome.tabs.query({}, (tabs) => {
            if (chrome.runtime.lastError) return; // Tab query failed
            for (const tab of tabs) {
                updateIcon(tab);
            }
        });
    }
  }
});


// --- Icon Management ---

function getIconPath(mode) {
  return `/src/icons/${currentThemeId}${mode}.png`;
}

/**
 * Helper to safely set the extension icon, ignoring errors if tab closed.
 */
async function safeSetIcon(details) {
  try {
    await chrome.action.setIcon(details);
  } catch (error) {
    // Check if it's a "tab does not exist" type error, which is common and benign
    if (error.message.includes('No tab with id') || 
        (chrome.runtime.lastError && chrome.runtime.lastError.message.includes('No tab with id'))) {
        // Ignore
        return;
    }
    console.error('Failed to set icon:', error);
  }
}

/**
 * Fetches or processes the icon, using cache and request deduplication.
 */
async function getProcessedIcon(iconPath) {
  // 1. Check Cache
  if (iconCache.has(iconPath)) {
    return iconCache.get(iconPath);
  }

  // 2. Check In-Flight Requests (Deduplication)
  if (processingQueue.has(iconPath)) {
    return await processingQueue.get(iconPath);
  }

  // 3. Start New Request
  const task = processIcon(iconPath).then(data => {
    if (data) {
        iconCache.set(iconPath, data);
    }
    processingQueue.delete(iconPath); // Cleanup queue
    return data;
  });

  processingQueue.set(iconPath, task);
  return await task;
}

async function updateIcon(tab) {
  // Wait for settings to load if they haven't yet
  if (!settingsLoaded) {
    await settingsPromise;
  }

  if (!tab || !tab.url || !tab.id) return;
  
  const mode = getOdooMode(tab.url);
  const iconPath = getIconPath(mode);
  
  try {
    const processedImageData = await getProcessedIcon(iconPath);

    if (processedImageData) {
      await safeSetIcon({
        tabId: tab.id,
        imageData: {
          '128': processedImageData
        }
      });
    } else {
      // Fallback
      await safeSetIcon({
        tabId: tab.id,
        path: iconPath
      });
    }
  } catch (error) {
    // Global fallback for any unexpected errors
    try {
        await safeSetIcon({ tabId: tab.id, path: iconPath });
    } catch(e) {}
  }
}

// --- Event Listeners ---

// Handle Command Shortcuts
chrome.commands.onCommand.addListener(async (command) => {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (chrome.runtime.lastError || !tabs || !tabs[0]) return;
  
  const tab = tabs[0];
  if (!tab.url) return;

  let nextUrl = tab.url;

  switch (command) {
    case 'set_mode_normal':
      nextUrl = getUrlForMode(tab.url, 'normal');
      break;
    case 'set_mode_debug':
      nextUrl = getUrlForMode(tab.url, 'debug');
      break;
    case 'set_mode_assets':
      nextUrl = getUrlForMode(tab.url, 'assets');
      break;
    default:
        return; 
  }

  if (nextUrl !== tab.url) {
    chrome.tabs.update(tab.id, { url: nextUrl }, () => {
        // Handle update errors (e.g. navigation blocked)
        if (chrome.runtime.lastError) {
            console.debug('Navigation failed:', chrome.runtime.lastError);
        }
    });
  }
});


// Handle Click (Single vs Double)
chrome.action.onClicked.addListener((tab) => {
  if (!tab.url) return;

  if (clickTimer) {
    // Double click detected
    clearTimeout(clickTimer);
    clickTimer = null;
    handleDoubleClick(tab);
  } else {
    // Wait to see if it's a double click
    clickTimer = setTimeout(() => {
      clickTimer = null;
      handleSingleClick(tab);
    }, CLICK_DELAY);
  }
});

function handleSingleClick(tab) {
  const nextUrl = toggleNormalDebug(tab.url);
  if (nextUrl !== tab.url) {
    chrome.tabs.update(tab.id, { url: nextUrl }, () => {
        if (chrome.runtime.lastError) {/* ignore */}
    });
  }
}

function handleDoubleClick(tab) {
  const currentMode = getOdooMode(tab.url);
  let nextUrl;
  
  if (currentMode === 'assets') {
    nextUrl = getUrlForMode(tab.url, 'normal');
  } else {
    nextUrl = getUrlForMode(tab.url, 'assets');
  }

  if (nextUrl !== tab.url) {
    chrome.tabs.update(tab.id, { url: nextUrl }, () => {
        if (chrome.runtime.lastError) {/* ignore */}
    });
  }
}

// Update icon on navigation
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // Optimization: Only update icon if URL changed or status is complete (loading finished)
  if (changeInfo.status === 'complete' || changeInfo.url) {
    updateIcon(tab);
  }
});

// Update icon on tab switch
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
      const tab = await chrome.tabs.get(activeInfo.tabId);
      if (chrome.runtime.lastError) return;
      updateIcon(tab);
  } catch (e) {
      // Tab might have closed immediately
  }
});

// Initial load
settingsPromise.then(() => {
    // Set the global default icon immediately
    const defaultPath = '/src/icons/monkeynormal.png';
    // We can set the path globally as a fallback
    chrome.action.setIcon({ path: defaultPath });
    
    // Also pre-warm cache for the *actual* user selected theme
    // We can't just call getProcessedIcon because we need to set the icon.
    // And to set the icon globally with imageData, we need to be careful.
    // The safest way on startup is to just let the tabs update themselves via the query below.
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) updateIcon(tabs[0]);
    });
});
