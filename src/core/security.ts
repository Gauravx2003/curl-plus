import path from 'node:path';
import type { PathValidationResult } from './types.js';

/**
 * Validates a request ID according to PRD section 2.4 / 7.7.
 * Request IDs must be safe relative paths:
 * - No .yml or .yaml suffix
 * - No .. path traversal
 * - No hidden (dot-prefixed) path segments
 * - No absolute paths
 */
export function validateRequestId(requestId: string): PathValidationResult {
  if (!requestId || typeof requestId !== 'string' || requestId.trim() === '') {
    return {
      valid: false,
      error: 'Request ID cannot be empty',
    };
  }

  const trimmed = requestId.trim();

  // Check for file extensions .yml or .yaml
  if (/\.ya?ml$/i.test(trimmed)) {
    return {
      valid: false,
      error: `Request ID must not contain .yml or .yaml extension: "${trimmed}"`,
    };
  }

  // Check for absolute paths
  if (path.isAbsolute(trimmed) || /^[a-zA-Z]:[\\/]/.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('\\')) {
    return {
      valid: false,
      error: `Request ID must be a relative path, received absolute path: "${trimmed}"`,
    };
  }

  // Normalize separators to forward slashes for checking segments
  const normalizedPath = trimmed.replace(/\\/g, '/');
  const segments = normalizedPath.split('/').filter(Boolean);

  if (segments.length === 0) {
    return {
      valid: false,
      error: `Invalid request ID format: "${trimmed}"`,
    };
  }

  for (const segment of segments) {
    if (segment === '.' || segment === '..') {
      return {
        valid: false,
        error: `Request ID contains invalid path traversal segment: "${segment}"`,
      };
    }
    if (segment.startsWith('.')) {
      return {
        valid: false,
        error: `Request ID contains hidden (dot-prefixed) path segment: "${segment}"`,
      };
    }
  }

  const cleanRelativePath = segments.join('/');

  return {
    valid: true,
    relativePath: cleanRelativePath,
  };
}
