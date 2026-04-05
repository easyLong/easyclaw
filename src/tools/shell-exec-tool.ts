import { exec } from "node:child_process";
import { promisify } from "node:util";
import type { Tool } from "./tool.js";

const execAsync = promisify(exec);

const DENY_PATTERNS: RegExp[] = [
  /\brm\s+-rf\b/i,
  /\bdel\s+\/[sq]\b/i,
  /\bshutdown\b/i,
  /\bformat\b/i,
  /\bmkfs\b/i,
  />\s*\/dev\//i,
];

function isDangerousCommand(command: string): boolean {
  return DENY_PATTERNS.some((pattern) => pattern.test(command));
}

export class ShellExecTool implements Tool {
  spec = {
    name: "shell_exec",
    description: "Execute a shell command inside the workspace with basic safety checks.",
    inputSchema: {
      command: {
        type: "string",
        required: true,
        description: "Shell command text",
      },
      timeoutMs: {
        type: "number",
        required: false,
        description: "Command timeout in milliseconds (default 10000)",
      },
    },
  } as const;

  async execute(input: Record<string, unknown>, context: { workspaceRoot: string }) {
    const command = String(input.command ?? "").trim();
    const timeoutMs = typeof input.timeoutMs === "number" ? Math.max(500, Math.floor(input.timeoutMs)) : 10_000;
    if (!command) {
      return { ok: false, output: "command cannot be empty" };
    }
    if (isDangerousCommand(command)) {
      return { ok: false, output: `blocked by sandbox policy: "${command}"` };
    }
    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: context.workspaceRoot,
        timeout: timeoutMs,
        windowsHide: true,
        maxBuffer: 1_024 * 1_024,
      });
      const output = [stdout.trim(), stderr.trim()].filter(Boolean).join("\n");
      return { ok: true, output: output || "(no output)" };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, output: message };
    }
  }
}
