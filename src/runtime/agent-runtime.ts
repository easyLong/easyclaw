import type { ChatMessage, EffortLevel, SessionData, Skill, ToolCall } from "../types.js";
import type { ModelAdapter } from "../model/model-adapter.js";
import type { SessionStore } from "../session/session-store.js";
import type { ToolRegistry } from "../tools/tool-registry.js";
import { composeVisibleMessages } from "../context/composer.js";
import { randomId } from "../utils/id.js";
import type { PolicyEngine } from "../policy/policy-engine.js";

type RuntimeDeps = {
  workspaceRoot: string;
  model: ModelAdapter;
  sessions: SessionStore;
  tools: ToolRegistry;
  policy: PolicyEngine;
  systemPrompt: string;
  maxSteps: number;
  charBudget: number;
  skills: Skill[];
  askPermission: (toolName: string, input: Record<string, unknown>, reason: string) => Promise<boolean>;
};

export class AgentRuntime {
  private session!: SessionData;
  private readonly skillsByName: Map<string, Skill>;
  private activeSkill: Skill | undefined;

  constructor(private readonly deps: RuntimeDeps) {
    this.skillsByName = new Map(deps.skills.map((skill) => [skill.name, skill] as const));
  }

  async init(): Promise<void> {
    const existing = await this.deps.sessions.listSessionIds();
    if (existing.length > 0) {
      const loaded = await this.deps.sessions.load(existing[0] ?? "");
      if (loaded) {
        this.session = loaded;
        return;
      }
    }
    this.session = await this.deps.sessions.create();
  }

  getSessionId(): string {
    return this.session.id;
  }

  listSkills(): Skill[] {
    return Array.from(this.skillsByName.values());
  }

  getActiveSkill(): Skill | undefined {
    return this.activeSkill;
  }

  async handleInput(rawInput: string): Promise<string> {
    const input = rawInput.trim();
    if (!input) {
      return "请输入内容。";
    }
    if (input.startsWith("/")) {
      return await this.handleSlashCommand(input);
    }
    return await this.runTurn(input);
  }

  private async handleSlashCommand(input: string): Promise<string> {
    if (input === "/help") {
      return [
        "/help",
        "/tools",
        "/effort <low|medium|high>",
        "/skill list",
        "/skill use <name>",
        "/skill clear",
        "/session new [id]",
      ].join("\n");
    }

    if (input === "/tools") {
      return this.deps.tools
        .listSpecs()
        .map((tool) => `- ${tool.name}: ${tool.description}`)
        .join("\n");
    }

    if (input.startsWith("/effort ")) {
      const level = input.slice("/effort ".length).trim() as EffortLevel;
      if (!["low", "medium", "high"].includes(level)) {
        return "无效 effort，使用 low|medium|high。";
      }
      this.session.effort = level;
      await this.deps.sessions.save(this.session);
      return `effort 已设置为 ${level}`;
    }

    if (input === "/skill list") {
      const skills = this.listSkills().filter((s) => s.userInvocable);
      if (skills.length === 0) {
        return "没有可用 skills。";
      }
      return skills.map((skill) => `- ${skill.name}: ${skill.description}`).join("\n");
    }

    if (input.startsWith("/skill use ")) {
      const name = input.slice("/skill use ".length).trim();
      const skill = this.skillsByName.get(name);
      if (!skill) {
        return `skill 不存在: ${name}`;
      }
      if (!skill.userInvocable) {
        return `skill 不允许用户直接调用: ${name}`;
      }
      this.activeSkill = skill;
      return `已激活 skill: ${skill.name}`;
    }

    if (input === "/skill clear") {
      this.activeSkill = undefined;
      return "已清除 active skill。";
    }

    if (input.startsWith("/session new")) {
      const parts = input.split(/\s+/);
      const maybeId = parts.length >= 3 ? parts[2] : undefined;
      this.session = await this.deps.sessions.create(maybeId);
      return `新会话已创建: ${this.session.id}`;
    }

    return `未知命令: ${input}，输入 /help 查看支持命令。`;
  }

  private async runTurn(userInput: string): Promise<string> {
    this.session.messages.push(this.createMessage("user", userInput));

    for (let step = 0; step < this.deps.maxSteps; step += 1) {
      const visible = composeVisibleMessages({
        systemPrompt: this.deps.systemPrompt,
        activeSkill: this.activeSkill,
        messages: this.session.messages,
        charBudget: this.deps.charBudget,
      });

      const modelOut = await this.deps.model.generate({
        messages: visible,
        availableTools: this.deps.tools.listSpecs(),
        effort: this.session.effort,
      });

      if (modelOut.stopReason === "tool_calls" && modelOut.toolCalls && modelOut.toolCalls.length > 0) {
        this.session.messages.push(
          this.createMessage("assistant", "", undefined, undefined, modelOut.toolCalls),
        );

        for (const call of modelOut.toolCalls) {
          await this.executeToolCall(call);
        }
        continue;
      }

      const finalText = modelOut.assistantText?.trim() || "（无输出）";
      this.session.messages.push(this.createMessage("assistant", finalText));
      await this.deps.sessions.save(this.session);
      return finalText;
    }

    const timeoutMessage = "达到 maxSteps，已停止本轮。";
    this.session.messages.push(this.createMessage("assistant", timeoutMessage));
    await this.deps.sessions.save(this.session);
    return timeoutMessage;
  }

  private async executeToolCall(call: ToolCall): Promise<void> {
    const decision = this.deps.policy.decide(call.name);
    if (decision.behavior === "deny") {
      this.session.messages.push(
        this.createMessage("tool", `Denied: ${decision.reason}`, call.name, call.id),
      );
      return;
    }

    if (decision.behavior === "ask") {
      const approved = await this.deps.askPermission(call.name, call.input, decision.reason);
      if (!approved) {
        this.session.messages.push(
          this.createMessage("tool", "Denied by user confirmation.", call.name, call.id),
        );
        return;
      }
    }

    const result = await this.deps.tools.execute(call.name, call.input, {
      workspaceRoot: this.deps.workspaceRoot,
    });
    const text = result.ok ? result.output : `Tool error: ${result.output}`;
    this.session.messages.push(this.createMessage("tool", text, call.name, call.id));
  }

  private createMessage(
    role: ChatMessage["role"],
    content: string,
    toolName?: string,
    toolCallId?: string,
    toolCalls?: ChatMessage["toolCalls"],
  ): ChatMessage {
    return {
      id: randomId(role),
      role,
      content,
      createdAt: Date.now(),
      ...(toolName ? { toolName } : {}),
      ...(toolCallId ? { toolCallId } : {}),
      ...(toolCalls && toolCalls.length > 0 ? { toolCalls } : {}),
    };
  }
}
