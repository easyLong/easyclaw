import fs from "node:fs/promises";
import path from "node:path";
import type { Tool } from "./tool.js";
import { resolveInsideRoot } from "../utils/path.js";

export class FileReadTool implements Tool {
  spec = {
    name: "file_read",
    description: "Read a UTF-8 text file within the workspace.",
    inputSchema: {
      path: {
        type: "string",
        required: true,
        description: "Relative path inside workspace",
      },
      maxChars: {
        type: "number",
        required: false,
        description: "Maximum characters to return (default 4000)",
      },
    },
  } as const;

  async execute(input: Record<string, unknown>, context: { workspaceRoot: string }) {
    const rawPath = String(input.path ?? "").trim();
    const maxChars = typeof input.maxChars === "number" ? Math.max(100, Math.floor(input.maxChars)) : 4_000;
    if (!rawPath) {
      return { ok: false, output: "path cannot be empty" };
    }
    const safePath = resolveInsideRoot(context.workspaceRoot, rawPath);
    if (!safePath) {
      return { ok: false, output: "path escapes workspace root" };
    }
    try {
      const stat = await fs.stat(safePath);
      if (!stat.isFile()) {
        return { ok: false, output: "target is not a file" };
      }
      const content = await fs.readFile(safePath, "utf8");
      const clipped = content.length > maxChars ? `${content.slice(0, maxChars)}\n...(truncated)` : content;
      const relative = path.relative(context.workspaceRoot, safePath);
      return {
        ok: true,
        output: `# file_read: ${relative}\n\n${clipped}`,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, output: message };
    }
  }
}
