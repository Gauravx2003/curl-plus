import fs from 'node:fs';
import path from 'node:path';
import * as jsyaml from 'js-yaml';
import { validateRequestId } from './security.js';
import type { RequestDefinition, EnvironmentDefinition } from './types.js';

export class YamlParseError extends Error {
  filePath: string;
  line?: number | undefined;
  column?: number | undefined;

  constructor(message: string, filePath: string, line?: number, column?: number) {
    super(message);
    this.name = 'YamlParseError';
    this.filePath = filePath;
    if (line !== undefined) {
      this.line = line;
    }
    if (column !== undefined) {
      this.column = column;
    }
  }
}

/**
 * Reads and parses a YAML file from disk.
 * Formats YAMLException errors into clean, line-numbered user errors.
 */
export function loadYamlFile<T>(filePath: string): T {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf8');
  try {
    const data = jsyaml.load(content);
    return (data || {}) as T;
  } catch (err: any) {
    if (err && (err instanceof jsyaml.YAMLException || err.name === 'YAMLException') && err.mark) {
      const line = err.mark.line + 1;
      const col = err.mark.column + 1;
      throw new YamlParseError(
        `Failed to parse YAML file "${filePath}" at line ${line}, column ${col}: ${err.reason || err.message}`,
        filePath,
        line,
        col
      );
    }
    if (err instanceof YamlParseError) {
      throw err;
    }
    throw new YamlParseError(
      `Failed to parse YAML file "${filePath}": ${err?.message || String(err)}`,
      filePath
    );
  }
}

/**
 * Loads a request YAML file by relative request ID.
 * Validates request ID path security before attempting disk read.
 */
export function loadRequest(baseDir: string, requestId: string): { request: RequestDefinition; filePath: string } {
  const validation = validateRequestId(requestId);
  if (!validation.valid || !validation.relativePath) {
    throw new Error(`Invalid request ID "${requestId}": ${validation.error}`);
  }

  const filePath = path.join(baseDir, 'requests', `${validation.relativePath}.yml`);
  const rawData = loadYamlFile<Partial<RequestDefinition>>(filePath);

  if (!rawData.method || typeof rawData.method !== 'string') {
    throw new Error(`Request definition in "${filePath}" is missing required "method" field.`);
  }

  if (!rawData.url || typeof rawData.url !== 'string') {
    throw new Error(`Request definition in "${filePath}" is missing required "url" field.`);
  }

  const request: RequestDefinition = {
    ...rawData,
    method: rawData.method.toUpperCase(),
    url: rawData.url,
  };

  return { request, filePath };
}

/**
 * Loads an environment YAML file from environments/ directory.
 */
export function loadEnvironment(baseDir: string, envName: string): EnvironmentDefinition {
  if (!envName || typeof envName !== 'string') {
    throw new Error('Environment name must be a non-empty string');
  }

  const cleanEnvName = envName.replace(/\.ya?ml$/i, '');
  const filePath = path.join(baseDir, 'environments', `${cleanEnvName}.yml`);
  const rawData = loadYamlFile<Record<string, any>>(filePath);
  const result: EnvironmentDefinition = {};

  for (const [key, value] of Object.entries(rawData)) {
    result[key] = String(value ?? '');
  }

  return result;
}

/**
 * Scans environments/ directory for YAML files and returns array of environment names.
 */
export function listEnvironments(baseDir: string): string[] {
  const envDir = path.join(baseDir, 'environments');
  if (!fs.existsSync(envDir)) {
    return [];
  }

  const entries = fs.readdirSync(envDir, { withFileTypes: true });
  const result: string[] = [];

  for (const entry of entries) {
    if (entry.isFile() && /\.ya?ml$/i.test(entry.name)) {
      const envName = entry.name.replace(/\.ya?ml$/i, '');
      result.push(envName);
    }
  }

  return result.sort();
}

/**
 * Serializes data into clean YAML and writes to disk.
 */
export function saveYamlFile<T>(filePath: string, data: T): void {
  const dirPath = path.dirname(filePath);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }

  const yamlStr = jsyaml.dump(data, { indent: 2, lineWidth: -1 });
  fs.writeFileSync(filePath, yamlStr, 'utf8');
}

/**
 * Saves a request definition to disk using a safe relative request ID.
 */
export function saveRequest(baseDir: string, requestId: string, request: RequestDefinition): { filePath: string } {
  const validation = validateRequestId(requestId);
  if (!validation.valid || !validation.relativePath) {
    throw new Error(`Invalid request ID "${requestId}": ${validation.error}`);
  }

  const filePath = path.join(baseDir, 'requests', `${validation.relativePath}.yml`);
  saveYamlFile(filePath, request);
  return { filePath };
}

