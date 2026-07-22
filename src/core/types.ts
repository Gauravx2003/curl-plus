export type AuthType = 'none' | 'bearer' | 'basic' | 'apikey';

export interface AuthConfig {
  type: AuthType;
  token?: string;
  username?: string;
  password?: string;
  key?: string;
  value?: string;
  in?: 'header' | 'query';
}

export type BodyType = 'json' | 'form' | 'raw' | 'none';

export interface BodyConfig {
  type?: BodyType;
  content?: any;
}

export interface ExpectConfig {
  status?: number;
  schema?: string | object;
  max_duration_ms?: number;
}

export interface RequestDefinition {
  method: string;
  url: string;
  headers?: Record<string, string>;
  auth?: AuthConfig;
  body?: BodyConfig | Record<string, any> | string | null;
  expect?: ExpectConfig;
}

export type EnvironmentDefinition = Record<string, string>;

export interface ExecutionWarning {
  type: 'missing_variable' | 'general';
  message: string;
  variableName?: string;
}

export interface ExecutionResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
  parsedBody?: any;
  durationMs: number;
  sizeBytes: number;
}

export interface ContractCheckResult {
  passed: boolean;
  statusMatch?: { passed: boolean; expected: number; actual: number } | undefined;
  durationMatch?: { passed: boolean; maxDurationMs: number; actualDurationMs: number } | undefined;
  schemaMatch?: { passed: boolean; errors: string[] } | undefined;
  errors: string[];
}

export type EngineResultType = 'success' | 'transport_error';

export interface EngineResult {
  success: boolean;
  type: EngineResultType;
  response?: ExecutionResponse | undefined;
  contract?: ContractCheckResult | undefined;
  error?: string | undefined;
  warnings: ExecutionWarning[];
}

export interface ExecuteRequestOptions {
  environment?: EnvironmentDefinition | undefined;
  timeoutMs?: number | undefined;
  baseDir?: string | undefined;
  requestFilePath?: string | undefined;
  requestId?: string | undefined;
}

export interface HistoryRecord {
  id: number;
  requestId: string;
  timestamp: string;
  status?: number | undefined;
  statusText?: string | undefined;
  durationMs?: number | undefined;
  sizeBytes?: number | undefined;
  responseBody?: string | undefined;
  headers?: Record<string, string> | undefined;
  success: boolean;
  error?: string | undefined;
  contractPassed?: boolean | undefined;
}

export interface PathValidationResult {
  valid: boolean;
  relativePath?: string;
  error?: string;
}
