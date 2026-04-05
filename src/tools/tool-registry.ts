import type { ToolSpec } from "../types.js";
import type { Tool, ToolExecutionContext, ToolResult } from "./tool.js";
import { validateInputAgainstSchema } from "./tool.js";

export class ToolRegistry {
  private readonly tools = new Map<string, Tool>();

  register(tool: Tool): void {
    this.tools.set(tool.spec.name, tool);
  }

  listSpecs(): ToolSpec[] {
    return Array.from(this.tools.values()).map((tool) => tool.spec);
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  async execute(name: string, input: Record<string, unknown>, context: ToolExecutionContext): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return { ok: false, output: `Unknown tool: ${name}` };
    }
    const validation = validateInputAgainstSchema(input, tool.spec.inputSchema);
    if (!validation.ok) {
      return { ok: false, output: `Input validation failed: ${validation.reason}` };
    }
    return await tool.execute(input, context);
  }
}
