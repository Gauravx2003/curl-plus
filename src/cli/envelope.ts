export interface CliEnvelope<T = any> {
  status: 'success' | 'error';
  data: T | null;
  errors: string[];
}

export function formatJsonEnvelope<T = any>(
  status: 'success' | 'error',
  data: T | null,
  errors: string[] = []
): string {
  const envelope: CliEnvelope<T> = {
    status,
    data,
    errors,
  };
  return JSON.stringify(envelope, null, 2);
}

export function emitCliOutput(
  isJson: boolean,
  status: 'success' | 'error',
  data: any,
  errors: string[] = [],
  humanMessage?: string
): void {
  if (isJson) {
    const jsonOutput = formatJsonEnvelope(status, data, errors);
    if (status === 'error') {
      console.error(jsonOutput);
    } else {
      console.log(jsonOutput);
    }
  } else {
    if (humanMessage) {
      console.log(humanMessage);
    }
    if (errors.length > 0) {
      for (const err of errors) {
        console.error(`Error: ${err}`);
      }
    }
  }
}
