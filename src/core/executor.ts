import type {
  RequestDefinition,
  EnvironmentDefinition,
  ExecuteRequestOptions,
  EngineResult,
  ExecutionResponse,
  ExecutionWarning,
  AuthConfig,
  BodyConfig,
  ContractCheckResult,
} from './types.js';
import { substituteVariables } from './substitute.js';
import { validateContract } from './contract.js';
import { recordHistory } from './history.js';

/**
 * Executes an HTTP request based on a RequestDefinition and Environment.
 * Distinguishes transport failures (timeouts, network errors) from valid HTTP error responses (e.g. 500 status).
 */
export async function executeRequest(
  rawRequest: RequestDefinition,
  env: EnvironmentDefinition = {},
  options: ExecuteRequestOptions = {}
): Promise<EngineResult> {
  const warnings: ExecutionWarning[] = [];

  // Step 1: Substitute variables across request
  const substitution = substituteVariables(rawRequest, env);
  const request = substitution.value;
  warnings.push(...substitution.warnings);

  // Step 2: Prepare URL and Headers
  let url = request.url;
  const headers: Record<string, string> = { ...(request.headers || {}) };

  // Helper to set header case-insensitively if not present
  const setHeaderIfMissing = (key: string, value: string) => {
    const existingKey = Object.keys(headers).find(
      (k) => k.toLowerCase() === key.toLowerCase()
    );
    if (!existingKey) {
      headers[key] = value;
    }
  };

  // Step 3: Handle Auth
  if (request.auth && request.auth.type !== 'none') {
    const auth: AuthConfig = request.auth;
    switch (auth.type) {
      case 'bearer':
        if (auth.token) {
          setHeaderIfMissing('Authorization', `Bearer ${auth.token}`);
        }
        break;
      case 'basic':
        if (auth.username !== undefined || auth.password !== undefined) {
          const creds = `${auth.username || ''}:${auth.password || ''}`;
          const encoded = Buffer.from(creds).toString('base64');
          setHeaderIfMissing('Authorization', `Basic ${encoded}`);
        }
        break;
      case 'apikey':
        if (auth.key && auth.value) {
          if (auth.in === 'query') {
            const urlObj = new URL(url);
            urlObj.searchParams.append(auth.key, auth.value);
            url = urlObj.toString();
          } else {
            setHeaderIfMissing(auth.key, auth.value);
          }
        }
        break;
    }
  }

  // Step 4: Handle Body
  let bodyPayload: string | undefined = undefined;

  if (request.body && request.body !== 'none') {
    const rawBody = request.body;

    if (typeof rawBody === 'string') {
      bodyPayload = rawBody;
    } else if (typeof rawBody === 'object') {
      const bodyConfig = rawBody as BodyConfig;
      const type = bodyConfig.type || 'json';
      const content = bodyConfig.content !== undefined ? bodyConfig.content : rawBody;

      switch (type) {
        case 'json':
          bodyPayload = typeof content === 'string' ? content : JSON.stringify(content);
          setHeaderIfMissing('Content-Type', 'application/json');
          break;
        case 'form':
          if (typeof content === 'object' && content !== null) {
            const searchParams = new URLSearchParams();
            for (const [k, v] of Object.entries(content)) {
              searchParams.append(k, String(v ?? ''));
            }
            bodyPayload = searchParams.toString();
          } else {
            bodyPayload = String(content ?? '');
          }
          setHeaderIfMissing('Content-Type', 'application/x-www-form-urlencoded');
          break;
        case 'raw':
          bodyPayload = typeof content === 'string' ? content : JSON.stringify(content);
          setHeaderIfMissing('Content-Type', 'text/plain');
          break;
        case 'none':
          bodyPayload = undefined;
          break;
      }
    }
  }

  // Step 5: Setup fetch timeout and signal
  const timeoutMs = options.timeoutMs ?? 10000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const startTime = performance.now();

  try {
    const fetchOptions: RequestInit = {
      method: request.method.toUpperCase(),
      headers,
      signal: controller.signal,
    };
    if (bodyPayload !== undefined) {
      fetchOptions.body = bodyPayload;
    }

    const response = await fetch(url, fetchOptions);
    const durationMs = Math.round(performance.now() - startTime);
    clearTimeout(timeoutId);

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    const bodyText = await response.text();
    const sizeBytes = Buffer.byteLength(bodyText, 'utf8');

    let parsedBody: any = undefined;
    const contentType = responseHeaders['content-type'] || '';
    if (contentType.includes('application/json') || bodyText.trim().startsWith('{') || bodyText.trim().startsWith('[')) {
      try {
        parsedBody = JSON.parse(bodyText);
      } catch {
        // Leave parsedBody undefined if JSON parsing fails
      }
    }

    const executionResponse: ExecutionResponse = {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
      body: bodyText,
      parsedBody,
      durationMs,
      sizeBytes,
    };

    let contractResult: ContractCheckResult | undefined = undefined;
    let isSuccess = true;

    if (rawRequest.expect) {
      contractResult = validateContract(executionResponse, rawRequest.expect, {
        requestFilePath: options.requestFilePath,
        baseDir: options.baseDir,
      });
      if (!contractResult.passed) {
        isSuccess = false;
      }
    }

    const engineResult: EngineResult = {
      success: isSuccess,
      type: 'success',
      response: executionResponse,
      contract: contractResult,
      warnings,
    };

    if (options.baseDir && options.requestId) {
      recordHistory(options.baseDir, options.requestId, engineResult);
    }

    return engineResult;
  } catch (err: any) {
    clearTimeout(timeoutId);

    let errorMessage = err?.message || String(err);
    if (err?.name === 'AbortError') {
      errorMessage = `Request timed out after ${timeoutMs}ms`;
    }

    const engineResult: EngineResult = {
      success: false,
      type: 'transport_error',
      error: errorMessage,
      warnings,
    };

    if (options.baseDir && options.requestId) {
      recordHistory(options.baseDir, options.requestId, engineResult);
    }

    return engineResult;
  }
}
