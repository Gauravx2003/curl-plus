import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import { executeRequest } from '../executor.js';
import type { RequestDefinition } from '../types.js';

describe('executeRequest integration tests with mock Express server', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use(express.text());

    app.get('/api/user', (req, res) => {
      res.status(200).json({ id: 42, name: 'Alice' });
    });

    app.post('/api/user', (req, res) => {
      res.status(201).json({
        created: true,
        data: req.body,
        contentType: req.headers['content-type'],
      });
    });

    app.post('/api/form', (req, res) => {
      res.status(200).json({
        receivedForm: req.body,
      });
    });

    app.get('/api/auth/bearer', (req, res) => {
      const auth = req.headers['authorization'];
      if (auth === 'Bearer test-token-123') {
        res.status(200).json({ authorized: true });
      } else {
        res.status(401).json({ authorized: false });
      }
    });

    app.get('/api/auth/basic', (req, res) => {
      const auth = req.headers['authorization'];
      const expected = 'Basic ' + Buffer.from('admin:secret').toString('base64');
      if (auth === expected) {
        res.status(200).json({ authorized: true });
      } else {
        res.status(401).json({ authorized: false });
      }
    });

    app.get('/api/auth/apikey', (req, res) => {
      const headerKey = req.headers['x-api-key'];
      const queryKey = req.query['api_key'];
      if (headerKey === 'key-123' || queryKey === 'key-123') {
        res.status(200).json({ authorized: true });
      } else {
        res.status(401).json({ authorized: false });
      }
    });

    app.get('/api/error-500', (req, res) => {
      res.status(500).json({ error: 'Database crash' });
    });

    app.get('/api/slow', (req, res) => {
      setTimeout(() => {
        res.status(200).send('ok');
      }, 500);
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

  it('executes simple GET request and parses response', async () => {
    const reqDef: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/user`,
    };

    const result = await executeRequest(reqDef);

    expect(result.success).toBe(true);
    expect(result.type).toBe('success');
    expect(result.response?.status).toBe(200);
    expect(result.response?.parsedBody).toEqual({ id: 42, name: 'Alice' });
    expect(result.response?.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('executes POST JSON request with body content', async () => {
    const reqDef: RequestDefinition = {
      method: 'POST',
      url: `${baseUrl}/api/user`,
      body: {
        type: 'json',
        content: { name: 'Bob', role: 'developer' },
      },
    };

    const result = await executeRequest(reqDef);

    expect(result.success).toBe(true);
    expect(result.response?.status).toBe(201);
    expect(result.response?.parsedBody).toEqual({
      created: true,
      data: { name: 'Bob', role: 'developer' },
      contentType: 'application/json',
    });
  });

  it('executes POST form request', async () => {
    const reqDef: RequestDefinition = {
      method: 'POST',
      url: `${baseUrl}/api/form`,
      body: {
        type: 'form',
        content: { field1: 'value1', field2: 'value2' },
      },
    };

    const result = await executeRequest(reqDef);

    expect(result.success).toBe(true);
    expect(result.response?.status).toBe(200);
    expect(result.response?.parsedBody).toEqual({
      receivedForm: { field1: 'value1', field2: 'value2' },
    });
  });

  it('supports Bearer authentication', async () => {
    const reqDef: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/auth/bearer`,
      auth: {
        type: 'bearer',
        token: '$auth_token',
      },
    };

    const env = { auth_token: 'test-token-123' };
    const result = await executeRequest(reqDef, env);

    expect(result.success).toBe(true);
    expect(result.response?.status).toBe(200);
    expect(result.response?.parsedBody).toEqual({ authorized: true });
  });

  it('supports Basic authentication', async () => {
    const reqDef: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/auth/basic`,
      auth: {
        type: 'basic',
        username: '$user',
        password: '$pass',
      },
    };

    const env = { user: 'admin', pass: 'secret' };
    const result = await executeRequest(reqDef, env);

    expect(result.success).toBe(true);
    expect(result.response?.status).toBe(200);
    expect(result.response?.parsedBody).toEqual({ authorized: true });
  });

  it('supports API Key header and query auth', async () => {
    const reqDefHeader: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/auth/apikey`,
      auth: {
        type: 'apikey',
        key: 'x-api-key',
        value: 'key-123',
        in: 'header',
      },
    };

    const resHeader = await executeRequest(reqDefHeader);
    expect(resHeader.response?.status).toBe(200);

    const reqDefQuery: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/auth/apikey`,
      auth: {
        type: 'apikey',
        key: 'api_key',
        value: 'key-123',
        in: 'query',
      },
    };

    const resQuery = await executeRequest(reqDefQuery);
    expect(resQuery.response?.status).toBe(200);
  });

  it('treats 500 HTTP response as a valid HTTP round-trip (not a transport error)', async () => {
    const reqDef: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/error-500`,
    };

    const result = await executeRequest(reqDef);

    expect(result.success).toBe(true);
    expect(result.type).toBe('success');
    expect(result.response?.status).toBe(500);
    expect(result.response?.parsedBody).toEqual({ error: 'Database crash' });
  });

  it('flags transport failure for unreachable server', async () => {
    const reqDef: RequestDefinition = {
      method: 'GET',
      url: 'http://127.0.0.1:59999/unreachable',
    };

    const result = await executeRequest(reqDef);

    expect(result.success).toBe(false);
    expect(result.type).toBe('transport_error');
    expect(result.error).toBeDefined();
    expect(result.response).toBeUndefined();
  });

  it('flags transport failure on request timeout', async () => {
    const reqDef: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/slow`,
    };

    const result = await executeRequest(reqDef, {}, { timeoutMs: 100 });

    expect(result.success).toBe(false);
    expect(result.type).toBe('transport_error');
    expect(result.error).toContain('timed out');
  });

  it('captures warnings when active environment has missing variables', async () => {
    const reqDef: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/user?ref=$missing_param`,
    };

    const result = await executeRequest(reqDef, {});

    expect(result.success).toBe(true);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.variableName).toBe('missing_param');
  });

  it('validates contract expect block on request execution (passing case)', async () => {
    const reqDef: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/user`,
      expect: {
        status: 200,
        max_duration_ms: 2000,
        schema: {
          type: 'object',
          required: ['id', 'name'],
          properties: {
            id: { type: 'number' },
            name: { type: 'string' },
          },
        },
      },
    };

    const result = await executeRequest(reqDef);

    expect(result.success).toBe(true);
    expect(result.contract?.passed).toBe(true);
    expect(result.contract?.statusMatch?.passed).toBe(true);
    expect(result.contract?.schemaMatch?.passed).toBe(true);
  });

  it('validates contract expect block on request execution (failing case)', async () => {
    const reqDef: RequestDefinition = {
      method: 'GET',
      url: `${baseUrl}/api/user`,
      expect: {
        status: 201, // Actual is 200
        schema: {
          type: 'object',
          required: ['missing_field'],
        },
      },
    };

    const result = await executeRequest(reqDef);

    expect(result.success).toBe(false);
    expect(result.type).toBe('success'); // HTTP round-trip succeeded
    expect(result.contract?.passed).toBe(false);
    expect(result.contract?.statusMatch?.passed).toBe(false);
    expect(result.contract?.schemaMatch?.passed).toBe(false);
    expect(result.contract?.errors).toHaveLength(2);
  });
});
