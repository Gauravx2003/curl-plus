import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import SelectInput from "ink-select-input";
import TextInput from "ink-text-input";
import type { RequestDefinition, AuthType } from "../../core/types.js";

export interface RequestEditModalProps {
  request: RequestDefinition;
  onSave: (updated: RequestDefinition) => void;
  onCancel: () => void;
}

type EditStep = "select_field" | "edit_method" | "edit_url" | "edit_headers" | "edit_body" | "edit_auth_type" | "edit_auth_value";

interface SelectItem {
  label: string;
  value: string;
}

export const RequestEditModal: React.FC<RequestEditModalProps> = ({
  request,
  onSave,
  onCancel,
}) => {
  const [step, setStep] = useState<EditStep>("select_field");
  const [currentReq, setCurrentReq] = useState<RequestDefinition>({ ...request });

  // Input states
  const [urlInput, setUrlInput] = useState<string>(request.url || "");
  const [headersInput, setHeadersInput] = useState<string>(
    request.headers ? JSON.stringify(request.headers) : "{}"
  );
  const [bodyInput, setBodyInput] = useState<string>(
    typeof request.body === "string"
      ? request.body
      : request.body
        ? JSON.stringify(request.body)
        : ""
  );
  const [authTokenInput, setAuthTokenInput] = useState<string>(
    request.auth?.token || request.auth?.username || request.auth?.value || ""
  );
  const [selectedAuthType, setSelectedAuthType] = useState<AuthType>(
    request.auth?.type || "none"
  );

  useInput((input, key) => {
    if (key.escape) {
      onCancel();
    }
  });

  const fieldOptions: SelectItem[] = [
    { label: `Method: ${currentReq.method}`, value: "method" },
    { label: `URL: ${currentReq.url}`, value: "url" },
    { label: `Headers (${currentReq.headers ? Object.keys(currentReq.headers).length : 0})`, value: "headers" },
    { label: `Body (${currentReq.body ? "set" : "empty"})`, value: "body" },
    { label: `Auth (${currentReq.auth?.type || "none"})`, value: "auth" },
  ];

  const methodOptions: SelectItem[] = [
    { label: "GET", value: "GET" },
    { label: "POST", value: "POST" },
    { label: "PUT", value: "PUT" },
    { label: "DELETE", value: "DELETE" },
    { label: "PATCH", value: "PATCH" },
  ];

  const authTypeOptions: SelectItem[] = [
    { label: "None", value: "none" },
    { label: "Bearer Token", value: "bearer" },
    { label: "Basic Auth", value: "basic" },
    { label: "API Key", value: "apikey" },
  ];

  const handleSelectField = (item: SelectItem) => {
    if (item.value === "method") setStep("edit_method");
    else if (item.value === "url") setStep("edit_url");
    else if (item.value === "headers") setStep("edit_headers");
    else if (item.value === "body") setStep("edit_body");
    else if (item.value === "auth") setStep("edit_auth_type");
  };

  const handleSelectMethod = (item: SelectItem) => {
    const updated: RequestDefinition = { ...currentReq, method: item.value };
    setCurrentReq(updated);
    onSave(updated);
  };

  const handleSaveUrl = () => {
    const updated: RequestDefinition = { ...currentReq, url: urlInput.trim() };
    setCurrentReq(updated);
    onSave(updated);
  };

  const handleSaveHeaders = () => {
    try {
      const parsed = JSON.parse(headersInput);
      const updated: RequestDefinition = { ...currentReq, headers: parsed };
      setCurrentReq(updated);
      onSave(updated);
    } catch {
      // Ignore syntax errors, keep editing
    }
  };

  const handleSaveBody = () => {
    let parsedBody: any = bodyInput;
    try {
      parsedBody = JSON.parse(bodyInput);
    } catch {
      parsedBody = bodyInput;
    }
    const updated: RequestDefinition = { ...currentReq, body: parsedBody };
    setCurrentReq(updated);
    onSave(updated);
  };

  const handleSelectAuthType = (item: SelectItem) => {
    const type = item.value as AuthType;
    setSelectedAuthType(type);
    if (type === "none") {
      const updated: RequestDefinition = { ...currentReq, auth: { type: "none" } };
      setCurrentReq(updated);
      onSave(updated);
    } else {
      setStep("edit_auth_value");
    }
  };

  const handleSaveAuthValue = () => {
    let authObj: any = { type: selectedAuthType };
    if (selectedAuthType === "bearer") {
      authObj.token = authTokenInput.trim();
    } else if (selectedAuthType === "basic") {
      authObj.username = authTokenInput.trim();
    } else if (selectedAuthType === "apikey") {
      authObj.key = "X-API-Key";
      authObj.value = authTokenInput.trim();
    }
    const updated: RequestDefinition = { ...currentReq, auth: authObj };
    setCurrentReq(updated);
    onSave(updated);
  };

  return (
    <Box
      flexDirection="column"
      borderStyle="double"
      borderColor="yellow"
      paddingX={1}
      paddingY={1}
      width="100%"
    >
      <Box justifyContent="space-between" marginBottom={1}>
        <Text bold color="yellow">
          EDIT REQUEST [Esc to cancel]
        </Text>
      </Box>

      {step === "select_field" && (
        <Box flexDirection="column">
          <Box marginBottom={1}>
            <Text dimColor>Select a field to edit:</Text>
          </Box>
          <SelectInput items={fieldOptions} onSelect={handleSelectField} />
        </Box>
      )}

      {step === "edit_method" && (
        <Box flexDirection="column">
          <Box marginBottom={1}>
            <Text dimColor>Select HTTP Method:</Text>
          </Box>
          <SelectInput items={methodOptions} onSelect={handleSelectMethod} />
        </Box>
      )}

      {step === "edit_url" && (
        <Box flexDirection="column">
          <Box marginBottom={1}>
            <Text dimColor>Edit URL (Press Enter to save):</Text>
          </Box>
          <Box borderStyle="single" borderColor="gray">
            <TextInput value={urlInput} onChange={setUrlInput} onSubmit={handleSaveUrl} />
          </Box>
        </Box>
      )}

      {step === "edit_headers" && (
        <Box flexDirection="column">
          <Box marginBottom={1}>
            <Text dimColor>Edit Headers JSON (Press Enter to save):</Text>
          </Box>
          <Box borderStyle="single" borderColor="gray">
            <TextInput value={headersInput} onChange={setHeadersInput} onSubmit={handleSaveHeaders} />
          </Box>
        </Box>
      )}

      {step === "edit_body" && (
        <Box flexDirection="column">
          <Box marginBottom={1}>
            <Text dimColor>Edit Body Payload (Press Enter to save):</Text>
          </Box>
          <Box borderStyle="single" borderColor="gray">
            <TextInput value={bodyInput} onChange={setBodyInput} onSubmit={handleSaveBody} />
          </Box>
        </Box>
      )}

      {step === "edit_auth_type" && (
        <Box flexDirection="column">
          <Box marginBottom={1}>
            <Text dimColor>Select Auth Type:</Text>
          </Box>
          <SelectInput items={authTypeOptions} onSelect={handleSelectAuthType} />
        </Box>
      )}

      {step === "edit_auth_value" && (
        <Box flexDirection="column">
          <Box marginBottom={1}>
            <Text dimColor>Enter Auth Credential / Token (Press Enter to save):</Text>
          </Box>
          <Box borderStyle="single" borderColor="gray">
            <TextInput value={authTokenInput} onChange={setAuthTokenInput} onSubmit={handleSaveAuthValue} />
          </Box>
        </Box>
      )}
    </Box>
  );
};
