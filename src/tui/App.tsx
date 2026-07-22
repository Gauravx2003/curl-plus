import React, { useState, useEffect, useCallback } from "react";
import { Box, Text, useInput, useApp } from "ink";
import fs from "node:fs";
import path from "node:path";
import { RequestList } from "./components/RequestList.js";
import { RequestDetail } from "./components/RequestDetail.js";
import { ResponseView } from "./components/ResponseView.js";
import { RequestEditModal } from "./components/RequestEditModal.js";
import { HistoryView } from "./components/HistoryView.js";
import {
  loadRequest,
  loadEnvironment,
  loadYamlFile,
  saveRequest,
  listEnvironments,
} from "../core/loader.js";
import { executeRequest } from "../core/executor.js";
import type {
  RequestDefinition,
  EnvironmentDefinition,
  EngineResult,
} from "../core/types.js";
import { substituteVariables } from "../core/substitute.js";

export interface AppProps {
  collectionDir?: string;
  initialEnv?: string;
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
      const requestId = relPath.replace(/\\/g, "/").replace(/\.ya?ml$/i, "");
      results.push(requestId);
    }
  }

  return results;
}

export const App: React.FC<AppProps> = ({
  collectionDir = process.cwd(),
  initialEnv,
}) => {
  const { exit } = useApp();
  const baseDir = path.resolve(collectionDir);
  const requestsDir = path.join(baseDir, "requests");

  const [requestIds, setRequestIds] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [collectionName, setCollectionName] = useState<string>("Collection");
  const [activeEnvName, setActiveEnvName] = useState<string>("default");
  const [availableEnvs, setAvailableEnvs] = useState<string[]>([]);
  const [selectedReqDef, setSelectedReqDef] =
    useState<RequestDefinition | null>(null);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<EngineResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [activeEnvDef, setActiveEnvDef] = useState<EnvironmentDefinition>({});
  const [isViewingHistory, setIsViewingHistory] = useState<boolean>(false);

  // Load collection metadata, discover requests, and discover environments
  useEffect(() => {
    let envName = initialEnv;
    const collectionFile = path.join(baseDir, "collection.yml");
    if (fs.existsSync(collectionFile)) {
      try {
        const cData = loadYamlFile<{
          name?: string;
          default_environment?: string;
        }>(collectionFile);
        if (cData.name) {
          setCollectionName(cData.name);
        }
        if (!envName && cData.default_environment) {
          envName = cData.default_environment;
        }
      } catch {
        // Ignore
      }
    }

    const discoveredEnvs = listEnvironments(baseDir);
    if (discoveredEnvs.length > 0) {
      setAvailableEnvs(discoveredEnvs);
      if (!envName || !discoveredEnvs.includes(envName)) {
        envName = discoveredEnvs[0];
      }
    } else {
      setAvailableEnvs([envName || "default"]);
    }

    if (envName) {
      setActiveEnvName(envName);
    }

    const ids = findRequestFiles(requestsDir, requestsDir);
    ids.sort();
    setRequestIds(ids);
    setSelectedIndex(0);
  }, [baseDir, initialEnv, requestsDir]);

  // Load definition when selected request changes
  useEffect(() => {
    if (requestIds.length > 0 && selectedIndex < requestIds.length) {
      const targetId = requestIds[selectedIndex];
      if (targetId) {
        try {
          const { request, filePath } = loadRequest(baseDir, targetId);
          setSelectedReqDef(request);
          setSelectedFilePath(filePath);
        } catch {
          setSelectedReqDef(null);
          setSelectedFilePath(null);
        }
      }
    } else {
      setSelectedReqDef(null);
      setSelectedFilePath(null);
    }
  }, [baseDir, requestIds, selectedIndex]);

  // Load environment definition when active environment changes
  useEffect(() => {
    if (activeEnvName) {
      try {
        const env = loadEnvironment(baseDir, activeEnvName);
        setActiveEnvDef(env);
      } catch {
        setActiveEnvDef({});
      }
    } else {
      setActiveEnvDef({});
    }
  }, [baseDir, activeEnvName]);

  const sendRequest = useCallback(async () => {
    if (!selectedReqDef || isLoading) {
      return;
    }

    setIsLoading(true);
    setLastResult(null);

    try {
      const targetId = requestIds[selectedIndex];
      const res = await executeRequest(selectedReqDef, activeEnvDef, {
        baseDir,
        requestFilePath: selectedFilePath || undefined,
        requestId: targetId || undefined,
      });
      setLastResult(res);
    } catch (err: any) {
      setLastResult({
        success: false,
        type: "transport_error",
        error: err?.message || String(err),
        warnings: [],
      });
    } finally {
      setIsLoading(false);
    }
  }, [activeEnvDef, baseDir, isLoading, selectedFilePath, selectedReqDef]);

  useInput((input, key) => {
    if (isEditing || isViewingHistory) {
      return;
    }

    if (input === "q" || (key.ctrl && input === "c")) {
      exit();
      return;
    }

    if (input === "e" && selectedReqDef) {
      setIsEditing(true);
      return;
    }

    if (input === "h") {
      setIsViewingHistory((prev) => !prev);
      return;
    }

    if (key.tab && availableEnvs.length > 0) {
      const curIdx = availableEnvs.indexOf(activeEnvName);
      const nextIdx = curIdx >= 0 ? (curIdx + 1) % availableEnvs.length : 0;
      const nextEnv = availableEnvs[nextIdx];
      if (nextEnv) {
        setActiveEnvName(nextEnv);
      }
      return;
    }

    if (
      input === "j" ||
      (key.downArrow && !key.shift && !key.ctrl && !key.meta && !key.pageDown)
    ) {
      setSelectedIndex((prev) =>
        Math.min(prev + 1, Math.max(0, requestIds.length - 1)),
      );
      setLastResult(null);
    } else if (
      input === "k" ||
      (key.upArrow && !key.shift && !key.ctrl && !key.meta && !key.pageUp)
    ) {
      setSelectedIndex((prev) => Math.max(0, prev - 1));
      setLastResult(null);
    } else if (key.return) {
      sendRequest();
    }
  });

  const selectedId = requestIds[selectedIndex] || null;
  const displayReqDef = selectedReqDef
    ? substituteVariables(selectedReqDef, activeEnvDef).value
    : null;

  const methodColor =
    displayReqDef?.method === "GET"
      ? "green"
      : displayReqDef?.method === "POST"
        ? "yellow"
        : displayReqDef?.method === "DELETE"
          ? "red"
          : "magenta";

  return (
    <Box flexDirection="column" padding={1} width="100%">
      {/* Header */}
      <Box
        borderStyle="round"
        borderColor="green"
        paddingX={1}
        justifyContent="space-between"
      >
        <Text bold color="green">
          Curl+ TUI | Collection: {collectionName}
        </Text>
        <Text bold color="yellow">
          Env: [{activeEnvName}]
        </Text>
      </Box>

      {/* Postman-like Body */}
      <Box flexDirection="row" marginTop={1} height={22} width="100%">
        {/* Left Sidebar */}
        <Box width="25%">
          <RequestList requestIds={requestIds} selectedIndex={selectedIndex} />
        </Box>

        {/* Right Section */}
        <Box flexDirection="column" width="75%">
          {/* URL Bar */}
          <Box
            borderStyle="single"
            borderColor="blue"
            paddingX={1}
            marginBottom={0}
            flexDirection="row"
          >
            {displayReqDef ? (
              <Box>
                <Text bold color={methodColor}>
                  [{displayReqDef.method}]
                </Text>
                <Text> </Text>
                <Text bold>{displayReqDef.url}</Text>
              </Box>
            ) : (
              <Text dimColor>Select a request to view URL</Text>
            )}
          </Box>

          {/* Request / Response Details */}
          <Box flexDirection="row" flexGrow={1}>
            <Box width="50%">
              {isEditing && selectedReqDef ? (
                <RequestEditModal
                  request={selectedReqDef}
                  onSave={(updated) => {
                    if (selectedId) {
                      try {
                        saveRequest(baseDir, selectedId, updated);
                        setSelectedReqDef(updated);
                      } catch {
                        // Ignore
                      }
                    }
                    setIsEditing(false);
                  }}
                  onCancel={() => setIsEditing(false)}
                />
              ) : (
                <RequestDetail requestId={selectedId} request={displayReqDef} />
              )}
            </Box>
            <Box width="50%">
              {isViewingHistory ? (
                <HistoryView
                  baseDir={baseDir}
                  requestId={selectedId}
                  onClose={() => setIsViewingHistory(false)}
                />
              ) : (
                <ResponseView result={lastResult} isLoading={isLoading} />
              )}
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Footer */}
      <Box marginTop={1} borderStyle="single" borderColor="gray" paddingX={1}>
        <Text dimColor>
          Controls:{" "}
          <Text bold color="cyan">
            j/k
          </Text>{" "}
          Navigate |{" "}
          <Text bold color="magenta">
            Tab
          </Text>{" "}
          Cycle Env |{" "}
          <Text bold color="yellow">
            e
          </Text>{" "}
          Edit |{" "}
          <Text bold color="cyan">
            h
          </Text>{" "}
          History |{" "}
          <Text bold color="green">
            Enter
          </Text>{" "}
          Send Request |{" "}
          <Text bold color="red">
            q
          </Text>{" "}
          Quit
        </Text>
      </Box>
    </Box>
  );
};
