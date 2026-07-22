import path from 'node:path';
import fs from 'node:fs';
import Ajv from 'ajv';
import { loadYamlFile } from './loader.js';
import type { ExecutionResponse, ExpectConfig, ContractCheckResult } from './types.js';

const AjvConstructor = typeof Ajv === 'function' ? Ajv : (Ajv as any).default;
const ajv = new AjvConstructor({ allErrors: true, verbose: true });

export interface ValidateContractOptions {
  requestFilePath?: string | undefined;
  baseDir?: string | undefined;
}

/**
 * Validates an HTTP response against an `expect` contract block.
 * Supports status code match, max duration check, and JSON schema validation
 * (via inline schema objects or referenced .json/.yml schema files).
 */
export function validateContract(
  response: ExecutionResponse,
  expectConfig?: ExpectConfig | null,
  options: ValidateContractOptions = {}
): ContractCheckResult {
  const errors: string[] = [];

  if (!expectConfig || Object.keys(expectConfig).length === 0) {
    return {
      passed: true,
      errors: [],
    };
  }

  let statusMatch: { passed: boolean; expected: number; actual: number } | undefined = undefined;
  let durationMatch: { passed: boolean; maxDurationMs: number; actualDurationMs: number } | undefined = undefined;
  let schemaMatch: { passed: boolean; errors: string[] } | undefined = undefined;

  // 1. Status Code Check
  if (expectConfig.status !== undefined) {
    const passed = response.status === expectConfig.status;
    statusMatch = {
      passed,
      expected: expectConfig.status,
      actual: response.status,
    };
    if (!passed) {
      errors.push(`Expected HTTP status ${expectConfig.status}, got ${response.status}`);
    }
  }

  // 2. Max Duration Check
  if (expectConfig.max_duration_ms !== undefined) {
    const passed = response.durationMs <= expectConfig.max_duration_ms;
    durationMatch = {
      passed,
      maxDurationMs: expectConfig.max_duration_ms,
      actualDurationMs: response.durationMs,
    };
    if (!passed) {
      errors.push(
        `Expected response duration <= ${expectConfig.max_duration_ms}ms, got ${response.durationMs}ms`
      );
    }
  }

  // 3. Schema Check
  if (expectConfig.schema !== undefined && expectConfig.schema !== null) {
    const schemaErrors: string[] = [];
    let schemaObj: object | null = null;

    if (typeof expectConfig.schema === 'object') {
      schemaObj = expectConfig.schema;
    } else if (typeof expectConfig.schema === 'string') {
      const schemaPathStr = expectConfig.schema;
      let resolvedPath: string;

      if (options.requestFilePath) {
        resolvedPath = path.resolve(path.dirname(options.requestFilePath), schemaPathStr);
      } else {
        resolvedPath = path.resolve(options.baseDir || '.', schemaPathStr);
      }

      if (!fs.existsSync(resolvedPath)) {
        schemaErrors.push(`Schema file not found: "${schemaPathStr}" (resolved to: ${resolvedPath})`);
      } else {
        try {
          schemaObj = loadYamlFile<object>(resolvedPath);
        } catch (err: any) {
          schemaErrors.push(`Failed to load schema file "${schemaPathStr}": ${err?.message || String(err)}`);
        }
      }
    } else {
      schemaErrors.push('Invalid expect.schema format: must be an inline object or string file path');
    }

    if (schemaObj) {
      let targetData = response.parsedBody;
      if (targetData === undefined && response.body) {
        try {
          targetData = JSON.parse(response.body);
        } catch {
          schemaErrors.push('Response body is not valid JSON, cannot perform schema validation');
        }
      }

      if (targetData === undefined && schemaErrors.length === 0) {
        schemaErrors.push('Response body is empty, cannot perform schema validation');
      }

      if (schemaErrors.length === 0) {
        try {
          const validate = ajv.compile(schemaObj);
          const valid = validate(targetData);

          if (!valid && validate.errors) {
            for (const err of validate.errors) {
              const dataPath = err.instancePath || '/';
              const detail = err.message || 'failed schema rule';
              schemaErrors.push(`Schema error at ${dataPath}: ${detail}`);
            }
          }
        } catch (compileErr: any) {
          schemaErrors.push(`Invalid JSON Schema definition: ${compileErr?.message || String(compileErr)}`);
        }
      }
    }

    const schemaPassed = schemaErrors.length === 0;
    schemaMatch = {
      passed: schemaPassed,
      errors: schemaErrors,
    };

    if (!schemaPassed) {
      errors.push(...schemaErrors);
    }
  }

  return {
    passed: errors.length === 0,
    statusMatch,
    durationMatch,
    schemaMatch,
    errors,
  };
}
