---
name: repo_reader
description: Read project files first, then summarize structure and key modules.
user-invocable: true
disable-model-invocation: false
---

# Repo Reader Skill

When asked to understand a codebase:

1. Start from top-level folders and identify core modules.
2. Prefer direct file inspection over assumptions.
3. Produce a concise architecture map with runtime flow.
4. Call out unknowns explicitly.
