import path from "node:path";
import fs from "node:fs/promises";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { SessionStore } from "./session/session-store.js";
import { ToolRegistry } from "./tools/tool-registry.js";
import { FileReadTool } from "./tools/file-read-tool.js";
import { ShellExecTool } from "./tools/shell-exec-tool.js";
import { createModelAdapterFromEnv } from "./model/create-adapter.js";
import { loadSkills } from "./skills/skill-loader.js";
import { PolicyEngine } from "./policy/policy-engine.js";
import { AgentRuntime } from "./runtime/agent-runtime.js";

const SYSTEM_PROMPT = [
  "You are a coding agent running in a controlled runtime.",
  "Rules:",
  "- Prefer tool usage when external state is needed.",
  "- Keep answers concise and accurate.",
  "- When uncertain, ask for clarification.",
].join("\n");

function banner(): string {
  return [
    "EasyClaw CLI",
    "Type /help for commands. Type exit to quit.",
  ].join("\n");
}

async function main(): Promise<void> {
  const workspaceRoot = process.cwd();
  const legacyStateDir = path.join(workspaceRoot, ".mvp");
  let stateDir = process.env.EASYCLAW_STATE_DIR?.trim();
  if (!stateDir) {
    const preferredStateDir = path.join(workspaceRoot, ".easyclaw");
    try {
      await fs.access(preferredStateDir);
      stateDir = preferredStateDir;
    } catch {
      try {
        await fs.access(legacyStateDir);
        stateDir = legacyStateDir;
      } catch {
        stateDir = preferredStateDir;
      }
    }
  }
  const sessionsDir = path.join(stateDir, "sessions");
  const skillsDir = path.join(workspaceRoot, "skills");

  const sessions = new SessionStore(sessionsDir);
  await sessions.init();

  const tools = new ToolRegistry();
  tools.register(new FileReadTool());
  tools.register(new ShellExecTool());

  const skills = await loadSkills(skillsDir);
  const policy = new PolicyEngine({
    alwaysAllowTools: ["file_read"],
    alwaysDenyTools: [],
    askByDefault: true,
  });
  const modelSelection = createModelAdapterFromEnv(process.env);

  const rl = readline.createInterface({ input, output });

  const runtime = new AgentRuntime({
    workspaceRoot,
    model: modelSelection.adapter,
    sessions,
    tools,
    policy,
    systemPrompt: SYSTEM_PROMPT,
    maxSteps: 4,
    charBudget: 12_000,
    skills,
    askPermission: async (toolName, toolInput, reason) => {
      const answer = await rl.question(
        `[permission] ${reason}\nAllow ${toolName} with input ${JSON.stringify(toolInput)} ? (y/N) `,
      );
      return answer.trim().toLowerCase() === "y";
    },
  });
  await runtime.init();

  output.write(`${banner()}\n`);
  output.write(`Session: ${runtime.getSessionId()}\n`);
  output.write(`Model adapter: ${modelSelection.adapterName}\n`);
  output.write(`${modelSelection.note}\n`);
  if (skills.length > 0) {
    output.write(`Loaded skills: ${skills.map((s) => s.name).join(", ")}\n`);
  }

  while (true) {
    let line: string;
    try {
      line = await rl.question("> ");
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        (error as { code?: string }).code === "ERR_USE_AFTER_CLOSE"
      ) {
        break;
      }
      throw error;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    if (trimmed.toLowerCase() === "exit" || trimmed.toLowerCase() === "quit") {
      break;
    }
    try {
      const reply = await runtime.handleInput(trimmed);
      output.write(`${reply}\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      output.write(`[error] ${message}\n`);
    }
  }

  rl.close();
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
