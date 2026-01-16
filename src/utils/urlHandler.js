// Fast mode detection - avoids regex where possible
export function getOdooMode(url) {
  const q = url.indexOf('?');
  const h = url.indexOf('#');
  
  // Check query string
  if (q !== -1) {
    const end = h !== -1 ? h : url.length;
    const params = url.slice(q + 1, end);
    const di = params.indexOf('debug=');
    if (di !== -1) {
      const start = di + 6;
      const amp = params.indexOf('&', start);
      const val = params.slice(start, amp !== -1 ? amp : undefined);
      if (val === 'assets') return 'assets';
      if (val === '1' || val === 'true' || val === '') return 'debug';
    }
  }
  
  // Check hash
  if (h !== -1) {
    const hash = url.slice(h);
    if (hash.indexOf('debug=assets') !== -1) return 'assets';
    if (hash.indexOf('debug=1') !== -1 || hash.indexOf('debug=true') !== -1 || 
        hash.indexOf('debug=&') !== -1 || hash.endsWith('debug=')) return 'debug';
  }
  
  return 'normal';
}

// Fast URL modification
export function getUrlForMode(url, mode) {
  try {
    const u = new URL(url);
    
    // Clean hash
    if (u.hash.indexOf('debug=') !== -1) {
      u.hash = u.hash.replace(/([#&])debug=[^&]*/g, '$1').replace(/#&/, '#').replace(/&$/, '');
    }
    
    // Set param
    if (mode === 'normal') {
      u.searchParams.delete('debug');
    } else {
      u.searchParams.set('debug', mode === 'assets' ? 'assets' : '1');
    }
    
    return u.href;
  } catch {
    return url;
  }
}
