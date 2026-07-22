import fs from 'node:fs';
import path from 'node:path';
import { loadRequest, loadEnvironment, loadYamlFile } from '../core/loader.js';
import { executeRequest } from '../core/executor.js';
import type { EngineResult, EnvironmentDefinition } from '../core/types.js';

export interface RequestRunResult {
  requestId: string;
  filePath: string;
  environmentName?: string | undefined;
  result: EngineResult;
}

export async function requestRunAsync(
  id: string,
  envName?: string,
  options: { baseDir?: string } = {}
): Promise<RequestRunResult> {
  const baseDir = options.baseDir ? path.resolve(options.baseDir) : process.cwd();

  let activeEnvName = envName;
  if (!activeEnvName) {
    const collectionFile = path.join(baseDir, 'collection.yml');
    if (fs.existsSync(collectionFile)) {
      try {
        const collectionData = loadYamlFile<{ default_environment?: string }>(collectionFile);
        if (collectionData.default_environment) {
          activeEnvName = collectionData.default_environment;
        }
      } catch {
        // Ignore
      }
    }
  }

  let env: EnvironmentDefinition = {};
  if (activeEnvName) {
    try {
      env = loadEnvironment(baseDir, activeEnvName);
    } catch {
      env = {};
    }
  }

  const { request, filePath } = loadRequest(baseDir, id);
  const result = await executeRequest(request, env, {
    baseDir,
    requestFilePath: filePath,
    requestId: id,
  });

  return {
    requestId: id,
    filePath,
    environmentName: activeEnvName,
    result,
  };
}

export interface CollectionRunResult {
  collectionPath: string;
  environmentName?: string | undefined;
  total: number;
  passed: number;
  failed: number;
  results: Array<{
    requestId: string;
    success: boolean;
    result: EngineResult;
  }>;
}

function findRequestFiles(dir: string, baseRequestsDir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) {
    return results;
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findRequestFiles(fullPath, baseRequestsDir));
    } else if (entry.isFile() && /\.ya?ml$/i.test(entry.name)) {
      const relPath = path.relative(baseRequestsDir, fullPath);
      const requestId = relPath.replace(/\\/g, '/').replace(/\.ya?ml$/i, '');
      results.push(requestId);
    }
  }

  return results;
}

export async function collectionRun(
  collectionPath: string,
  envName?: string
): Promise<CollectionRunResult> {
  const baseDir = path.resolve(collectionPath);
  const requestsDir = path.join(baseDir, 'requests');

  if (!fs.existsSync(requestsDir)) {
    throw new Error(`Collection requests directory not found at: ${requestsDir}`);
  }

  let activeEnvName = envName;
  if (!activeEnvName) {
    const collectionFile = path.join(baseDir, 'collection.yml');
    if (fs.existsSync(collectionFile)) {
      try {
        const collectionData = loadYamlFile<{ default_environment?: string }>(collectionFile);
        if (collectionData.default_environment) {
          activeEnvName = collectionData.default_environment;
        }
      } catch {
        // Ignore
      }
    }
  }

  let env: EnvironmentDefinition = {};
  if (activeEnvName) {
    try {
      env = loadEnvironment(baseDir, activeEnvName);
    } catch {
      env = {};
    }
  }

  const requestIds = findRequestFiles(requestsDir, requestsDir);
  requestIds.sort();

  const runResults: CollectionRunResult['results'] = [];
  let passedCount = 0;
  let failedCount = 0;

  for (const requestId of requestIds) {
    try {
      const { request, filePath } = loadRequest(baseDir, requestId);
      const result = await executeRequest(request, env, {
        baseDir,
        requestFilePath: filePath,
        requestId,
      });

      if (result.success) {
        passedCount++;
      } else {
        failedCount++;
      }

      runResults.push({
        requestId,
        success: result.success,
        result,
      });
    } catch (err: any) {
      failedCount++;
      runResults.push({
        requestId,
        success: false,
        result: {
          success: false,
          type: 'transport_error',
          error: err?.message || String(err),
          warnings: [],
        },
      });
    }
  }

  return {
    collectionPath: baseDir,
    environmentName: activeEnvName,
    total: requestIds.length,
    passed: passedCount,
    failed: failedCount,
    results: runResults,
  };
}
