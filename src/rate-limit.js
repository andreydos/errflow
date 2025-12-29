/**
 * Rate limiting for errflow-js
 * Implements a sliding window rate limiter
 */

/**
 * Create a rate limiter
 * @param {object} options - Rate limit options
 * @param {number} options.maxEvents - Maximum events allowed
 * @param {number} options.perSeconds - Time window in seconds
 * @returns {object} Rate limiter instance
 */
export function createRateLimiter(options = {}) {
  const maxEvents = options.maxEvents || 5;
  const perSeconds = options.perSeconds || 10;
  const windowMs = perSeconds * 1000;
  
  // Array of timestamps for events in the current window
  let timestamps = [];

  /**
   * Clean up old timestamps outside the window
   */
  function cleanup() {
    const now = Date.now();
    const cutoff = now - windowMs;
    timestamps = timestamps.filter(ts => ts > cutoff);
  }

  /**
   * Check if an event is allowed and record it if so
   * @returns {boolean} True if event is allowed
   */
  function tryAcquire() {
    try {
      cleanup();
      
      if (timestamps.length >= maxEvents) {
        return false;
      }
      
      timestamps.push(Date.now());
      return true;
    } catch {
      // On error, allow the event
      return true;
    }
  }

  /**
   * Get current state for debugging
   * @returns {object}
   */
  function getState() {
    cleanup();
    return {
      currentCount: timestamps.length,
      maxEvents,
      perSeconds,
      remaining: Math.max(0, maxEvents - timestamps.length)
    };
  }

  /**
   * Reset the rate limiter
   */
  function reset() {
    timestamps = [];
  }

  return {
    tryAcquire,
    getState,
    reset
  };
}

