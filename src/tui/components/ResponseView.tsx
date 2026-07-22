import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import Spinner from "ink-spinner";
import type { EngineResult } from "../../core/types.js";

export interface ResponseViewProps {
  result: EngineResult | null;
  isLoading: boolean;
}

export const ResponseView: React.FC<ResponseViewProps> = ({
  result,
  isLoading,
}) => {
  const [scrollOffset, setScrollOffset] = useState(0);

  useEffect(() => {
    setScrollOffset(0);
  }, [result]);

  useInput((input, key) => {
    if (key.pageUp || (key.ctrl && key.upArrow)) {
      setScrollOffset((p) => Math.max(0, p - 3));
    } else if (key.pageDown || (key.ctrl && key.downArrow)) {
      setScrollOffset((p) => p + 3);
    }
  });

  if (isLoading) {
    return (
      <Box
        flexDirection="column"
        borderStyle="single"
        borderColor="magenta"
        paddingX={1}
        width="100%"
        height="100%"
      >
        <Text bold color="magenta">
          RESPONSE
        </Text>
        <Box marginTop={1}>
          <Text color="yellow">
            <Spinner type="dots" /> Sending request...
          </Text>
        </Box>
      </Box>
    );
  }

  if (!result) {
    return (
      <Box
        flexDirection="column"
        borderStyle="single"
        borderColor="magenta"
        paddingX={1}
        width="100%"
        height="100%"
      >
        <Text bold color="magenta">
          RESPONSE
        </Text>
        <Box marginTop={1}>
          <Text dimColor>Press [Enter] to send the selected request</Text>
        </Box>
      </Box>
    );
  }

  if (result.type === "transport_error") {
    return (
      <Box
        flexDirection="column"
        borderStyle="single"
        borderColor="red"
        paddingX={1}
        width="100%"
        height="100%"
      >
        <Text bold color="red">
          TRANSPORT ERROR
        </Text>
        <Box marginTop={1} flexDirection="column">
          <Text color="red" bold>
            Failed to send request:
          </Text>
          <Text color="red">{result.error}</Text>
        </Box>
      </Box>
    );
  }

  const resp = result.response;
  const statusColor =
    resp && resp.status >= 200 && resp.status < 300
      ? "green"
      : resp && resp.status >= 300 && resp.status < 400
        ? "yellow"
        : "red";

  let bodyStr = "";
  if (resp) {
    bodyStr = resp.parsedBody
      ? JSON.stringify(resp.parsedBody, null, 2)
      : resp.body;
  }

  const bodyLines = bodyStr ? bodyStr.split("\n") : [];
  const visibleLines = 8;
  const renderedBody = bodyLines
    .slice(scrollOffset, scrollOffset + visibleLines)
    .join("\n");
  const canScrollBody = bodyLines.length > visibleLines;

  return (
    <Box
      flexDirection="column"
      borderStyle="single"
      borderColor="magenta"
      paddingX={1}
      width="100%"
      height="100%"
    >
      <Box justifyContent="space-between">
        <Text bold color="magenta">
          RESPONSE
        </Text>
        {canScrollBody && (
          <Text dimColor>
            (Scroll: {scrollOffset + 1}-{Math.min(scrollOffset + visibleLines, bodyLines.length)} of {bodyLines.length})
          </Text>
        )}
      </Box>

      {resp && (
        <Box marginTop={1} flexDirection="column">
          <Box>
            <Text bold color={statusColor}>
              Status: {resp.status} {resp.statusText}
            </Text>
            <Text> </Text>
            <Text dimColor>
              ({resp.durationMs}ms, {resp.sizeBytes}B)
            </Text>
          </Box>

          {result.contract && (
            <Box marginTop={1} flexDirection="column">
              <Text bold color={result.contract.passed ? "green" : "red"}>
                Contract Check: {result.contract.passed ? "PASSED" : "FAILED"}
              </Text>
              {result.contract.errors.map((err, idx) => (
                <Text key={idx} color="red">
                  - {err}
                </Text>
              ))}
            </Box>
          )}

          {result.warnings.length > 0 && (
            <Box marginTop={1} flexDirection="column">
              <Text bold color="yellow">
                Warnings:
              </Text>
              {result.warnings.map((w, idx) => (
                <Text key={idx} color="yellow">
                  ! {w.message}
                </Text>
              ))}
            </Box>
          )}

          <Box marginTop={1} flexDirection="column">
            <Text underline bold>
              Body:
            </Text>
            <Text dimColor wrap="hard">
              {renderedBody}
            </Text>
            {canScrollBody && (
              <Text dimColor>
                Use <Text bold color="cyan">PageUp/Down</Text> or <Text bold color="cyan">Ctrl+Up/Down</Text> to scroll
              </Text>
            )}
          </Box>
        </Box>
      )}
    </Box>
  );
};
