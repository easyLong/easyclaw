export type PermissionDecision = {
  behavior: "allow" | "ask" | "deny";
  reason: string;
};

export type PolicyConfig = {
  alwaysAllowTools: string[];
  alwaysDenyTools: string[];
  askByDefault: boolean;
};

export class PolicyEngine {
  constructor(private readonly config: PolicyConfig) {}

  decide(toolName: string): PermissionDecision {
    if (this.config.alwaysDenyTools.includes(toolName)) {
      return {
        behavior: "deny",
        reason: `Tool "${toolName}" is explicitly denied by policy.`,
      };
    }
    if (this.config.alwaysAllowTools.includes(toolName)) {
      return {
        behavior: "allow",
        reason: `Tool "${toolName}" is in allowlist.`,
      };
    }
    if (this.config.askByDefault) {
      return {
        behavior: "ask",
        reason: `Tool "${toolName}" requires confirmation.`,
      };
    }
    return {
      behavior: "allow",
      reason: "Default allow policy.",
    };
  }
}
