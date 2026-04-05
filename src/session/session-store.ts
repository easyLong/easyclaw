import fs from "node:fs/promises";
import path from "node:path";
import type { EffortLevel, SessionData } from "../types.js";
import { randomId } from "../utils/id.js";

export class SessionStore {
  constructor(private readonly sessionsDir: string) {}

  async init(): Promise<void> {
    await fs.mkdir(this.sessionsDir, { recursive: true });
  }

  async create(sessionId?: string): Promise<SessionData> {
    const now = Date.now();
    const id = sessionId?.trim() || randomId("session");
    const session: SessionData = {
      id,
      createdAt: now,
      updatedAt: now,
      effort: "medium",
      messages: [],
    };
    await this.save(session);
    return session;
  }

  async load(sessionId: string): Promise<SessionData | null> {
    const file = this.sessionFile(sessionId);
    try {
      const raw = await fs.readFile(file, "utf8");
      return JSON.parse(raw) as SessionData;
    } catch {
      return null;
    }
  }

  async save(session: SessionData): Promise<void> {
    const file = this.sessionFile(session.id);
    session.updatedAt = Date.now();
    await fs.writeFile(file, JSON.stringify(session, null, 2), "utf8");
  }

  async listSessionIds(): Promise<string[]> {
    try {
      const entries = await fs.readdir(this.sessionsDir, { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
        .map((entry) => entry.name.replace(/\.json$/i, ""));
    } catch {
      return [];
    }
  }

  async setEffort(session: SessionData, effort: EffortLevel): Promise<void> {
    session.effort = effort;
    await this.save(session);
  }

  private sessionFile(sessionId: string): string {
    return path.join(this.sessionsDir, `${sessionId}.json`);
  }
}
