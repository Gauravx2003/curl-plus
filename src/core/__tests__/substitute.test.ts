import { describe, it, expect } from 'vitest';
import { substituteVariables } from '../substitute.js';

describe('substituteVariables', () => {
  it('substitutes simple variables in strings', () => {
    const env = {
      base_url: 'http://localhost:3000',
      user_id: '42',
    };

    const input = '$base_url/users/$user_id';
    const { value, warnings } = substituteVariables(input, env);

    expect(value).toBe('http://localhost:3000/users/42');
    expect(warnings).toEqual([]);
  });

  it('substitutes bracketed ${var} placeholders', () => {
    const env = {
      host: 'api.example.com',
      port: '8080',
    };

    const input = 'http://${host}:${port}/status';
    const { value, warnings } = substituteVariables(input, env);

    expect(value).toBe('http://api.example.com:8080/status');
    expect(warnings).toEqual([]);
  });

  it('handles missing variables by preserving literal strings and generating warnings', () => {
    const env = {
      base_url: 'http://localhost:3000',
    };

    const input = '$base_url/users/$missing_var/${another_missing}';
    const { value, warnings } = substituteVariables(input, env);

    expect(value).toBe('http://localhost:3000/users/$missing_var/${another_missing}');
    expect(warnings).toHaveLength(2);
    expect(warnings[0]?.variableName).toBe('missing_var');
    expect(warnings[1]?.variableName).toBe('another_missing');
  });

  it('substitutes nested objects and arrays', () => {
    const env = {
      token: 'secret-token-123',
      name: 'Alice',
    };

    const input = {
      url: '$token/path',
      headers: {
        Authorization: 'Bearer $token',
      },
      tags: ['$name', 'static'],
    };

    const { value, warnings } = substituteVariables(input, env);

    expect(value).toEqual({
      url: 'secret-token-123/path',
      headers: {
        Authorization: 'Bearer secret-token-123',
      },
      tags: ['Alice', 'static'],
    });
    expect(warnings).toEqual([]);
  });
});
