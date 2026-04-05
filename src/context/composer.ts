import type { ChatMessage, Skill } from "../types.js";
import { randomId } from "../utils/id.js";

type ComposeParams = {
  systemPrompt: string;
  activeSkill?: Skill;
  messages: ChatMessage[];
  charBudget: number;
};

export function composeVisibleMessages(params: ComposeParams): ChatMessage[] {
  const output: ChatMessage[] = [];

  output.push({
    id: randomId("sys"),
    role: "system",
    content: params.systemPrompt.trim(),
    createdAt: Date.now(),
  });

  if (params.activeSkill) {
    output.push({
      id: randomId("sys_skill"),
      role: "system",
      content: [
        `Active skill: ${params.activeSkill.name}`,
        `When to use: ${params.activeSkill.description}`,
        "Skill content:",
        params.activeSkill.content.trim(),
      ].join("\n\n"),
      createdAt: Date.now(),
    });
  }

  const budget = Math.max(1_000, params.charBudget);
  const kept: ChatMessage[] = [];
  let used = 0;
  for (let i = params.messages.length - 1; i >= 0; i -= 1) {
    const item = params.messages[i];
    const cost = item.content.length;
    if (used + cost > budget && kept.length > 0) {
      break;
    }
    kept.push(item);
    used += cost;
  }
  kept.reverse();

  return output.concat(kept);
}
