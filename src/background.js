import { getOdooMode, getUrlForMode } from './utils/urlHandler.js';
import { processIcon, createSparkleFrames } from './utils/imageProcessor.js';

let themeId = null;
let clickTimer = null;
const iconCache = new Map();
const pendingUpdates = [];
const MODES = ['normal', 'debug', 'assets'];
const MODE_MAP = { set_mode_normal: 'normal', set_mode_debug: 'debug', set_mode_assets: 'assets' };

// Christmas animation state
const christmasAnimations = new Map(); // tabId -> interval
let sparkleFrames = null;

// --- Create Christmas sparkle frames ---
async function ensureSparkleFrames() {
  if (sparkleFrames) return;
  const basePath = chrome.runtime.getURL('src/icons/christmasdebug.png');
  const baseIcon = iconCache.get(basePath) || await processIcon(basePath);
  if (baseIcon) {
    sparkleFrames = createSparkleFrames(baseIcon, 6);
  }
}

// --- Start Christmas animation for a tab ---
function startChristmasAnimation(tabId) {
  if (christmasAnimations.has(tabId)) return;
  
  ensureSparkleFrames().then(() => {
    if (!sparkleFrames || sparkleFrames.length === 0) return;
    
    let frameIndex = 0;
    const interval = setInterval(() => {
      chrome.action.setIcon({
        tabId,
        imageData: { 128: sparkleFrames[frameIndex] }
      }).catch(() => stopChristmasAnimation(tabId));
      frameIndex = (frameIndex + 1) % sparkleFrames.length;
    }, 300);
    
    christmasAnimations.set(tabId, interval);
    
    // Set initial icon
    chrome.action.setIcon({
      tabId,
      imageData: { 128: sparkleFrames[0] }
    }).catch(() => {});
  });
}

// --- Stop Christmas animation for a tab ---
function stopChristmasAnimation(tabId) {
  const interval = christmasAnimations.get(tabId);
  if (interval) {
    clearInterval(interval);
    christmasAnimations.delete(tabId);
  }
}

// --- Set global default icon ---
function setGlobalIcon(mode) {
  if (!themeId) return;
  const path = chrome.runtime.getURL(`src/icons/${themeId}${mode}.png`);
  chrome.action.setIcon(iconCache.has(path)
    ? { imageData: { 128: iconCache.get(path) } }
    : { path }
  ).catch(() => {});
}

// --- Set per-tab icon ---
function setTabIcon(tabId, mode) {
  if (!themeId) return;
  
  // Handle Christmas debug animation
  if (themeId === 'christmas' && mode === 'debug') {
    startChristmasAnimation(tabId);
    return;
  }
  
  // Stop animation if switching away from Christmas debug
  stopChristmasAnimation(tabId);
  
  const path = chrome.runtime.getURL(`src/icons/${themeId}${mode}.png`);
  chrome.action.setIcon(iconCache.has(path)
    ? { tabId, imageData: { 128: iconCache.get(path) } }
    : { tabId, path }
  ).catch(() => {});
}

// --- Precache all theme icons ---
function precacheIcons() {
  if (!themeId) return Promise.resolve();
  return Promise.all(MODES.map(mode => {
    const path = chrome.runtime.getURL(`src/icons/${themeId}${mode}.png`);
    if (iconCache.has(path)) return;
    return processIcon(path).then(data => data && iconCache.set(path, data));
  }));
}

// --- Process queued updates ---
function flushPendingUpdates() {
  while (pendingUpdates.length) {
    const tab = pendingUpdates.shift();
    if (tab?.url && tab?.id) setTabIcon(tab.id, getOdooMode(tab.url));
  }
}

// --- Initialization ---
const ready = (async () => {
  const session = await chrome.storage.session.get('themeId');
  if (session.themeId) {
    themeId = session.themeId;
    setGlobalIcon('normal');
    flushPendingUpdates();
  }
  
  const sync = await chrome.storage.sync.get('themeId');
  let syncTheme = sync.themeId;
  
  if (syncTheme === 'man') {
    syncTheme = 'person';
    chrome.storage.sync.set({ themeId: 'person' });
  }
  
  const finalTheme = syncTheme || 'monkey';
  
  if (finalTheme !== themeId) {
    themeId = finalTheme;
    chrome.storage.session.set({ themeId: finalTheme });
    iconCache.clear();
    setGlobalIcon('normal');
    flushPendingUpdates();
  }
  
  await precacheIcons();
  chrome.tabs.query({}, tabs => tabs.forEach(t => t?.url && setTabIcon(t.id, getOdooMode(t.url))));
})();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.themeId?.newValue && changes.themeId.newValue !== themeId) {
    // Stop all Christmas animations when theme changes
    christmasAnimations.forEach((_, tabId) => stopChristmasAnimation(tabId));
    sparkleFrames = null;
    
    themeId = changes.themeId.newValue;
    chrome.storage.session.set({ themeId });
    iconCache.clear();
    setGlobalIcon('normal');
    precacheIcons().then(() => chrome.tabs.query({}, tabs => tabs.forEach(t => t?.url && setTabIcon(t.id, getOdooMode(t.url)))));
  }
});

// --- Icon Management ---
function updateIcon(tab) {
  if (!tab?.url || !tab?.id) return;
  if (!themeId) {
    pendingUpdates.push(tab);
    return;
  }
  setTabIcon(tab.id, getOdooMode(tab.url));
}

// --- Navigation ---
function navigate(tabId, currentUrl, newUrl) {
  if (newUrl !== currentUrl) chrome.tabs.update(tabId, { url: newUrl });
}

// --- Click Handling ---
chrome.action.onClicked.addListener(tab => {
  if (!tab.url) return;
  if (clickTimer) {
    clearTimeout(clickTimer);
    clickTimer = null;
    navigate(tab.id, tab.url, getUrlForMode(tab.url, getOdooMode(tab.url) === 'assets' ? 'normal' : 'assets'));
  } else {
    clickTimer = setTimeout(() => {
      clickTimer = null;
      navigate(tab.id, tab.url, getUrlForMode(tab.url, getOdooMode(tab.url) === 'normal' ? 'debug' : 'normal'));
    }, 250);
  }
});

// --- Keyboard Shortcuts ---
chrome.commands.onCommand.addListener(cmd => {
  const mode = MODE_MAP[cmd];
  if (!mode) return;
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (tab?.url) navigate(tab.id, tab.url, getUrlForMode(tab.url, mode));
  });
});

// --- Tab Events ---
chrome.tabs.onUpdated.addListener((_, info, tab) => {
  if (info.url || info.status === 'complete') updateIcon(tab);
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId).then(updateIcon).catch(() => {});
});

// Clean up animations when tabs close
chrome.tabs.onRemoved.addListener(tabId => stopChristmasAnimation(tabId));

// Initial
ready.then(() => chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => tab && updateIcon(tab)));
