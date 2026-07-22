#!/usr/bin/env node
import React from 'react';
import { render } from 'ink';
import { Command } from 'commander';
import { emitCliOutput } from './envelope.js';
import { collectionCreate, requestCreate, environmentSet } from './scaffold.js';
import { requestRunAsync, collectionRun } from './runner.js';
import { App } from '../tui/App.js';

const program = new Command();

program
  .name('curlplus')
  .description('Curl+ terminal-native REST client CLI & TUI')
  .version('1.0.0')
  .argument('[collectionDir]', 'Optional directory containing collection to launch TUI')
  .option('--json', 'Output results in JSON format')
  .action((collectionDir?: string) => {
    // If no subcommand matched and default action triggers, launch TUI
    render(React.createElement(App, { collectionDir: collectionDir || process.cwd() }));
  });

// 1. collection create <name> [-o <dir>]
const collectionCmd = program.command('collection').description('Collection operations');

collectionCmd
  .command('create <name>')
  .description('Scaffold a new collection')
  .option('-o, --output <dir>', 'Output directory')
  .action((name: string, options: { output?: string }) => {
    const isJson = Boolean(program.opts().json);
    try {
      const result = collectionCreate(name, options.output);
      emitCliOutput(
        isJson,
        'success',
        result,
        [],
        `Created collection "${result.name}" at ${result.targetDir}`
      );
    } catch (err: any) {
      process.exitCode = 1;
      emitCliOutput(isJson, 'error', null, [err?.message || String(err)]);
    }
  });

// 2. collection run <path> [-e <env>]
collectionCmd
  .command('run <path>')
  .description('Run all requests in a collection')
  .option('-e, --env <name>', 'Environment name to activate')
  .action(async (pathArg: string, options: { env?: string }) => {
    const isJson = Boolean(program.opts().json);
    try {
      const result = await collectionRun(pathArg, options.env);
      const errors: string[] = [];

      for (const item of result.results) {
        if (!item.success) {
          if (item.result.error) {
            errors.push(`Request ${item.requestId}: ${item.result.error}`);
          }
          if (item.result.contract?.errors) {
            for (const cErr of item.result.contract.errors) {
              errors.push(`Request ${item.requestId} contract: ${cErr}`);
            }
          }
        }
      }

      const status = result.failed === 0 ? 'success' : 'error';
      if (result.failed > 0) {
        process.exitCode = 1;
      }

      let humanMsg = `Collection run finished: ${result.passed}/${result.total} passed.`;
      if (result.failed > 0) {
        humanMsg += ` ${result.failed} failed.`;
      }

      emitCliOutput(isJson, status, result, errors, humanMsg);
    } catch (err: any) {
      process.exitCode = 1;
      emitCliOutput(isJson, 'error', null, [err?.message || String(err)]);
    }
  });

// 3. request create <id> --url <url> [--method <m>]
const requestCmd = program.command('request').description('Request operations');

requestCmd
  .command('create <id>')
  .description('Create a minimal request file')
  .requiredOption('--url <url>', 'Target URL')
  .option('-m, --method <m>', 'HTTP method', 'GET')
  .action((id: string, options: { url: string; method?: string }) => {
    const isJson = Boolean(program.opts().json);
    try {
      const result = requestCreate(id, options.url, options.method);
      emitCliOutput(
        isJson,
        'success',
        result,
        [],
        `Created request "${result.requestId}" at ${result.filePath}`
      );
    } catch (err: any) {
      process.exitCode = 1;
      emitCliOutput(isJson, 'error', null, [err?.message || String(err)]);
    }
  });

// 4. request run <id> [-e <env>]
requestCmd
  .command('run <id>')
  .description('Run a single request')
  .option('-e, --env <name>', 'Environment name')
  .action(async (id: string, options: { env?: string }) => {
    const isJson = Boolean(program.opts().json);
    try {
      const runResult = await requestRunAsync(id, options.env);
      const errors: string[] = [];

      if (runResult.result.error) {
        errors.push(runResult.result.error);
      }
      if (runResult.result.contract?.errors) {
        errors.push(...runResult.result.contract.errors);
      }

      const status = runResult.result.success ? 'success' : 'error';
      if (!runResult.result.success) {
        process.exitCode = 1;
      }

      let humanMsg = `Request ${runResult.requestId} execution ${status.toUpperCase()}`;
      if (runResult.result.response) {
        humanMsg += ` [Status: ${runResult.result.response.status}, Time: ${runResult.result.response.durationMs}ms]`;
      }

      emitCliOutput(isJson, status, runResult, errors, humanMsg);
    } catch (err: any) {
      process.exitCode = 1;
      emitCliOutput(isJson, 'error', null, [err?.message || String(err)]);
    }
  });

// 5. environment set <key> <value> --env <name>
const envCmd = program.command('environment').description('Environment operations');

envCmd
  .command('set <key> <value>')
  .description('Set a variable in an environment file')
  .requiredOption('-e, --env <name>', 'Target environment name')
  .action((key: string, value: string, options: { env: string }) => {
    const isJson = Boolean(program.opts().json);
    try {
      const result = environmentSet(key, value, options.env);
      emitCliOutput(
        isJson,
        'success',
        result,
        [],
        `Set environment variable "${result.key}=${result.value}" in ${result.envName}`
      );
    } catch (err: any) {
      process.exitCode = 1;
      emitCliOutput(isJson, 'error', null, [err?.message || String(err)]);
    }
  });

const normalizedScriptPath = process.argv[1]?.replace(/\\/g, '/') || '';
if (normalizedScriptPath.includes('dist/cli/index.js') || normalizedScriptPath.includes('src/cli/index.ts')) {
  program.parse();
}

export { program };
