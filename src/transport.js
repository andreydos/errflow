/**
 * HTTP transport for errflow-js
 */

import { devLog } from './utils.js';

/**
 * Default timeout in milliseconds
 */
const DEFAULT_TIMEOUT = 3000;

/**
 * Create a transport for sending events
 * @param {object} options - Transport options
 * @returns {object} Transport instance
 */
export function createTransport(options = {}) {
  const {
    endpoint = 'http://localhost:8000/api/v1/events',
    projectKey = 'demo-web',
    projectSecret = 'demo-secret',
    timeout = DEFAULT_TIMEOUT
  } = options;

  /**
   * Send an event to the backend
   * @param {object} event - Event payload
   * @param {object} sendOptions - Additional options
   * @returns {Promise<object>} Response from server
   */
  async function send(event, sendOptions = {}) {
    const { retry = true } = sendOptions;
    
    try {
      const response = await attemptSend(event);
      return response;
    } catch (err) {
      // Retry once for network errors only
      if (retry && isNetworkError(err)) {
        devLog('warn', 'First send attempt failed, retrying...', err.message);
        try {
          const response = await attemptSend(event);
          return response;
        } catch (retryErr) {
          devLog('error', 'Retry failed:', retryErr.message);
          throw retryErr;
        }
      }
      throw err;
    }
  }

  /**
   * Attempt to send an event
   * @param {object} event - Event payload
   * @returns {Promise<object>}
   */
  async function attemptSend(event) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const fetchOptions = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Project-Key': projectKey,
          'Authorization': `Bearer ${projectSecret}`
        },
        body: JSON.stringify(event),
        signal: controller.signal
      };

      // Add keepalive if supported (for sending during page unload)
      if ('keepalive' in Request.prototype) {
        fetchOptions.keepalive = true;
      }

      const response = await fetch(endpoint, fetchOptions);

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      return data;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Check if an error is a network error (worth retrying)
   * @param {Error} err
   * @returns {boolean}
   */
  function isNetworkError(err) {
    if (!err) return false;
    
    // AbortError from timeout
    if (err.name === 'AbortError') return true;
    
    // TypeError usually indicates network failure in fetch
    if (err.name === 'TypeError') return true;
    
    // Check message for common network error patterns
    const message = String(err.message || '').toLowerCase();
    return (
      message.includes('network') ||
      message.includes('failed to fetch') ||
      message.includes('load failed') ||
      message.includes('connection')
    );
  }

  /**
   * Send event using sendBeacon (for unload scenarios)
   * @param {object} event - Event payload
   * @returns {boolean} True if queued successfully
   */
  function sendBeacon(event) {
    try {
      if (typeof navigator === 'undefined' || !navigator.sendBeacon) {
        return false;
      }

      const blob = new Blob([JSON.stringify(event)], {
        type: 'application/json'
      });

      // Note: sendBeacon doesn't support custom headers
      // This is a fallback that may not work with auth
      return navigator.sendBeacon(endpoint, blob);
    } catch {
      return false;
    }
  }

  return {
    send,
    sendBeacon
  };
}

