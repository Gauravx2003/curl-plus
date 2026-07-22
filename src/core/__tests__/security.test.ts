import { describe, it, expect } from 'vitest';
import { validateRequestId } from '../security.js';

describe('validateRequestId', () => {
  it('accepts valid relative request IDs', () => {
    const validIds = [
      'get-user',
      'users/get-user',
      'v1/auth/login',
      'deeply/nested/path/to/request',
    ];

    for (const id of validIds) {
      const result = validateRequestId(id);
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
      expect(result.relativePath).toBe(id);
    }
  });

  it('normalizes backslashes to forward slashes', () => {
    const result = validateRequestId('users\\get-user');
    expect(result.valid).toBe(true);
    expect(result.relativePath).toBe('users/get-user');
  });

  it('rejects IDs with .yml or .yaml extensions', () => {
    const invalidIds = [
      'get-user.yml',
      'users/get-user.yaml',
      'v1/login.YML',
      'test.Yaml',
    ];

    for (const id of invalidIds) {
      const result = validateRequestId(id);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('must not contain .yml or .yaml extension');
    }
  });

  it('rejects path traversal attempts', () => {
    const invalidIds = [
      '../get-user',
      'users/../../etc/passwd',
      './get-user',
      '..',
    ];

    for (const id of invalidIds) {
      const result = validateRequestId(id);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('invalid path traversal segment');
    }
  });

  it('rejects hidden (dot-prefixed) path segments', () => {
    const invalidIds = [
      '.git/config',
      'users/.hidden/request',
      '.env',
      'folder/.secret/get',
    ];

    for (const id of invalidIds) {
      const result = validateRequestId(id);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('hidden (dot-prefixed) path segment');
    }
  });

  it('rejects absolute paths', () => {
    const invalidIds = [
      '/etc/passwd',
      '/users/get-user',
      'C:\\Users\\admin\\request',
      'C:/requests/get-user',
    ];

    for (const id of invalidIds) {
      const result = validateRequestId(id);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('must be a relative path');
    }
  });

  it('rejects empty or whitespace input', () => {
    expect(validateRequestId('').valid).toBe(false);
    expect(validateRequestId('   ').valid).toBe(false);
  });
});
