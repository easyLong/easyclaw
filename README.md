# EasyClaw (TypeScript)

EasyClaw 是一个可运行的最小 Agent Runtime 骨架，用于验证这条核心链路：

`CLI 输入 -> 上下文编排 -> 模型调用 -> 工具调用 -> 工具结果回填 -> 最终回复`

## 目录结构

```text
easyclaw/
  src/
    context/      # 本轮模型可见消息序列的组装
    model/        # 模型适配层（heuristic / openai / dashscope-compatible）
    policy/       # 工具权限策略（allow / ask / deny）
    runtime/      # Agent 外循环
    session/      # 会话持久化
    skills/       # SKILL.md 加载与 frontmatter 解析
    tools/        # 工具注册表与工具实现
    utils/        # 通用工具函数
  skills/         # 示例 skill
```

## 快速开始

```bash
cd easyclaw
npm install
npm run dev
```

## 模型适配模式

### 1) heuristic（默认，无需 API Key）

PowerShell:

```powershell
$env:EASYCLAW_MODEL_ADAPTER="heuristic"
npm run dev
```

### 2) openai

PowerShell:

```powershell
$env:EASYCLAW_MODEL_ADAPTER="openai"
$env:OPENAI_API_KEY="sk-..."
$env:OPENAI_MODEL="gpt-5.4"
$env:OPENAI_BASE_URL="https://api.openai.com"  # 可选
npm run dev
```

### 3) dashscope-compatible（含 qwen 别名）

PowerShell:

```powershell
$env:EASYCLAW_MODEL_ADAPTER="dashscope"  # 或 "qwen"
$env:DASHSCOPE_API_KEY="sk-..."
$env:DASHSCOPE_MODEL="<your-model-id>"
$env:DASHSCOPE_BASE_URL="https://dashscope.aliyuncs.com/compatible-mode"  # 可选
npm run dev
```

说明：
- `EASYCLAW_MODEL_ADAPTER=qwen` 是 `dashscope` 的别名。
- `DASHSCOPE_MODEL` 在 `dashscope/qwen` 模式下必填。
- `DASHSCOPE_BASE_URL` 默认值为 `https://dashscope.aliyuncs.com/compatible-mode`。
- 仍兼容旧变量 `MVP_MODEL_ADAPTER`（迁移期间可继续使用）。

## CLI 命令

- `/help`
- `/tools`
- `/effort <low|medium|high>`
- `/skill list`
- `/skill use <name>`
- `/skill clear`
- `/session new [id]`
- `exit`

## 状态与会话目录

- 默认状态目录：`.easyclaw/sessions`
- 兼容迁移：如果检测到旧 `.mvp` 且不存在 `.easyclaw`，会优先读取旧目录
- 可通过环境变量覆盖：`EASYCLAW_STATE_DIR=<path>`

## 最小联调用例

启动后依次输入：

1. `/help`
2. `/tools`
3. `请调用 file_read 工具读取 README.md 并总结`
4. `shell echo hello-easyclaw`

预期：
- 第 3 步触发 `file_read`，返回文件内容后给出总结
- 第 4 步触发 `shell_exec`，根据权限策略可能先出现确认提示

## 当前边界

- 已包含：外循环、工具调用循环、session 持久化、skill 加载、权限门控
- 未包含：多 Agent 编排、长期记忆抽取、插件市场、复杂观测系统
