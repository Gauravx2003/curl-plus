import Database from 'better-sqlite3';
import path from 'node:path';
import type { EngineResult, HistoryRecord } from './types.js';

const DB_FILENAME = '.curlplus-history.db';
const MAX_BODY_LENGTH = 50000;

/**
 * Gets or creates the SQLite database connection for the collection directory.
 */
export function getHistoryDb(baseDir: string): Database.Database {
  const dbPath = path.join(baseDir, DB_FILENAME);
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS response_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      status INTEGER,
      status_text TEXT,
      duration_ms INTEGER,
      size_bytes INTEGER,
      response_body TEXT,
      headers TEXT,
      success INTEGER NOT NULL,
      error TEXT,
      contract_passed INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_req_time ON response_history(request_id, id DESC);
  `);

  return db;
}

/**
 * Records a request execution result into SQLite history, capping maximum records per request ID.
 */
export function recordHistory(
  baseDir: string,
  requestId: string,
  result: EngineResult,
  maxEntriesPerRequest: number = 50
): HistoryRecord | null {
  try {
    const db = getHistoryDb(baseDir);
    const timestamp = new Date().toISOString();

    let responseBody = result.response?.body;
    if (responseBody && responseBody.length > MAX_BODY_LENGTH) {
      responseBody = responseBody.slice(0, MAX_BODY_LENGTH) + '\n...[truncated]';
    }

    const headersStr = result.response?.headers
      ? JSON.stringify(result.response.headers)
      : null;

    const contractPassed =
      result.contract !== undefined ? (result.contract.passed ? 1 : 0) : null;

    const stmt = db.prepare(`
      INSERT INTO response_history (
        request_id, timestamp, status, status_text, duration_ms, size_bytes,
        response_body, headers, success, error, contract_passed
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const info = stmt.run(
      requestId,
      timestamp,
      result.response?.status ?? null,
      result.response?.statusText ?? null,
      result.response?.durationMs ?? null,
      result.response?.sizeBytes ?? null,
      responseBody ?? null,
      headersStr,
      result.success ? 1 : 0,
      result.error ?? null,
      contractPassed
    );

    // Prune entries exceeding maxEntriesPerRequest
    const pruneStmt = db.prepare(`
      DELETE FROM response_history
      WHERE request_id = ?
      AND id NOT IN (
        SELECT id FROM response_history
        WHERE request_id = ?
        ORDER BY id DESC
        LIMIT ?
      )
    `);
    pruneStmt.run(requestId, requestId, maxEntriesPerRequest);

    db.close();

    return {
      id: Number(info.lastInsertRowid),
      requestId,
      timestamp,
      status: result.response?.status,
      statusText: result.response?.statusText,
      durationMs: result.response?.durationMs,
      sizeBytes: result.response?.sizeBytes,
      responseBody: responseBody,
      headers: result.response?.headers,
      success: result.success,
      error: result.error,
      contractPassed: result.contract !== undefined ? result.contract.passed : undefined,
    };
  } catch {
    // History recording is non-critical — do not throw if SQLite fails
    return null;
  }
}

/**
 * Retrieves past execution history records for a given request ID.
 */
export function getHistoryForRequest(
  baseDir: string,
  requestId: string,
  limit: number = 20
): HistoryRecord[] {
  try {
    const db = getHistoryDb(baseDir);
    const stmt = db.prepare(`
      SELECT * FROM response_history
      WHERE request_id = ?
      ORDER BY id DESC
      LIMIT ?
    `);

    const rows = stmt.all(requestId, limit) as any[];
    db.close();

    return rows.map((row) => ({
      id: row.id,
      requestId: row.request_id,
      timestamp: row.timestamp,
      status: row.status ?? undefined,
      statusText: row.status_text ?? undefined,
      durationMs: row.duration_ms ?? undefined,
      sizeBytes: row.size_bytes ?? undefined,
      responseBody: row.response_body ?? undefined,
      headers: row.headers ? JSON.parse(row.headers) : undefined,
      success: Boolean(row.success),
      error: row.error ?? undefined,
      contractPassed:
        row.contract_passed !== null && row.contract_passed !== undefined
          ? Boolean(row.contract_passed)
          : undefined,
    }));
  } catch {
    return [];
  }
}

/**
 * Clears history records for a request or for the entire collection.
 */
export function clearHistory(baseDir: string, requestId?: string): void {
  try {
    const db = getHistoryDb(baseDir);
    if (requestId) {
      db.prepare('DELETE FROM response_history WHERE request_id = ?').run(requestId);
    } else {
      db.prepare('DELETE FROM response_history').run();
    }
    db.close();
  } catch {
    // Ignore errors
  }
}
