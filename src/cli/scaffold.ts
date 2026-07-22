import fs from 'node:fs';
import path from 'node:path';
import * as jsyaml from 'js-yaml';
import { validateRequestId } from '../core/security.js';
import { loadYamlFile } from '../core/loader.js';

export interface CollectionCreateResult {
  name: string;
  targetDir: string;
  collectionFile: string;
  envFile: string;
}

export function collectionCreate(name: string, outputDir?: string): CollectionCreateResult {
  if (!name || typeof name !== 'string' || name.trim() === '') {
    throw new Error('Collection name cannot be empty');
  }

  const cleanName = name.trim();
  const targetDir = outputDir ? path.resolve(outputDir) : path.resolve(process.cwd(), cleanName);

  const envsDir = path.join(targetDir, 'environments');
  const requestsDir = path.join(targetDir, 'requests');
  const schemasDir = path.join(targetDir, 'schemas');

  fs.mkdirSync(envsDir, { recursive: true });
  fs.mkdirSync(requestsDir, { recursive: true });
  fs.mkdirSync(schemasDir, { recursive: true });

  const collectionFile = path.join(targetDir, 'collection.yml');
  const collectionContent = jsyaml.dump({
    name: cleanName,
    default_environment: 'development',
  });
  fs.writeFileSync(collectionFile, collectionContent, 'utf8');

  const envFile = path.join(envsDir, 'development.yml');
  const envContent = jsyaml.dump({
    base_url: 'http://localhost:3000',
  });
  fs.writeFileSync(envFile, envContent, 'utf8');

  return {
    name: cleanName,
    targetDir,
    collectionFile,
    envFile,
  };
}

export interface RequestCreateResult {
  requestId: string;
  filePath: string;
  method: string;
  url: string;
}

export function requestCreate(
  id: string,
  url: string,
  method: string = 'GET',
  baseDir: string = process.cwd()
): RequestCreateResult {
  const validation = validateRequestId(id);
  if (!validation.valid || !validation.relativePath) {
    throw new Error(`Invalid request ID "${id}": ${validation.error}`);
  }

  if (!url || typeof url !== 'string' || url.trim() === '') {
    throw new Error('Request URL cannot be empty');
  }

  const cleanMethod = method.trim().toUpperCase();
  const filePath = path.join(baseDir, 'requests', `${validation.relativePath}.yml`);

  fs.mkdirSync(path.dirname(filePath), { recursive: true });

  const requestContent = jsyaml.dump({
    method: cleanMethod,
    url: url.trim(),
    headers: {
      Accept: 'application/json',
    },
    auth: {
      type: 'none',
    },
    body: null,
  });

  fs.writeFileSync(filePath, requestContent, 'utf8');

  return {
    requestId: validation.relativePath,
    filePath,
    method: cleanMethod,
    url: url.trim(),
  };
}

export interface EnvironmentSetResult {
  envName: string;
  filePath: string;
  key: string;
  value: string;
}

export function environmentSet(
  key: string,
  value: string,
  envName: string,
  baseDir: string = process.cwd()
): EnvironmentSetResult {
  if (!key || typeof key !== 'string' || key.trim() === '') {
    throw new Error('Environment variable key cannot be empty');
  }
  if (!envName || typeof envName !== 'string' || envName.trim() === '') {
    throw new Error('Environment name must be specified (--env)');
  }

  const cleanKey = key.trim();
  const cleanEnvName = envName.trim().replace(/\.ya?ml$/i, '');
  const envsDir = path.join(baseDir, 'environments');
  const filePath = path.join(envsDir, `${cleanEnvName}.yml`);

  fs.mkdirSync(envsDir, { recursive: true });

  let envObj: Record<string, any> = {};
  if (fs.existsSync(filePath)) {
    try {
      envObj = loadYamlFile<Record<string, any>>(filePath);
    } catch {
      envObj = {};
    }
  }

  envObj[cleanKey] = value;
  const envContent = jsyaml.dump(envObj);
  fs.writeFileSync(filePath, envContent, 'utf8');

  return {
    envName: cleanEnvName,
    filePath,
    key: cleanKey,
    value,
  };
}
