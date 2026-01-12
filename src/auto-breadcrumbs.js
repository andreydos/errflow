/**
 * Auto-instrumentation for breadcrumbs
 * Automatically captures user interactions, navigation, HTTP requests, and console logs
 */

import { isBrowser } from './utils.js';

/**
 * Create auto-breadcrumb instrumentation
 * @param {function} addBreadcrumb - Function to add a breadcrumb
 * @returns {object} Object with cleanup function
 */
export function createAutoInstrumentation(addBreadcrumb) {
  if (!isBrowser()) {
    return { cleanup: () => {} };
  }

  const cleanupFunctions = [];

  // 1. Capture click events
  const clickCleanup = instrumentClicks(addBreadcrumb);
  cleanupFunctions.push(clickCleanup);

  // 2. Capture navigation (History API)
  const navCleanup = instrumentNavigation(addBreadcrumb);
  cleanupFunctions.push(navCleanup);

  // 3. Capture fetch requests
  const fetchCleanup = instrumentFetch(addBreadcrumb);
  cleanupFunctions.push(fetchCleanup);

  // 4. Capture XMLHttpRequest
  const xhrCleanup = instrumentXHR(addBreadcrumb);
  cleanupFunctions.push(xhrCleanup);

  // 5. Capture console logs
  const consoleCleanup = instrumentConsole(addBreadcrumb);
  cleanupFunctions.push(consoleCleanup);

  return {
    cleanup: () => {
      cleanupFunctions.forEach(fn => {
        try {
          fn();
        } catch {
          // Ignore cleanup errors
        }
      });
    }
  };
}

/**
 * Instrument click events on the document
 * Only captures clicks on interactive elements (buttons, links, inputs, etc.)
 */
function instrumentClicks(addBreadcrumb) {
  const handler = (event) => {
    try {
      const target = event.target;
      if (!target) return;

      // Get element description (filters out non-interactive elements)
      const description = getElementDescription(target);
      if (description) {
        addBreadcrumb('ui.click', description);
      }
    } catch {
      // Never crash on instrumentation
    }
  };

  document.addEventListener('click', handler, true);

  return () => {
    document.removeEventListener('click', handler, true);
  };
}

/**
 * Get a human-readable description of an element
 * Returns null for non-interactive elements to reduce noise
 * @param {HTMLElement} element - The clicked element
 * @returns {string|null} Description or null if element should be ignored
 */
function getElementDescription(element) {
  try {
    const tag = element.tagName?.toLowerCase();
    if (!tag) return null;

    // Skip non-interactive elements
    const interactiveTags = ['a', 'button', 'input', 'select', 'textarea', 'label'];
    const isInteractive = interactiveTags.includes(tag) ||
      element.getAttribute('role') === 'button' ||
      element.onclick ||
      element.hasAttribute('onclick');

    // Also capture elements with data-testid or id
    const hasIdentifier = element.id || element.getAttribute('data-testid');

    if (!isInteractive && !hasIdentifier) {
      // Check parent for interactive element
      const parent = element.closest('button, a, [role="button"]');
      if (parent) {
        return getElementDescription(parent);
      }
      return null;
    }

    // Build description
    const parts = [tag];

    // Add identifier
    if (element.id) {
      parts.push(`#${element.id}`);
    } else if (element.getAttribute('data-testid')) {
      parts.push(`[data-testid="${element.getAttribute('data-testid')}"]`);
    } else if (element.className && typeof element.className === 'string') {
      const firstClass = element.className.split(' ')[0];
      if (firstClass && firstClass.length < 30) {
        parts.push(`.${firstClass}`);
      }
    }

    // Add text content for buttons/links
    if (['button', 'a'].includes(tag) || element.getAttribute('role') === 'button') {
      const text = (element.textContent || '').trim().slice(0, 30);
      if (text) {
        parts.push(`"${text}"`);
      }
    }

    // Add type for inputs
    if (tag === 'input') {
      const type = element.getAttribute('type') || 'text';
      parts.push(`[type="${type}"]`);
    }

    return parts.join(' ');
  } catch {
    return null;
  }
}

/**
 * Instrument History API for navigation
 */
