/**
 * Error capture and normalization for errflow-js
 */

import { truncate } from './utils.js';

/**
 * Normalize any thrown value into a standard exception object
 * @param {*} error - The error or value that was thrown
 * @returns {object} Normalized exception object
 */
export function normalizeException(error) {
  // Already an Error object
  if (error instanceof Error) {
    return {
      name: error.name || 'Error',
      message: truncate(error.message || 'Unknown error', 2000),
      stack: truncate(error.stack || '', 10000)
    };
  }

  // ErrorEvent from window.onerror
  if (error && typeof error === 'object' && 'message' in error) {
    const errorEvent = error;
    return {
      name: errorEvent.error?.name || 'Error',
      message: truncate(errorEvent.message || 'Unknown error', 2000),
      stack: truncate(errorEvent.error?.stack || buildStackFromEvent(errorEvent), 10000)
    };
  }

  // PromiseRejectionEvent
  if (error && typeof error === 'object' && 'reason' in error) {
    return normalizeException(error.reason);
  }

  // String thrown directly
  if (typeof error === 'string') {
    return {
      name: 'Error',
      message: truncate(error, 2000),
      stack: ''
    };
  }

  // Object with message property
  if (error && typeof error === 'object' && error.message) {
    return {
      name: error.name || 'Error',
      message: truncate(String(error.message), 2000),
      stack: truncate(error.stack || '', 10000)
    };
  }

  // Unknown type - try to stringify
  try {
    return {
      name: 'Error',
      message: truncate(String(error), 2000),
      stack: ''
    };
  } catch {
    return {
      name: 'Error',
      message: 'Unknown error',
      stack: ''
    };
  }
}

/**
 * Build a minimal stack trace from an ErrorEvent
 * @param {ErrorEvent} event
 * @returns {string}
 */
function buildStackFromEvent(event) {
  try {
    const filename = event.filename || 'unknown';
    const lineno = event.lineno || 0;
    const colno = event.colno || 0;
    return `    at ${filename}:${lineno}:${colno}`;
  } catch {
    return '';
  }
}

/**
 * Create an exception object for a manual message capture
 * @param {string} message - The message
 * @param {string} level - The level (error, warn, etc.)
 * @returns {object}
 */
export function createMessageException(message, level = 'error') {
  return {
    name: level === 'warn' ? 'Warning' : 'Message',
    message: truncate(String(message || ''), 2000),
    stack: ''
  };
}

/**
 * Extract level from context or default
 * @param {object} context
 * @param {string} defaultLevel
 * @returns {string}
 */
export function extractLevel(context, defaultLevel = 'error') {
  const validLevels = ['error', 'fatal', 'warn'];
  const level = context?.level;
  
  if (level && validLevels.includes(level)) {
    return level;
  }
  
  return defaultLevel;
}

