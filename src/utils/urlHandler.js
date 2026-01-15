/**
 * Determines the current Odoo debug mode from the URL.
 * @param {string} urlString 
 * @returns {'normal'|'debug'|'assets'}
 */
export function getOdooMode(urlString) {
  try {
    const url = new URL(urlString);
    const debugParam = url.searchParams.get('debug');

    if (debugParam === 'assets') {
      return 'assets';
    } else if (debugParam === '1' || debugParam === 'true' || debugParam === '') {
      return 'debug';
    }
    return 'normal';
  } catch (e) {
    console.error('Invalid URL:', urlString);
    return 'normal';
  }
}

/**
 * Returns the URL for a specific target mode.
 * @param {string} urlString 
 * @param {'normal'|'debug'|'assets'} targetMode 
 * @returns {string} The new URL
 */
export function getUrlForMode(urlString, targetMode) {
  try {
    const url = new URL(urlString);
    
    if (targetMode === 'normal') {
      url.searchParams.delete('debug');
    } else if (targetMode === 'debug') {
      url.searchParams.set('debug', '1');
    } else if (targetMode === 'assets') {
      url.searchParams.set('debug', 'assets');
    }

    return url.toString();
  } catch (e) {
    console.error('Error generating URL for mode:', e);
    return urlString;
  }
}

/**
 * Toggles between Normal and Debug modes only.
 * Normal -> Debug -> Normal
 * @param {string} urlString 
 * @returns {string} The new URL
 */
export function toggleNormalDebug(urlString) {
  const currentMode = getOdooMode(urlString);
  // If currently in assets, treat as debug and go to normal, or go to debug? 
  // User asked for "toggle between normal and debug". 
  // If we are in assets, usually a toggle should probably turn it off (normal).
  if (currentMode === 'normal') {
    return getUrlForMode(urlString, 'debug');
  } else {
    // Both 'debug' and 'assets' will toggle back to 'normal'
    return getUrlForMode(urlString, 'normal');
  }
}
