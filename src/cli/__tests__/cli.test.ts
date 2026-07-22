import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { collectionCreate, requestCreate, environmentSet } from '../scaffold.js';
import { requestRunAsync, collectionRun } from '../runner.js';
import { formatJsonEnvelope } from '../envelope.js';

describe('CLI subcommands integration tests', () => {
  let server: Server;
  let baseUrl: string;
  let tmpDir: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());

    app.get('/api/users/1', (req, res) => {
      res.status(200).json({ id: 1, name: 'Alice' });
    });

    app.get('/api/users/2', (req, res) => {
      res.status(404).json({ error: 'User not found' });
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as any;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'curlplus-cli-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('scaffolds a collection using collectionCreate', () => {
    const collectionDir = path.join(tmpDir, 'my-api');
    const result = collectionCreate('my-api', collectionDir);

    expect(result.name).toBe('my-api');
    expect(fs.existsSync(path.join(collectionDir, 'collection.yml'))).toBe(true);
    expect(fs.existsSync(path.join(collectionDir, 'environments', 'development.yml'))).toBe(true);
    expect(fs.existsSync(path.join(collectionDir, 'requests'))).toBe(true);
    expect(fs.existsSync(path.join(collectionDir, 'schemas'))).toBe(true);
  });

  it('creates request YAML files using requestCreate and validates security path rules', () => {
    const collectionDir = path.join(tmpDir, 'my-api');
    collectionCreate('my-api', collectionDir);

    const reqResult = requestCreate('users/get-user-1', `${baseUrl}/api/users/1`, 'GET', collectionDir);

    expect(reqResult.requestId).toBe('users/get-user-1');
    expect(fs.existsSync(reqResult.filePath)).toBe(true);

    // Path security rejection test
    expect(() => requestCreate('invalid.yml', 'http://foo', 'GET', collectionDir)).toThrowError(
      'must not contain .yml or .yaml extension'
    );
    expect(() => requestCreate('../traversal', 'http://foo', 'GET', collectionDir)).toThrowError(
      'invalid path traversal segment'
    );
  });

  it('sets environment variables using environmentSet', () => {
    const collectionDir = path.join(tmpDir, 'my-api');
    collectionCreate('my-api', collectionDir);

    const envResult = environmentSet('api_token', 'secret123', 'development', collectionDir);

    expect(envResult.envName).toBe('development');
    expect(envResult.key).toBe('api_token');
    expect(envResult.value).toBe('secret123');

    const envFileContent = fs.readFileSync(envResult.filePath, 'utf8');
    expect(envFileContent).toContain('api_token: secret123');
    expect(envFileContent).toContain('base_url:');
  });

  it('executes a single request using requestRunAsync and validates JSON envelope output', async () => {
    const collectionDir = path.join(tmpDir, 'my-api');
    collectionCreate('my-api', collectionDir);
    requestCreate('users/get-user', `${baseUrl}/api/users/1`, 'GET', collectionDir);

    const runRes = await requestRunAsync('users/get-user', 'development', { baseDir: collectionDir });

    expect(runRes.requestId).toBe('users/get-user');
    expect(runRes.result.success).toBe(true);
    expect(runRes.result.response?.status).toBe(200);

    const envelopeString = formatJsonEnvelope('success', runRes, []);
    const parsedEnvelope = JSON.parse(envelopeString);
    expect(parsedEnvelope.status).toBe('success');
    expect(parsedEnvelope.data.requestId).toBe('users/get-user');
    expect(parsedEnvelope.errors).toEqual([]);
  });

  it('runs a full collection headlessly using collectionRun and fails on contract failure', async () => {
    const collectionDir = path.join(tmpDir, 'my-api');
    collectionCreate('my-api', collectionDir);

    // Request 1: Passing
    requestCreate('get-user-1', `${baseUrl}/api/users/1`, 'GET', collectionDir);

    // Request 2: Contract expectation set to 200, but API returns 404
    const req2 = requestCreate('get-user-2', `${baseUrl}/api/users/2`, 'GET', collectionDir);
    fs.writeFileSync(
      req2.filePath,
      `method: GET\nurl: ${baseUrl}/api/users/2\nexpect:\n  status: 200\n`
    );

    const collectionRes = await collectionRun(collectionDir, 'development');

    expect(collectionRes.total).toBe(2);
    expect(collectionRes.passed).toBe(1);
    expect(collectionRes.failed).toBe(1);
    expect(collectionRes.results).toHaveLength(2);

    const failedReq = collectionRes.results.find((r) => r.requestId === 'get-user-2');
    expect(failedReq?.success).toBe(false);
    expect(failedReq?.result.contract?.passed).toBe(false);
  });
});
