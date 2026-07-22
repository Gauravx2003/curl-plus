import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { recordHistory, getHistoryForRequest, clearHistory } from '../history.js';
import type { EngineResult } from '../types.js';

describe('SQLite Response History', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'curlplus-history-test-'));
  });

  afterEach(() => {
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('records and retrieves response history for a request', () => {
    const mockResult: EngineResult = {
      success: true,
      type: 'success',
      response: {
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'application/json' },
        body: '{"foo": "bar"}',
        durationMs: 120,
        sizeBytes: 14,
      },
      warnings: [],
    };

    const record = recordHistory(tmpDir, 'users/get-user', mockResult);
    expect(record).not.toBeNull();
    expect(record?.status).toBe(200);
    expect(record?.requestId).toBe('users/get-user');

    const history = getHistoryForRequest(tmpDir, 'users/get-user');
    expect(history.length).toBe(1);
    expect(history[0]?.status).toBe(200);
    expect(history[0]?.responseBody).toBe('{"foo": "bar"}');
    expect(history[0]?.headers).toEqual({ 'content-type': 'application/json' });
  });

  it('prunes history when maxEntries limit is exceeded', () => {
    const mockResult: EngineResult = {
      success: true,
      type: 'success',
      response: {
        status: 200,
        statusText: 'OK',
        headers: {},
        body: 'ok',
        durationMs: 50,
        sizeBytes: 2,
      },
      warnings: [],
    };

    // Record 5 entries with limit of 3
    for (let i = 1; i <= 5; i++) {
      recordHistory(tmpDir, 'users/get-user', mockResult, 3);
    }

    const history = getHistoryForRequest(tmpDir, 'users/get-user', 10);
    expect(history.length).toBe(3);
  });

  it('survives DB file deletion gracefully (no crashes)', () => {
    const mockResult: EngineResult = {
      success: true,
      type: 'success',
      response: {
        status: 200,
        statusText: 'OK',
        headers: {},
        body: 'test',
        durationMs: 30,
        sizeBytes: 4,
      },
      warnings: [],
    };

    recordHistory(tmpDir, 'test-req', mockResult);
    expect(getHistoryForRequest(tmpDir, 'test-req').length).toBe(1);

    // Delete DB file
    const dbPath = path.join(tmpDir, '.curlplus-history.db');
    if (fs.existsSync(dbPath)) {
      fs.rmSync(dbPath, { force: true });
    }

    // Should return empty history, not throw
    expect(getHistoryForRequest(tmpDir, 'test-req')).toEqual([]);

    // Recording again creates fresh DB
    recordHistory(tmpDir, 'test-req', mockResult);
    expect(getHistoryForRequest(tmpDir, 'test-req').length).toBe(1);
  });

  it('clears history correctly', () => {
    const mockResult: EngineResult = {
      success: true,
      type: 'success',
      response: {
        status: 200,
        statusText: 'OK',
        headers: {},
        body: 'ok',
        durationMs: 10,
        sizeBytes: 2,
      },
      warnings: [],
    };

    recordHistory(tmpDir, 'req1', mockResult);
    recordHistory(tmpDir, 'req2', mockResult);

    clearHistory(tmpDir, 'req1');
    expect(getHistoryForRequest(tmpDir, 'req1')).toEqual([]);
    expect(getHistoryForRequest(tmpDir, 'req2').length).toBe(1);

    clearHistory(tmpDir);
    expect(getHistoryForRequest(tmpDir, 'req2')).toEqual([]);
  });
});
