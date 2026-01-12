/**
 * Main client for errflow-js
 */

import { createTransport } from './transport.js';
import { createBreadcrumbManager } from './breadcrumbs.js';
import { createRateLimiter } from './rate-limit.js';
import { normalizeException, createMessageException, extractLevel } from './capture.js';
import { getCurrentUrl, getUserAgent, shallowMerge, devLog, isBrowser } from './utils.js';
import { createAutoInstrumentation } from './auto-breadcrumbs.js';

/**
 * Default configuration options
 */
const DEFAULT_OPTIONS = {
  endpoint: 'http://localhost:8000/api/v1/events',
  projectKey: 'demo-web',
  projectSecret: 'demo-secret',
  platform: 'react',
  environment: 'dev',
  release: 'demo-web@0.1.0',
  user: { id: 'demo-user', email: null },
  tags: {},
  enabled: true,
  maxBreadcrumbs: 20,
  rateLimit: { maxEvents: 5, perSeconds: 10 },
  autoBreadcrumbs: true  // Enable automatic breadcrumb capture
};

/**
 * Create an Errflow client instance
 * @param {object} options - Configuration options
 * @returns {object} Client instance
 */
export function createErrflowClient(options = {}) {
  // Merge options with defaults
  const config = {
    ...DEFAULT_OPTIONS,
    ...options,
    user: shallowMerge(DEFAULT_OPTIONS.user, options.user),
    tags: shallowMerge(DEFAULT_OPTIONS.tags, options.tags),
    rateLimit: shallowMerge(DEFAULT_OPTIONS.rateLimit, options.rateLimit)
  };

  // Internal state
  let currentUser = { ...config.user };
  let currentTags = { ...config.tags };
  let enabled = config.enabled;
  let isShutdown = false;

  // Create subsystems
  const transport = createTransport({
    endpoint: config.endpoint,
    projectKey: config.projectKey,
    projectSecret: config.projectSecret
  });

  const breadcrumbs = createBreadcrumbManager(config.maxBreadcrumbs);
  const rateLimiter = createRateLimiter(config.rateLimit);

  // Store references to global handlers for removal
  let errorHandler = null;
  let rejectionHandler = null;
  let autoInstrumentation = null;

  /**
   * Build a complete event payload
   * @param {object} exception - Normalized exception object
   * @param {object} context - Additional context
   * @returns {object} Event payload matching backend contract
   */
  function buildEventPayload(exception, context = {}) {
    const level = extractLevel(context, 'error');
    
    return {
      platform: config.platform,
      environment: config.environment,
      release: config.release,
      level,
      timestamp: new Date().toISOString(),
      exception: {
        name: exception.name,
        message: exception.message,
        stack: exception.stack
      },
      request: {
        url: getCurrentUrl(),
        user_agent: getUserAgent()
      },
      tags: shallowMerge(currentTags, context.tags),
      user: shallowMerge(currentUser, context.user),
      breadcrumbs: breadcrumbs.getAll()
    };
  }

  /**
   * Send an event to the backend
   * @param {object} event - Event payload
   * @returns {Promise<object|null>} Server response or null on failure
   */
  async function sendEvent(event) {
    if (!enabled || isShutdown) {
      devLog('warn', 'Client is disabled or shut down, event dropped');
      return null;
    }

    // Check rate limit
    if (!rateLimiter.tryAcquire()) {
      devLog('warn', 'Rate limit exceeded, event dropped');
      return null;
    }

    try {
      const response = await transport.send(event);
      devLog('log', 'Event sent successfully:', response);
      return response;
    } catch (err) {
      devLog('error', 'Failed to send event:', err.message);
      return null;
    }
  }

  /**
   * Capture an exception
   * @param {Error|*} error - The error to capture
   * @param {object} context - Additional context
   * @returns {Promise<object|null>} Server response or null
   */
  async function captureException(error, context = {}) {
    try {
      const exception = normalizeException(error);
      const event = buildEventPayload(exception, context);
      return await sendEvent(event);
    } catch (err) {
      devLog('error', 'Error in captureException:', err.message);
      return null;
    }
  }

  /**
   * Capture a message
   * @param {string} message - The message to capture
   * @param {object} context - Additional context
   * @returns {Promise<object|null>} Server response or null
   */
  async function captureMessage(message, context = {}) {
    try {
      const level = extractLevel(context, 'error');
      const exception = createMessageException(message, level);
      const event = buildEventPayload(exception, context);
      return await sendEvent(event);
    } catch (err) {
      devLog('error', 'Error in captureMessage:', err.message);
      return null;
    }
  }

  /**
   * Add a breadcrumb
   * @param {string} type - Breadcrumb type
   * @param {string} message - Breadcrumb message
   * @returns {object|null} The created breadcrumb
   */
  function addBreadcrumb(type, message) {
    try {
      return breadcrumbs.add(type, message);
    } catch (err) {
      devLog('error', 'Error adding breadcrumb:', err.message);
      return null;
    }
  }

  /**
   * Set the current user
   * @param {object} user - User object with id and optional email
   */
  function setUser(user) {
    try {
      if (user && typeof user === 'object') {
        currentUser = {
          id: String(user.id || 'anonymous'),
          email: user.email ? String(user.email) : null
        };
      }
    } catch (err) {
      devLog('error', 'Error setting user:', err.message);
    }
  }

  /**
   * Set or merge tags
   * @param {object} tags - Tags to set
   */
  function setTags(tags) {
    try {
      if (tags && typeof tags === 'object') {
        currentTags = shallowMerge(currentTags, tags);
      }
    } catch (err) {
      devLog('error', 'Error setting tags:', err.message);
    }
  }

  /**
   * Flush any pending events (no-op for immediate sending)
   * @returns {Promise<void>}
   */
  async function flush() {
    // Currently events are sent immediately, so this is a no-op
    // Included for API completeness
    return Promise.resolve();
  }

  /**
   * Shutdown the client and remove global handlers
   */
  function shutdown() {
    isShutdown = true;
    enabled = false;
    removeGlobalHandlers();
    breadcrumbs.clear();
    rateLimiter.reset();
    devLog('log', 'Errflow client shut down');
  }

  /**
   * Global error handler
   * @param {ErrorEvent} event
   */
  function handleGlobalError(event) {
    try {
      // Prevent handler from crashing
      const error = event.error || event;
      addBreadcrumb('error', `Uncaught error: ${event.message || 'Unknown'}`);
      captureException(error, { level: 'error' });
    } catch {
      // Never throw from global handler
    }
  }

  /**
   * Global unhandled rejection handler
   * @param {PromiseRejectionEvent} event
   */
  function handleUnhandledRejection(event) {
    try {
      const reason = event.reason;
      const message = reason?.message || String(reason) || 'Unhandled promise rejection';
      addBreadcrumb('error', `Unhandled rejection: ${message}`);
      captureException(reason, { level: 'error' });
    } catch {
      // Never throw from global handler
    }
  }

  /**
   * Attach global error handlers
   */
  function attachGlobalHandlers() {
    if (!isBrowser()) return;

    try {
      errorHandler = handleGlobalError;
      rejectionHandler = handleUnhandledRejection;
      
      window.addEventListener('error', errorHandler);
      window.addEventListener('unhandledrejection', rejectionHandler);
      
      devLog('log', 'Global error handlers attached');
    } catch (err) {
      devLog('error', 'Failed to attach global handlers:', err.message);
    }
  }

  /**
   * Initialize auto-instrumentation for breadcrumbs
   * Captures clicks, navigation, HTTP requests, and console logs automatically
   */
  function initAutoInstrumentation() {
    if (!config.autoBreadcrumbs) return;

    try {
      autoInstrumentation = createAutoInstrumentation(addBreadcrumb);
      devLog('log', 'Auto-instrumentation enabled');
    } catch (err) {
      devLog('error', 'Failed to init auto-instrumentation:', err.message);
    }
  }

  /**
   * Remove global error handlers
   */
  function removeGlobalHandlers() {
    if (!isBrowser()) return;

    try {
      if (errorHandler) {
        window.removeEventListener('error', errorHandler);
        errorHandler = null;
      }
      if (rejectionHandler) {
        window.removeEventListener('unhandledrejection', rejectionHandler);
        rejectionHandler = null;
      }
      if (autoInstrumentation) {
        autoInstrumentation.cleanup();
        autoInstrumentation = null;
      }
      devLog('log', 'Global error handlers removed');
    } catch (err) {
      devLog('error', 'Failed to remove global handlers:', err.message);
    }
  }

  // Attach global handlers on creation
  attachGlobalHandlers();
  
  // Initialize auto-instrumentation
  initAutoInstrumentation();

  // Return public API
  return {
    captureException,
    captureMessage,
    addBreadcrumb,
    setUser,
    setTags,
    flush,
    shutdown,
    
    // Expose for debugging/testing
    _getBreadcrumbs: () => breadcrumbs.getAll(),
    _getRateLimitState: () => rateLimiter.getState(),
    _getConfig: () => ({ ...config })
  };
}

