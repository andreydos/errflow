/**
 * Utility functions for errflow-js
 */

/**
 * Safely get a nested property from an object
 * @param {object} obj - The object to access
 * @param {string} path - Dot-separated path
 * @param {*} defaultValue - Default value if path not found
 * @returns {*}
 */
export function safeGet(obj, path, defaultValue = undefined) {
  try {
    const keys = path.split('.');
    let result = obj;
    for (const key of keys) {
      if (result == null) return defaultValue;
      result = result[key];
    }
    return result !== undefined ? result : defaultValue;
  } catch {
    return defaultValue;
  }
}

/**
 * Safely stringify an object to JSON
 * @param {*} value - Value to stringify
 * @returns {string}
 */
export function safeStringify(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Check if we are in a browser environment
 * @returns {boolean}
 */
export function isBrowser() {
  return typeof window !== 'undefined' && typeof window.document !== 'undefined';
}

/**
 * Get current URL safely
 * @returns {string}
 */
export function getCurrentUrl() {
  try {
    if (isBrowser()) {
      return window.location.href;
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Get user agent safely
 * @returns {string}
 */
export function getUserAgent() {
  try {
    if (isBrowser() && navigator) {
      return navigator.userAgent || '';
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Generate a simple unique ID
 * @returns {string}
 */
export function generateId() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }
}

/**
 * Merge objects shallowly, ignoring null/undefined
 * @param  {...object} objects
 * @returns {object}
 */
export function shallowMerge(...objects) {
  const result = {};
  for (const obj of objects) {
    if (obj && typeof obj === 'object') {
      Object.assign(result, obj);
    }
  }
  return result;
}

/**
 * Truncate a string to a maximum length
 * @param {string} str - String to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string}
 */
export function truncate(str, maxLength = 1000) {
  if (typeof str !== 'string') return '';
  if (str.length <= maxLength) return str;
  return str.substring(0, maxLength) + '...';
}

/**
 * Log to console in development only
 * @param {string} level - Log level
 * @param  {...any} args - Arguments to log
 */
export function devLog(level, ...args) {
  try {
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'production') {
      return;
    }
    if (typeof console !== 'undefined' && console[level]) {
      console[level]('[errflow]', ...args);
    }
  } catch {
    // Silently ignore logging errors
  }
}

