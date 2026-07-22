import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadYamlFile, loadRequest, loadEnvironment, saveYamlFile, saveRequest, listEnvironments, YamlParseError } from '../loader.js';

describe('loader module', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'curlplus-loader-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('loads valid YAML files', () => {
    const filePath = path.join(tmpDir, 'test.yml');
    fs.writeFileSync(filePath, 'foo: bar\nnum: 42\n');

    const data = loadYamlFile<{ foo: string; num: number }>(filePath);
    expect(data.foo).toBe('bar');
    expect(data.num).toBe(42);
  });

  it('formats YAMLException with line and column numbers on syntax error', () => {
    const filePath = path.join(tmpDir, 'invalid.yml');
    fs.writeFileSync(filePath, 'foo: bar\n  invalid_indent: : : bad\n');

    expect(() => loadYamlFile(filePath)).toThrowError(YamlParseError);
    try {
      loadYamlFile(filePath);
    } catch (err: any) {
      expect(err).toBeInstanceOf(YamlParseError);
      expect(err.filePath).toBe(filePath);
      expect(err.line).toBe(2);
      expect(err.message).toContain('line 2');
    }
  });

  it('loads request files correctly', () => {
    const requestsDir = path.join(tmpDir, 'requests', 'users');
    fs.mkdirSync(requestsDir, { recursive: true });

    const reqPath = path.join(requestsDir, 'get-user.yml');
    fs.writeFileSync(
      reqPath,
      'method: get\nurl: http://api.example.com/users/1\nheaders:\n  Accept: application/json\n'
    );

    const { request, filePath } = loadRequest(tmpDir, 'users/get-user');
    expect(filePath).toBe(reqPath);
    expect(request.method).toBe('GET');
    expect(request.url).toBe('http://api.example.com/users/1');
    expect(request.headers).toEqual({ Accept: 'application/json' });
  });

  it('saves and re-loads request definitions correctly', () => {
    const originalReq = {
      method: 'POST',
      url: 'http://api.example.com/users',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name":"Alice"}',
    };

    const { filePath } = saveRequest(tmpDir, 'users/create-user', originalReq);
    expect(fs.existsSync(filePath)).toBe(true);

    const { request } = loadRequest(tmpDir, 'users/create-user');
    expect(request).toEqual(originalReq);
  });

  it('rejects invalid request IDs during request loading and saving', () => {
    expect(() => loadRequest(tmpDir, 'users/get-user.yml')).toThrowError('must not contain .yml or .yaml extension');
    expect(() => loadRequest(tmpDir, '../secret')).toThrowError('invalid path traversal segment');
    expect(() => saveRequest(tmpDir, '../secret', { method: 'GET', url: 'http://foo' })).toThrowError('invalid path traversal segment');
  });

  it('loads environment files correctly', () => {
    const envDir = path.join(tmpDir, 'environments');
    fs.mkdirSync(envDir, { recursive: true });

    const envPath = path.join(envDir, 'development.yml');
    fs.writeFileSync(envPath, 'base_url: http://localhost:3000\nauth_token: dev123\nport: 8080\n');

    const env = loadEnvironment(tmpDir, 'development');
    expect(env).toEqual({
      base_url: 'http://localhost:3000',
      auth_token: 'dev123',
      port: '8080',
    });
  });

  it('lists available environments from environments directory', () => {
    expect(listEnvironments(tmpDir)).toEqual([]);

    const envDir = path.join(tmpDir, 'environments');
    fs.mkdirSync(envDir, { recursive: true });

    fs.writeFileSync(path.join(envDir, 'staging.yml'), 'base_url: http://staging.com\n');
    fs.writeFileSync(path.join(envDir, 'development.yml'), 'base_url: http://dev.com\n');
    fs.writeFileSync(path.join(envDir, 'readme.txt'), 'not an env file');

    expect(listEnvironments(tmpDir)).toEqual(['development', 'staging']);
  });
});
