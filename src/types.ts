export type Role = "system" | "user" | "assistant" | "tool";

export type EffortLevel = "low" | "medium" | "high";

export type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  toolName?: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
};

export type ToolCall = {
  id: string;
  name: string;
  input: Record<string, unknown>;
};

export type ToolSchemaField = {
  type: "string" | "number" | "boolean";
  description?: string;
  required?: boolean;
};

export type ToolInputSchema = Record<string, ToolSchemaField>;

export type ToolSpec = {
  name: string;
  description: string;
  inputSchema: ToolInputSchema;
};

export type ModelTurnInput = {
  messages: ChatMessage[];
  availableTools: ToolSpec[];
  effort: EffortLevel;
};

export type ModelTurnOutput = {
  assistantText?: string;
  toolCalls?: ToolCall[];
  stopReason: "final" | "tool_calls";
};

export type SessionData = {
  id: string;
  createdAt: number;
  updatedAt: number;
  effort: EffortLevel;
  messages: ChatMessage[];
};

export type Skill = {
  name: string;
  description: string;
  content: string;
  path: string;
  userInvocable: boolean;
  disableModelInvocation: boolean;
};
