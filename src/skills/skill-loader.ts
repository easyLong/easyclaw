import fs from "node:fs/promises";
import path from "node:path";
import type { Skill } from "../types.js";

type Frontmatter = Record<string, string>;

function parseFrontmatter(markdown: string): { frontmatter: Frontmatter; body: string } {
  const trimmed = markdown.trimStart();
  if (!trimmed.startsWith("---")) {
    return { frontmatter: {}, body: markdown };
  }
  const lines = trimmed.split(/\r?\n/);
  if (lines[0] !== "---") {
    return { frontmatter: {}, body: markdown };
  }

  let endIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i] === "---") {
      endIndex = i;
      break;
    }
  }
  if (endIndex === -1) {
    return { frontmatter: {}, body: markdown };
  }

  const frontmatterLines = lines.slice(1, endIndex);
  const frontmatter: Frontmatter = {};
  for (const line of frontmatterLines) {
    const idx = line.indexOf(":");
    if (idx <= 0) {
      continue;
    }
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key) {
      frontmatter[key] = value;
    }
  }

  const body = lines.slice(endIndex + 1).join("\n").trim();
  return { frontmatter, body };
}

function parseBool(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined) {
    return defaultValue;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true") {
    return true;
  }
  if (normalized === "false") {
    return false;
  }
  return defaultValue;
}

function extractDescription(markdownBody: string): string {
  const firstLine = markdownBody.split(/\r?\n/).find((line) => line.trim().length > 0) ?? "";
  return firstLine.replace(/^#+\s*/, "").trim() || "No description";
}

export async function loadSkills(skillsRoot: string): Promise<Skill[]> {
  try {
    const entries = await fs.readdir(skillsRoot, { withFileTypes: true });
    const skills: Skill[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }
      const skillDir = path.join(skillsRoot, entry.name);
      const skillMdPath = path.join(skillDir, "SKILL.md");
      try {
        const raw = await fs.readFile(skillMdPath, "utf8");
        const { frontmatter, body } = parseFrontmatter(raw);
        const name = (frontmatter.name ?? entry.name).trim();
        const description = (frontmatter.description ?? extractDescription(body)).trim();
        skills.push({
          name,
          description,
          content: body,
          path: skillMdPath,
          userInvocable: parseBool(frontmatter["user-invocable"], true),
          disableModelInvocation: parseBool(frontmatter["disable-model-invocation"], false),
        });
      } catch {
        continue;
      }
    }
    return skills.sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}
