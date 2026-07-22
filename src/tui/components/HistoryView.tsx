import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import { getHistoryForRequest } from "../../core/history.js";
import type { HistoryRecord, EngineResult } from "../../core/types.js";
import { ResponseView } from "./ResponseView.js";

export interface HistoryViewProps {
  baseDir: string;
  requestId: string | null;
  onClose: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  baseDir,
  requestId,
  onClose,
}) => {
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [viewingDetail, setViewingDetail] = useState<boolean>(false);

  useEffect(() => {
    if (requestId) {
      const records = getHistoryForRequest(baseDir, requestId, 20);
      setHistoryRecords(records);
      setSelectedIndex(0);
    } else {
      setHistoryRecords([]);
    }
  }, [baseDir, requestId]);

  useInput((input, key) => {
    if (key.escape || input === "h") {
      if (viewingDetail) {
        setViewingDetail(false);
      } else {
        onClose();
      }
      return;
    }

    if (historyRecords.length === 0) {
      return;
    }

    if (input === "j" || key.downArrow) {
      setSelectedIndex((prev) => Math.min(prev + 1, historyRecords.length - 1));
    } else if (input === "k" || key.upArrow) {
      setSelectedIndex((prev) => Math.max(0, prev - 1));
    } else if (key.return) {
      setViewingDetail((prev) => !prev);
    }
  });

  if (!requestId) {
    return (
      <Box borderStyle="single" borderColor="gray" padding={1} width="100%" height="100%">
        <Text dimColor>No request selected for history.</Text>
      </Box>
    );
  }

  const selectedRecord = historyRecords[selectedIndex];

  if (viewingDetail && selectedRecord) {
    // Convert HistoryRecord to EngineResult shape for rendering inside ResponseView
    const engineResult: EngineResult = {
      success: selectedRecord.success,
      type: selectedRecord.success ? "success" : "transport_error",
      error: selectedRecord.error,
      response: selectedRecord.status
        ? {
            status: selectedRecord.status,
            statusText: selectedRecord.statusText || "",
            headers: selectedRecord.headers || {},
            body: selectedRecord.responseBody || "",
            durationMs: selectedRecord.durationMs || 0,
            sizeBytes: selectedRecord.sizeBytes || 0,
          }
        : undefined,
      warnings: [],
    };

    return (
      <Box flexDirection="column" width="100%" height="100%">
        <Box borderStyle="single" borderColor="magenta" paddingX={1}>
          <Text bold color="magenta">
            History Detail #{selectedRecord.id} ({selectedRecord.timestamp.slice(0, 19).replace("T", " ")})
          </Text>
        </Box>
        <ResponseView result={engineResult} isLoading={false} />
      </Box>
    );
  }

  return (
    <Box
      borderStyle="single"
      borderColor="magenta"
      flexDirection="column"
      padding={1}
      width="100%"
      height="100%"
    >
      <Box marginBottom={1}>
        <Text bold color="magenta">
          Response History: {requestId} ({historyRecords.length} records)
        </Text>
      </Box>

      {historyRecords.length === 0 ? (
        <Text dimColor>No history recorded for this request yet.</Text>
      ) : (
        <Box flexDirection="column" flexGrow={1}>
          {historyRecords.map((rec, idx) => {
            const isSelected = idx === selectedIndex;
            const timeStr = rec.timestamp.slice(11, 19);
            const dateStr = rec.timestamp.slice(0, 10);
            const statusStr = rec.status ? `${rec.status} ${rec.statusText || ""}` : "ERROR";
            const statusColor = rec.success ? (rec.status && rec.status < 400 ? "green" : "yellow") : "red";

            return (
              <Box key={rec.id} flexDirection="row">
                <Text color={isSelected ? "cyan" : "gray"} bold={isSelected}>
                  {isSelected ? "> " : "  "}
                </Text>
                <Text dimColor>[{dateStr} {timeStr}] </Text>
                <Text color={statusColor} bold>
                  {statusStr.padEnd(12)}
                </Text>
                <Text dimColor>
                  {rec.durationMs !== undefined ? `${rec.durationMs}ms` : ""}
                  {rec.sizeBytes !== undefined ? ` | ${rec.sizeBytes}B` : ""}
                </Text>
              </Box>
            );
          })}
        </Box>
      )}

      <Box marginTop={1}>
        <Text dimColor>
          Press <Text color="cyan">Enter</Text> to view response detail | <Text color="magenta">h</Text> or <Text color="magenta">Esc</Text> to close
        </Text>
      </Box>
    </Box>
  );
};
