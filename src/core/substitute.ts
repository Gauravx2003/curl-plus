import type { EnvironmentDefinition, ExecutionWarning } from './types.js';

export interface SubstitutionResult<T> {
  value: T;
  warnings: ExecutionWarning[];
}

/**
 * Replaces $var_name or ${var_name} placeholders using key-value pairs from an environment object.
 * If a variable is missing in the environment, a warning is recorded and the literal $var string is preserved.
 */
export function substituteVariables<T>(
  target: T,
  env: EnvironmentDefinition = {}
): SubstitutionResult<T> {
  const warnings: ExecutionWarning[] = [];
  const warningMap = new Set<string>();

  function addWarning(varName: string) {
    if (!warningMap.has(varName)) {
      warningMap.add(varName);
      warnings.push({
        type: 'missing_variable',
        message: `Variable '$${varName}' is referenced but not defined in active environment`,
        variableName: varName,
      });
    }
  }

  function replaceInString(str: string): string {
    // Matches ${var_name} or $var_name where var_name consists of word characters (alphanumeric & underscore)
    return str.replace(/\$\{([a-zA-Z0-9_]+)\}|\$([a-zA-Z0-9_]+)/g, (match, p1, p2) => {
      const varName = p1 || p2;
      if (varName && Object.prototype.hasOwnProperty.call(env, varName)) {
        return env[varName]!;
      } else if (varName) {
        addWarning(varName);
        return match;
      }
      return match;
    });
  }

  function processValue(val: any): any {
    if (typeof val === 'string') {
      return replaceInString(val);
    } else if (Array.isArray(val)) {
      return val.map((item) => processValue(item));
    } else if (val !== null && typeof val === 'object') {
      const result: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) {
        const substitutedKey = replaceInString(k);
        result[substitutedKey] = processValue(v);
      }
      return result;
    }
    return val;
  }

  const value = processValue(target);

  return { value, warnings };
}
