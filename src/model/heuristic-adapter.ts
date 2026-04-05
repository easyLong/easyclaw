import type { ChatMessage, ModelTurnInput, ModelTurnOutput, ToolCall } from "../types.js";
import type { ModelAdapter } from "./model-adapter.js";
import { randomId } from "../utils/id.js";

function lastByRole(messages: ChatMessage[], role: ChatMessage["role"]): ChatMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.role === role) {
      return messages[i];
    }
  }
  return undefined;
}

export class HeuristicModelAdapter implements ModelAdapter {
  async generate(input: ModelTurnInput): Promise<ModelTurnOutput> {
    const lastTool = lastByRole(input.messages, "tool");
    if (lastTool) {
      const clipped = lastTool.content.length > 1_500 ? `${lastTool.content.slice(0, 1_500)}\n...(truncated)` : lastTool.content;
      return {
        assistantText: `工具 \`${lastTool.toolName ?? "unknown"}\` 已执行完成，结果如下：\n\n${clipped}`,
        stopReason: "final",
      };
    }

    const lastUser = lastByRole(input.messages, "user");
    if (!lastUser) {
      return {
        assistantText: "还没有收到用户输入。",
        stopReason: "final",
      };
    }

    const text = lastUser.content.trim();
    const toolCalls = this.tryPlanToolCalls(text, input);
    if (toolCalls.length > 0) {
      return {
        toolCalls,
        stopReason: "tool_calls",
      };
    }

    return {
      assistantText: [
        `收到你的输入（effort=${input.effort}）。`,
        "当前是 MVP 适配器：如果你想触发工具，请输入类似：",
        "- `read path/to/file` 或 `读取 文件路径`",
        "- `shell <command>` 或 `执行命令 <command>`",
      ].join("\n"),
      stopReason: "final",
    };
  }

  private tryPlanToolCalls(text: string, input: ModelTurnInput): ToolCall[] {
    const hasFileRead = input.availableTools.some((tool) => tool.name === "file_read");
    const hasShell = input.availableTools.some((tool) => tool.name === "shell_exec");
    const calls: ToolCall[] = [];

    if (hasFileRead) {
      const readMatch =
        text.match(/(?:read|open|cat|查看|读取|读|打开)\s+(?:file\s+|文件\s+)?([^\s]+)/i) ??
        text.match(/^([./\\\w-]+\.[\w-]+)$/i);
      const target = readMatch?.[1]?.trim();
      if (target) {
        calls.push({
          id: randomId("toolcall"),
          name: "file_read",
          input: { path: target },
        });
      }
    }

    if (calls.length === 0 && hasShell) {
      const shellMatch = text.match(/(?:shell|exec|run|cmd|powershell|执行命令)\s+([\s\S]+)/i);
      const command = shellMatch?.[1]?.trim();
      if (command) {
        calls.push({
          id: randomId("toolcall"),
          name: "shell_exec",
          input: { command },
        });
      }
    }

    return calls;
  }
}
