import type { ChatMessage, ModelTurnInput, ModelTurnOutput, ToolCall } from "../types.js";
import type { ModelAdapter } from "./model-adapter.js";
import { randomId } from "../utils/id.js";

type OpenAIAdapterOptions = {
  apiKey: string;
  model: string;
  baseUrl?: string;
};

type OpenAIChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
};

function toOpenAIMessages(messages: ChatMessage[], effort: ModelTurnInput["effort"]): OpenAIChatMessage[] {
  const effortHint: OpenAIChatMessage = {
    role: "system",
    content: `Reasoning effort target for this turn: ${effort}.`,
  };
  const mapped: OpenAIChatMessage[] = [effortHint];
  for (const message of messages) {
    if (message.role === "tool") {
      mapped.push({
        role: "tool",
        content: message.content,
        tool_call_id: message.toolCallId ?? "unknown_tool_call_id",
      });
      continue;
    }
    if (message.role === "assistant" && message.toolCalls && message.toolCalls.length > 0) {
      mapped.push({
        role: "assistant",
        content: message.content || "",
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: "function",
          function: {
            name: call.name,
            arguments: JSON.stringify(call.input ?? {}),
          },
        })),
      });
      continue;
    }
    mapped.push({
      role: message.role,
      content: message.content,
    });
  }
  return mapped;
}

function normalizeAssistantContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }
        if (item && typeof item === "object" && "text" in item && typeof (item as { text?: unknown }).text === "string") {
          return (item as { text: string }).text;
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

function parseToolArguments(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { value: parsed };
  } catch {
    return { raw };
  }
}

export class OpenAIModelAdapter implements ModelAdapter {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(options: OpenAIAdapterOptions) {
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.baseUrl = (options.baseUrl ?? "https://api.openai.com").replace(/\/+$/, "");
  }

  async generate(input: ModelTurnInput): Promise<ModelTurnOutput> {
    const url = `${this.baseUrl}/v1/chat/completions`;
    const tools = input.availableTools.map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: "object",
          properties: Object.fromEntries(
            Object.entries(tool.inputSchema).map(([name, field]) => [
              name,
              {
                type: field.type,
                description: field.description,
              },
            ]),
          ),
          required: Object.entries(tool.inputSchema)
            .filter(([, field]) => field.required)
            .map(([name]) => name),
          additionalProperties: false,
        },
      },
    }));

    const body = {
      model: this.model,
      messages: toOpenAIMessages(input.messages, input.effort),
      tools,
      tool_choice: "auto",
    };

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error ${response.status}: ${errorText}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        message?: {
          content?: unknown;
          tool_calls?: Array<{
            id?: string;
            type?: string;
            function?: {
              name?: string;
              arguments?: string;
            };
          }>;
        };
      }>;
    };

    const message = payload.choices?.[0]?.message;
    if (!message) {
      return { assistantText: "Model returned empty response.", stopReason: "final" };
    }

    const toolCallsRaw = message.tool_calls ?? [];
    const toolCalls: ToolCall[] = toolCallsRaw
      .filter((call) => call.type === "function" && call.function?.name)
      .map((call) => ({
        id: call.id?.trim() || randomId("toolcall"),
        name: call.function?.name?.trim() || "unknown_tool",
        input: parseToolArguments(call.function?.arguments ?? "{}"),
      }));

    if (toolCalls.length > 0) {
      return {
        toolCalls,
        stopReason: "tool_calls",
      };
    }

    return {
      assistantText: normalizeAssistantContent(message.content) || "(empty)",
      stopReason: "final",
    };
  }
}
