/**
 * Breadcrumb management for errflow-js
 */

/**
 * Create a breadcrumb manager
 * @param {number} maxBreadcrumbs - Maximum number of breadcrumbs to keep
 * @returns {object} Breadcrumb manager instance
 */
export function createBreadcrumbManager(maxBreadcrumbs = 20) {
  let breadcrumbs = [];
  let max = maxBreadcrumbs;

  /**
   * Add a breadcrumb
   * @param {string} type - Breadcrumb type (e.g., "ui", "http", "navigation")
   * @param {string} message - Breadcrumb message
   * @returns {object} The created breadcrumb
   */
  function add(type, message) {
    try {
      const breadcrumb = {
        type: String(type || 'default'),
        message: String(message || ''),
        timestamp: new Date().toISOString()
      };

      breadcrumbs.push(breadcrumb);

      // Trim to max size
      if (breadcrumbs.length > max) {
        breadcrumbs = breadcrumbs.slice(-max);
      }

      return breadcrumb;
    } catch {
      return null;
    }
  }

  /**
   * Get all breadcrumbs
   * @returns {Array} Copy of breadcrumbs array
   */
  function getAll() {
    return [...breadcrumbs];
  }

  /**
   * Get the last N breadcrumbs
   * @param {number} n - Number of breadcrumbs to get
   * @returns {Array}
   */
  function getLast(n = 10) {
    return breadcrumbs.slice(-n);
  }

  /**
   * Clear all breadcrumbs
   */
  function clear() {
    breadcrumbs = [];
  }

  /**
   * Set max breadcrumbs
   * @param {number} newMax - New maximum
   */
  function setMax(newMax) {
    max = newMax;
    if (breadcrumbs.length > max) {
      breadcrumbs = breadcrumbs.slice(-max);
    }
  }

  /**
   * Get current count
   * @returns {number}
   */
  function count() {
    return breadcrumbs.length;
  }

  return {
    add,
    getAll,
    getLast,
    clear,
    setMax,
    count
  };
}

