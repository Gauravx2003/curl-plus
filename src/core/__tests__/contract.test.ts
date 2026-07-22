import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { validateContract } from '../contract.js';
import type { ExecutionResponse, ExpectConfig } from '../types.js';

describe('validateContract', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'curlplus-contract-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const baseResponse: ExecutionResponse = {
    status: 200,
    statusText: 'OK',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 1, name: 'Alice', age: 30 }),
    parsedBody: { id: 1, name: 'Alice', age: 30 },
    durationMs: 150,
    sizeBytes: 40,
  };

  it('returns passed=true when no expect block is present', () => {
    const result = validateContract(baseResponse, null);
    expect(result.passed).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('validates HTTP status code match and mismatch', () => {
    const passConfig: ExpectConfig = { status: 200 };
    const passResult = validateContract(baseResponse, passConfig);
    expect(passResult.passed).toBe(true);
    expect(passResult.statusMatch).toEqual({ passed: true, expected: 200, actual: 200 });

    const failConfig: ExpectConfig = { status: 201 };
    const failResult = validateContract(baseResponse, failConfig);
    expect(failResult.passed).toBe(false);
    expect(failResult.statusMatch).toEqual({ passed: false, expected: 201, actual: 200 });
    expect(failResult.errors[0]).toBe('Expected HTTP status 201, got 200');
  });

  it('validates max response duration', () => {
    const passConfig: ExpectConfig = { max_duration_ms: 200 };
    const passResult = validateContract(baseResponse, passConfig);
    expect(passResult.passed).toBe(true);
    expect(passResult.durationMatch?.passed).toBe(true);

    const failConfig: ExpectConfig = { max_duration_ms: 100 };
    const failResult = validateContract(baseResponse, failConfig);
    expect(failResult.passed).toBe(false);
    expect(failResult.durationMatch?.passed).toBe(false);
    expect(failResult.errors[0]).toBe('Expected response duration <= 100ms, got 150ms');
  });

  it('validates inline JSON Schema', () => {
    const schemaObj = {
      type: 'object',
      required: ['id', 'name', 'email'],
      properties: {
        id: { type: 'number' },
        name: { type: 'string' },
        email: { type: 'string' },
      },
    };

    const failConfig: ExpectConfig = { schema: schemaObj };
    const failResult = validateContract(baseResponse, failConfig);

    expect(failResult.passed).toBe(false);
    expect(failResult.schemaMatch?.passed).toBe(false);
    expect(failResult.errors[0]).toContain("must have required property 'email'");
  });

  it('validates schema referenced from file', () => {
    const schemasDir = path.join(tmpDir, 'schemas');
    fs.mkdirSync(schemasDir, { recursive: true });

    const schemaPath = path.join(schemasDir, 'user.json');
    fs.writeFileSync(
      schemaPath,
      JSON.stringify({
        type: 'object',
        required: ['id', 'name'],
        properties: {
          id: { type: 'number' },
          name: { type: 'string' },
        },
      })
    );

    const requestFile = path.join(tmpDir, 'requests', 'get-user.yml');

    const passConfig: ExpectConfig = { schema: '../schemas/user.json' };
    const result = validateContract(baseResponse, passConfig, { requestFilePath: requestFile });

    expect(result.passed).toBe(true);
    expect(result.schemaMatch?.passed).toBe(true);
  });

  it('handles non-JSON response body when schema is requested', () => {
    const rawResponse: ExecutionResponse = {
      ...baseResponse,
      body: '<html>Not JSON</html>',
      parsedBody: undefined,
    };

    const config: ExpectConfig = {
      schema: { type: 'object' },
    };

    const result = validateContract(rawResponse, config);

    expect(result.passed).toBe(false);
    expect(result.errors[0]).toBe('Response body is not valid JSON, cannot perform schema validation');
  });
});
