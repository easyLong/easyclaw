import type { ToolInputSchema, ToolSpec } from "../types.js";

export type ToolExecutionContext = {
  workspaceRoot: string;
};

export type ToolResult = {
  ok: boolean;
  output: string;
};

export interface Tool {
  spec: ToolSpec;
  execute(input: Record<string, unknown>, context: ToolExecutionContext): Promise<ToolResult>;
}

export function validateInputAgainstSchema(
  input: Record<string, unknown>,
  schema: ToolInputSchema,
): { ok: true } | { ok: false; reason: string } {
  for (const [fieldName, fieldSpec] of Object.entries(schema)) {
    const value = input[fieldName];
    if (fieldSpec.required && (value === undefined || value === null || value === "")) {
      return { ok: false, reason: `Missing required field: ${fieldName}` };
    }
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value !== fieldSpec.type) {
      return {
        ok: false,
        reason: `Invalid field type for "${fieldName}", expected ${fieldSpec.type}, got ${typeof value}`,
      };
    }
  }
  return { ok: true };
}
