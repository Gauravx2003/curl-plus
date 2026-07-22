import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import type { RequestDefinition } from "../../core/types.js";

export interface RequestDetailProps {
  requestId: string | null;
  request: RequestDefinition | null;
}

export const RequestDetail: React.FC<RequestDetailProps> = ({
  requestId,
  request,
}) => {
  const [scrollOffset, setScrollOffset] = useState(0);

  useEffect(() => {
    setScrollOffset(0);
  }, [request]);

  useInput((input, key) => {
    if (key.shift && key.upArrow) {
      setScrollOffset((p) => Math.max(0, p - 1));
    } else if (key.shift && key.downArrow) {
      setScrollOffset((p) => p + 1);
    }
  });

  if (!requestId || !request) {
    return (
      <Box
        flexDirection="column"
        borderStyle="single"
        borderColor="blue"
        paddingX={1}
        width="100%"
        height="100%"
      >
        <Text bold color="blue">
          REQUEST
        </Text>
        <Box marginTop={1}>
          <Text dimColor>Select a request from the list</Text>
        </Box>
      </Box>
    );
  }

  let bodyStr = "";
  if (request.body && request.body !== "none") {
    bodyStr =
      typeof request.body === "string"
        ? request.body
        : JSON.stringify(request.body, null, 2);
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
      borderColor="blue"
      paddingX={1}
      width="100%"
      height="100%"
    >
      <Box justifyContent="space-between">
        <Text bold color="blue">
          REQUEST
        </Text>
        {canScrollBody && (
          <Text dimColor>
            (Scroll: {scrollOffset + 1}-{Math.min(scrollOffset + visibleLines, bodyLines.length)} of {bodyLines.length})
          </Text>
        )}
      </Box>

      <Box marginTop={1} flexDirection="column">
        {request.headers && Object.keys(request.headers).length > 0 && (
          <Box flexDirection="column" marginTop={1}>
            <Text underline bold>
              Headers:
            </Text>
            {Object.entries(request.headers).map(([k, v]) => (
              <Text key={k} dimColor>
                {k}: {v}
              </Text>
            ))}
          </Box>
        )}

        {request.auth && request.auth.type !== "none" && (
          <Box flexDirection="column" marginTop={1}>
            <Text underline bold>
              Auth:
            </Text>
            <Text dimColor>Type: {request.auth.type}</Text>
            {request.auth.token && (
              <Text dimColor>Token: {request.auth.token}</Text>
            )}
          </Box>
        )}

        {bodyStr && (
          <Box flexDirection="column" marginTop={1}>
            <Text underline bold>
              Body:
            </Text>
            <Text dimColor wrap="hard">
              {renderedBody}
            </Text>
            {canScrollBody && (
              <Text dimColor>
                Use <Text bold color="cyan">Shift+Up/Down</Text> to scroll request body
              </Text>
            )}
          </Box>
        )}

        {request.expect && (
          <Box flexDirection="column" marginTop={1}>
            <Text underline bold color="yellow">
              Expect Contract:
            </Text>
            {request.expect.status !== undefined && (
              <Text dimColor>Status: {request.expect.status}</Text>
            )}
            {request.expect.max_duration_ms !== undefined && (
              <Text dimColor>
                Max Duration: {request.expect.max_duration_ms}ms
              </Text>
            )}
            {request.expect.schema !== undefined && (
              <Text dimColor>Schema: Defined</Text>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
};