function instrumentNavigation(addBreadcrumb) {
  // Capture initial page load
  addBreadcrumb('navigation', `page load: ${window.location.pathname}`);

  // Store original methods
  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  // Wrap pushState
  history.pushState = function (...args) {
    const result = originalPushState.apply(this, args);
    try {
      const url = args[2] || window.location.pathname;
      addBreadcrumb('navigation', `pushState: ${url}`);
    } catch {
      // Ignore
    }
    return result;
  };

  // Wrap replaceState
  history.replaceState = function (...args) {
    const result = originalReplaceState.apply(this, args);
    try {
      const url = args[2] || window.location.pathname;
      addBreadcrumb('navigation', `replaceState: ${url}`);
    } catch {
      // Ignore
    }
    return result;
  };

  // Listen for popstate (back/forward)
  const popstateHandler = () => {
    try {
      addBreadcrumb('navigation', `popstate: ${window.location.pathname}`);
    } catch {
      // Ignore
    }
  };
  window.addEventListener('popstate', popstateHandler);

  return () => {
    history.pushState = originalPushState;
    history.replaceState = originalReplaceState;
    window.removeEventListener('popstate', popstateHandler);
  };
}

/**
 * Instrument fetch API
 */
function instrumentFetch(addBreadcrumb) {
  if (typeof fetch !== 'function') {
    return () => {};
  }

  const originalFetch = window.fetch;

  window.fetch = async function (input, init) {
    const method = init?.method || 'GET';
    const url = typeof input === 'string' ? input : input?.url || 'unknown';
    const shortUrl = truncateUrl(url);

    try {
      const response = await originalFetch.apply(this, arguments);
      addBreadcrumb('http', `${method} ${shortUrl} [${response.status}]`);
      return response;
    } catch (error) {
      addBreadcrumb('http', `${method} ${shortUrl} [failed]`);
      throw error;
    }
  };

  return () => {
    window.fetch = originalFetch;
  };
}

/**
 * Instrument XMLHttpRequest
 */
function instrumentXHR(addBreadcrumb) {
  if (typeof XMLHttpRequest !== 'function') {
    return () => {};
  }

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    this._errflowMethod = method;
    this._errflowUrl = url;
    return originalOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function () {
    const xhr = this;
    const method = xhr._errflowMethod || 'GET';
    const url = truncateUrl(xhr._errflowUrl || 'unknown');

    const onLoadEnd = () => {
      try {
        const status = xhr.status || 0;
        addBreadcrumb('http', `${method} ${url} [${status}]`);
      } catch {
        // Ignore
      }
    };

    xhr.addEventListener('loadend', onLoadEnd);
    return originalSend.apply(this, arguments);
  };

  return () => {
    XMLHttpRequest.prototype.open = originalOpen;
    XMLHttpRequest.prototype.send = originalSend;
  };
}

/**
 * Instrument console methods
 */
function instrumentConsole(addBreadcrumb) {
  const methods = ['log', 'warn', 'error', 'info'];
  const originals = {};

  methods.forEach(method => {
    originals[method] = console[method];

    console[method] = function (...args) {
      try {
        const message = args
          .map(arg => {
            if (typeof arg === 'string') return arg;
            if (arg instanceof Error) return arg.message;
            try {
              return JSON.stringify(arg);
            } catch {
              return String(arg);
            }
          })
          .join(' ')
          .slice(0, 100);

        // Skip errflow's own logs
        if (!message.includes('[errflow]')) {
          addBreadcrumb(`console.${method}`, message);
        }
      } catch {
        // Ignore
      }

      return originals[method].apply(this, args);
    };
  });

  return () => {
    methods.forEach(method => {
      console[method] = originals[method];
    });
  };
}

/**
 * Truncate URL for breadcrumb display
 */
function truncateUrl(url) {
  try {
    if (url.length <= 60) return url;

    // Try to parse and show path only
    const parsed = new URL(url, window.location.origin);
    const path = parsed.pathname + parsed.search;
    if (path.length <= 60) return path;

    return path.slice(0, 57) + '...';
  } catch {
    return url.slice(0, 57) + '...';
  }
}

