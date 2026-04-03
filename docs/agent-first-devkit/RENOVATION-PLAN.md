# Agent-First-App-DevKit 改造工程计划书

> **项目代号**：Agent-First-App-DevKit  
> **基线项目**：bolt.diy (开源 AI 驱动全栈开发工具)  
> **目标**：基于 bolt.diy 快速改造，构建面向鸿蒙应用生成的 AI Agent 交互平台  
> **文档性质**：活文档，随项目推进持续更新  
> **最后更新**：2026-04-03

---

## 目录

- [1. 项目概述](#1-项目概述)
- [2. 架构设计](#2-架构设计)
- [3. 前后端对接方案](#3-前后端对接方案)
- [4. 模块改造清单](#4-模块改造清单)
- [5. 预览方案探讨](#5-预览方案探讨)
- [6. 实施路线图](#6-实施路线图)
- [7. 风险评估与应对](#7-风险评估与应对)
- [8. 决策日志与讨论记录](#8-决策日志与讨论记录)

---

## 1. 项目概述

### 1.1 项目背景与目标

团队正在开发一套后端 AI Agent 流程，能够接收自然语言需求描述，自动生成完整可编译的鸿蒙（HarmonyOS）应用工程。需要一个 **Web 前端交互平台** 来承载用户交互、思考过程展示、代码文件展示等功能。

开源项目 **bolt.diy** 提供了成熟的 AI 对话界面、流式显示、代码文件树、编辑器、Diff 视图等组件，与我们的需求高度契合。通过改造 bolt.diy，可以在 **2-3 周内** 快速搭建出可向领导展示的 Demo 级产品。

**核心目标**：
- 保留 bolt.diy 的对话、流式展示、代码文件管理等 UI 能力
- 替换后端为自研 Agent Harness 流程
- 适配鸿蒙工程的展示需求
- 快速可用、UI 美观、方便展示

### 1.2 基线项目简介

**bolt.diy** 是一个开源的 AI 驱动全栈开发工具，技术栈如下：

| 层面 | 技术 |
|------|------|
| 框架 | Remix + Vite |
| 前端 | React + Nanostores（状态管理）+ 少量 Zustand |
| 编辑器 | CodeMirror 6 |
| 终端 | xterm.js |
| 代码执行 | WebContainer API（浏览器端 Node.js 沙箱） |
| AI 流式通信 | Vercel AI SDK（`useChat` + SSE） |
| 样式 | UnoCSS + Tailwind 预设 |
| 部署 | Cloudflare Pages / Docker / Electron |

**项目规模**：`app/` 目录下约 180+ 组件文件、113+ lib 文件、38 个路由文件。

### 1.3 改造范围界定

| 范围 | 说明 |
|------|------|
| **保留** | 对话 UI、流式显示骨架、文件树、代码编辑器、Diff 视图、终端/日志、侧栏/头部、通用 UI 组件、对话历史持久化 |
| **改造** | API 路由对接层、消息解析器适配、文件系统（去 WebContainer）、WorkbenchStore 简化 |
| **删除** | 22 个 LLM Provider、WebContainer 运行时、部署功能（Vercel/Netlify/GitHub）、Supabase/MCP 集成、系统提示词库、大部分设置面板 |
| **暂缓** | 实时预览（鸿蒙模拟器方案需单独迭代） |

---

## 2. 架构设计

### 2.1 当前 bolt.diy 架构（改造前）

```mermaid
flowchart LR
    subgraph 浏览器
        A[用户输入] --> B[Chat.client.tsx<br/>useChat Hook]
        B --> C[POST /api/chat]
    end
    
    subgraph Remix服务端
        C --> D[api.chat.ts]
        D --> E[系统提示词注入<br/>PromptLibrary]
        E --> F[stream-text.ts<br/>LLM Provider 调用]
    end
    
    subgraph LLM服务
        F --> G[OpenAI / Anthropic<br/>/ Google 等 22 个]
    end
    
    G --> H[SSE 流式返回<br/>含 boltArtifact 标签]
    
    subgraph 浏览器处理
        H --> I[useMessageParser<br/>解析 boltArtifact]
        I --> J[WorkbenchStore]
        J --> K[ActionRunner<br/>WebContainer 执行]
        K --> L[文件树 / 编辑器<br/>终端 / 预览]
    end
```

### 2.2 目标架构（改造后）

```mermaid
flowchart LR
    subgraph 浏览器
        A[用户自然语言输入] --> B[Chat.client.tsx<br/>useChat Hook]
        B --> C[POST /api/chat]
    end
    
    subgraph Remix服务端
        C --> D[api.chat.ts<br/>适配层/翻译器]
        D --> E[转发至后端 Agent]
    end
    
    subgraph 后端AgentHarness
        E --> F[接收需求]
        F --> G[多轮思考 + 代码生成]
        G --> H[鸿蒙工程校验]
        H --> I[SSE 流式返回<br/>结构化 JSON 事件]
    end
    
    I --> D
    
    subgraph 适配层翻译
        D --> J[thinking → 文本 token]
        D --> K[file → boltArtifact 标签]
        D --> M[log → data annotation]
        D --> N[status → data annotation]
    end
    
    subgraph 浏览器处理_不改动
        J --> O[聊天区流式显示]
        K --> P[MessageParser<br/>原有解析逻辑]
        P --> Q[FileMap 内存态]
        Q --> R[文件树 / 编辑器 / Diff]
        M --> S[终端日志区]
        N --> T[状态指示器]
    end
```

### 2.3 核心改造思路

**一句话概括**：保留浏览器端全部 UI 和交互逻辑不变，只改 Remix 服务端的 `api.chat.ts` 路由——从"直接调用 LLM"变为"代理转发到后端 Agent 并翻译返回格式"。

**关键设计决策**：

1. **保留 `<boltArtifact>` 消息格式**：不改前端解析器，由 Remix 适配层负责把后端 Agent 的结构化事件翻译成 `<boltArtifact>` 标签，前端零改动。

2. **系统提示词由后端 Agent 管理**：本项目不再注入任何系统提示词，全部由后端 Agent Harness 自行处理。

3. **去 WebContainer 化**：`FilesStore` 改为纯内存态 `FileMap`，不再依赖浏览器端沙箱执行。

4. **`useChat` Hook 保持不变**：仍然使用 Vercel AI SDK 的 `useChat`，Remix 适配层输出兼容 AI SDK Data Stream 格式。

---

## 3. 前后端对接方案

> 本章节内容可直接发给后端 Agent 团队作为对接参考。

### 3.1 通信协议设计

整体通信链路：

```
浏览器 ──useChat POST──▶ Remix /api/chat ──转发──▶ 后端 Agent API
                              ◀──SSE 事件流──        ◀──SSE 事件流──
```

后端 Agent 返回标准 **SSE (Server-Sent Events)** 流，每个事件格式：

```
data: {"type":"xxx","data":{...}}\n\n
```

### 3.2 后端 API 接口规范

#### 请求

```
POST /api/v1/generate
Content-Type: application/json
```

```json
{
  "session_id": "会话唯一标识（前端生成）",
  "prompt": "用户输入的自然语言需求描述",
  "context": {
    "existing_files": {},
    "history": []
  }
}
```

#### 响应

```
Content-Type: text/event-stream
```

后端须返回以下 **5 种事件类型**：

#### 事件 1：thinking（思考过程）

```
data: {"type":"thinking","data":{"content":"正在分析用户需求..."}}\n\n
data: {"type":"thinking","data":{"content":"确定使用ArkUI声明式开发范式..."}}\n\n
```

- 前端聊天区逐条追加，实现流式"思考过程"展示
- `content` 是增量文本片段

#### 事件 2：file（生成的文件）

```
data: {"type":"file","data":{"path":"entry/src/main/ets/pages/Index.ets","content":"@Entry\n@Component\nstruct Index {\n  build() {\n    Column() {\n      Text('Hello HarmonyOS')\n        .fontSize(50)\n    }\n  }\n}\n"}}\n\n
```

- 每个事件代表一个完整文件
- `path`：从工程根目录开始的相对路径，使用 `/` 分隔符，不以 `/` 开头
- `content`：文件完整内容，必须是合法 JSON 字符串（换行用 `\n`，引号用 `\"`）

#### 事件 3：status（状态变化）

```
data: {"type":"status","data":{"phase":"analyzing","message":"正在分析需求","progress":10}}\n\n
data: {"type":"status","data":{"phase":"generating","message":"正在生成代码","progress":45}}\n\n
data: {"type":"status","data":{"phase":"validating","message":"正在校验工程完整性","progress":80}}\n\n
data: {"type":"status","data":{"phase":"complete","message":"鸿蒙工程生成完成","progress":100}}\n\n
```

- `phase` 枚举：`analyzing` | `generating` | `validating` | `complete` | `failed`
- `progress` 可选，0-100

#### 事件 4：log（构建/校验日志）

```
data: {"type":"log","data":{"level":"info","message":"工程结构校验通过"}}\n\n
data: {"type":"log","data":{"level":"error","message":"[ERROR] Missing module.json5"}}\n\n
```

- `level` 枚举：`info` | `warn` | `error`

#### 事件 5：error（致命错误）

```
data: {"type":"error","data":{"message":"生成失败：模型调用超时","retryable":true}}\n\n
```

### 3.3 Remix 适配层设计

适配层位于 `app/routes/api.chat.ts`，核心职责是**格式翻译**：

| 后端 Agent 事件 | 翻译为 AI SDK 格式 | 前端处理方 |
|----------------|-------------------|----------|
| `thinking` | `0:"文本内容"\n`（text token） | `useChat` → 聊天区流式显示 |
| `file`（首个） | `0:"<boltArtifact title=\"鸿蒙工程\" type=\"bundled\">"\n` + `0:"<boltAction type=\"file\" filePath=\"...\">内容</boltAction>"\n` | `MessageParser` → 打开工作台 → 文件树 |
| `file`（后续） | `0:"<boltAction type=\"file\" filePath=\"...\">内容</boltAction>"\n` | `MessageParser` → 追加文件 |
| `status`（complete） | 关闭 `</boltArtifact>` + 完成文本 | `MessageParser` → artifact 关闭 |
| `status`（其他） | `2:[{"type":"progress",...}]\n`（data annotation） | 前端进度组件 |
| `log` | `2:[{"type":"log",...}]\n`（data annotation） | 终端日志组件 |
| `error` | `3:"错误信息"\n`（error） | `useChat.onError` |

**AI SDK Data Stream 格式说明**：

```
0:"文本内容"\n     → text token（聊天区显示）
2:[{json}]\n      → data annotation（结构化数据）
3:"错误信息"\n     → error
8:[{json}]\n      → message annotation
```

### 3.4 系统提示词归属

**已决策**：系统提示词完全由后端 Agent Harness 管理。

当前 bolt.diy 中存在的提示词层（以下全部移除）：

| 文件 | 内容 | 处理 |
|------|------|------|
| `app/lib/common/prompts/prompts.ts` | ~715 行系统提示词（WebContainer 约束、boltArtifact 格式教学等） | 删除 |
| `app/lib/common/prompts/new-prompt.ts` | 精简版系统提示词 | 删除 |
| `app/lib/common/prompts/optimized.ts` | 实验版系统提示词 | 删除 |
| `app/lib/common/prompts/discuss-prompt.ts` | 讨论模式提示词 | 删除 |
| `app/lib/common/prompt-library.ts` | 提示词库管理 | 删除 |

同时移除用户消息中的 `[Model: xxx]\n\n[Provider: xxx]\n\n` 前缀包装（该机制用于在消息中编码模型选择信息，不再需要）。

**理由**：
- 后端 Agent 有完整的自有提示工程体系
- 本项目的 `<boltArtifact>` 格式由适配层在服务端拼接，不需要 LLM 知道这个格式
- 移除后简化了整个消息链路

### 3.5 联调 Checklist

以下供前后端联调时逐项验证：

```
基础连通
  □ 后端能接收 POST 请求并返回 SSE 流
  □ Remix 适配层能连通后端 SSE 流并逐事件读取
  □ 前端 useChat 能正常消费适配后的流

功能验证
  □ thinking 事件 → 聊天区流式显示文字（逐段出现）
  □ file 事件 → 右侧文件树出现对应文件
  □ 点击文件 → 编辑器显示文件内容
  □ status 事件 → 前端状态指示器更新
  □ log 事件 → 终端区显示日志
  □ 多个 file 事件 → 文件树完整展示鸿蒙工程目录结构

交互验证
  □ 用户点"停止" → 流中断，后端停止执行
  □ 后端出错 → error 事件 → 前端显示错误提示
  □ 长时间生成（>30s）→ 心跳保持连接不断
  □ 多轮对话 → session_id 正确传递

内容正确性
  □ 文件内容中的特殊字符（引号、换行、中文、ArkTS 语法）正确显示
  □ 文件路径层级正确（entry/src/main/ets/...）
  □ Diff 视图正常工作（多轮修改场景）
```

### 3.6 后端对接注意事项

1. **流式传输必须是真正的"流"**：每个事件生成后立即 flush，不要等全部生成完再返回。Python 后端使用 `StreamingResponse`（FastAPI）或 generator + flush。

2. **文件内容编码**：`content` 字段必须是合法 JSON 字符串，务必使用 `json.dumps()` 处理，不要手动拼接。

3. **文件路径约定**：从工程根目录开始的相对路径，使用 `/` 分隔符，不以 `/` 开头。

4. **心跳保活**：长时间无输出时（>15 秒），发送 SSE 注释行 `: heartbeat\n\n` 防止连接断开。

5. **取消机制**：前端中断时 HTTP 连接会断开，后端应检测并停止执行。

6. **大文件处理**：单条 SSE 事件不宜超过 64KB。二进制资源建议不通过 SSE 传输。

7. **错误处理**：异常时发送 `error` 事件而非直接断开连接，便于前端展示友好提示。

8. **会话管理**：`session_id` 由前端在 URL 中维护（`/chat/:id`），后端可据此做上下文关联。

#### Python FastAPI 后端示例

```python
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
import json

app = FastAPI()

@app.post("/api/v1/generate")
async def generate(request: dict):
    async def event_stream():
        prompt = request.get("prompt", "")
        session_id = request.get("session_id", "")
        
        # 状态：分析中
        yield f'data: {json.dumps({"type":"status","data":{"phase":"analyzing","message":"正在分析需求"}})}\n\n'
        
        # 思考过程（流式）
        async for thought in agent.think(prompt):
            yield f'data: {json.dumps({"type":"thinking","data":{"content": thought}})}\n\n'
        
        # 状态：生成中
        yield f'data: {json.dumps({"type":"status","data":{"phase":"generating","message":"正在生成代码","progress":30}})}\n\n'
        
        # 文件生成（逐个）
        async for file in agent.generate_files():
            yield f'data: {json.dumps({"type":"file","data":{"path": file.path, "content": file.content}})}\n\n'
        
        # 状态：校验中
        yield f'data: {json.dumps({"type":"status","data":{"phase":"validating","message":"正在校验工程"}})}\n\n'
        
        # 校验日志
        for log in agent.validate():
            yield f'data: {json.dumps({"type":"log","data":{"level": log.level, "message": log.message}})}\n\n'
        
        # 状态：完成
        yield f'data: {json.dumps({"type":"status","data":{"phase":"complete","message":"生成完成","progress":100}})}\n\n'
    
    return StreamingResponse(event_stream(), media_type="text/event-stream")
```

---

## 4. 模块改造清单

### 4.1 保留复用的模块

以下模块无需修改或仅需微调即可直接使用：

| 模块 | 关键文件 | 说明 |
|------|---------|------|
| 对话框 UI | `BaseChat.tsx`, `ChatBox.tsx`, `Messages.client.tsx` | 对话输入、消息列表、布局 |
| 用户/助手消息 | `UserMessage.tsx`, `AssistantMessage.tsx` | 消息渲染 |
| Markdown 渲染 | `Markdown.tsx` | 聊天内容渲染 |
| 对话历史 | `useChatHistory.ts`, `chats.ts`, `db.ts` | IndexedDB 持久化 |
| 消息解析器 | `useMessageParser.ts`, `message-parser.ts`, `enhanced-message-parser.ts` | 解析 `<boltArtifact>` 标签 |
| 工作台骨架 | `Workbench.client.tsx` | Code/Diff/Preview 三视图切换 |
| 文件树 | `FileTree.tsx`, `FileBreadcrumb.tsx` | 文件目录展示 |
| 代码编辑器 | `CodeMirrorEditor.tsx`, `languages.ts`, `cm-theme.ts` | CodeMirror 6 |
| Diff 视图 | `DiffView.tsx`, `diff.ts` | 行级 diff + 语法高亮 |
| 终端组件 | `Terminal.tsx`, `TerminalTabs.tsx` | xterm.js 终端 |
| 编辑器面板 | `EditorPanel.tsx` | 文件树 + 编辑器布局 |
| Artifact 组件 | `Artifact.tsx` | 生成进度展示 |
| 侧栏/头部 | `sidebar/`, `header/` | UI 外壳 |
| 通用 UI | `ui/*`（Button, Dialog, Tabs, IconButton, Toast 等） | 基础组件 |
| 流式状态 | `streaming.ts` | 流式加载状态管理 |
| 聊天 Store | `chat.ts` | 聊天基础状态 |
| 样式体系 | UnoCSS + `uno.config.ts` + 自定义图标集合 | 全套保留 |

### 4.2 需要改造的模块

| 模块 | 关键文件 | 改造内容 | 状态 |
|------|---------|---------|------|
| **API 路由** | `app/routes/api.chat.ts` | 重写为 Mock SSE 流（含 AI SDK 结束信号），后续对接真实后端 | ✅ Mock 完成 |
| **Chat 客户端** | `Chat.client.tsx` | 去掉 `[Model:][Provider:]` 前缀、去掉模型选择相关逻辑、简化 `sendMessage` | ✅ 完成 |
| **FilesStore** | `app/lib/stores/files.ts` | 移除 WebContainer 依赖，改为纯内存 FileMap 操作 | ✅ 完成 |
| **WorkbenchStore** | `app/lib/stores/workbench.ts` | `_runAction` 使用 WORK_DIR 直接拼路径，不再 await webcontainer | ✅ 完成 |
| **ActionRunner** | `app/lib/runtime/action-runner.ts` | 文件/构建操作改为 no-op，shell 验证简化 | ✅ 完成 |
| **TerminalStore** | `app/lib/stores/terminal.ts` | 改为接收后端推送的日志数据，不再连接 WebContainer shell | 待实施 |
| **Preview 组件** | `app/components/workbench/Preview.tsx` | 显示 HarmonyOS 占位 UI，后续接入模拟器 | ✅ 占位完成 |
| **设置面板** | `app/components/@settings/` | 大幅精简，仅保留基础设置 | ✅ 完成 |

### 4.3 需要删除的模块

| 模块 | 文件/目录 | 理由 |
|------|----------|------|
| LLM Provider 体系 | `app/lib/modules/llm/providers/*`（22 个文件） | 不再直接调用 LLM |
| LLM Manager | `app/lib/modules/llm/manager.ts`, `base-provider.ts` | 同上 |
| 系统提示词 | `app/lib/common/prompts/*`（4 个文件） | 由后端管理 |
| 提示词库 | `app/lib/common/prompt-library.ts` | 同上 |
| 服务端 LLM 工具 | `app/lib/.server/llm/*` | `stream-text.ts`, `switchable-stream.ts`, `create-summary.ts`, `select-context.ts`, `stream-recovery.ts` 等 |
| WebContainer | `app/lib/webcontainer/` | 鸿蒙工程不在浏览器沙箱运行 |
| 部署功能 | `app/components/deploy/*`, 相关 API 路由 | Vercel/Netlify/GitHub Pages 不适用 |
| Supabase 集成 | 相关组件和路由 | 不适用 |
| MCP 集成 | `app/lib/services/mcpService.ts`, 相关路由 | 不适用 |
| GitHub/GitLab | 相关组件、路由、服务 | 不适用 |
| 大量 API 路由 | `api.vercel-*`, `api.netlify-*`, `api.supabase*`, `api.github-*`, `api.gitlab-*`, `api.mcp-*`, `api.models*`, `api.enhancer`, `api.llmcall` 等 | 功能不适用 |
| Prompt 增强 | `usePromptEnhancer` 相关 | 不再需要客户端增强 |
| Starter Templates | `selectStarterTemplate.ts`, `getTemplates` | 不再需要 Web 项目模板 |

---

## 5. 预览方案探讨

> **当前决策**：暂不实现实时预览，优先完成核心对接。以下方案作为后续迭代参考。

### 5.1 方案 A：本地模拟器落盘（推荐首选）

```
Web App 接收文件 → Remix 服务端 fs.writeFile 写磁盘 → 触发 hvigorw 编译 → hdc install 到模拟器
```

- 优点：实现简单，效果真实
- 缺点：需要本机部署 DevEco 环境
- 延迟：编译时间取决于工程大小
- 适合：开发机演示

### 5.2 方案 B：noVNC 远程模拟器（可嵌入 Web App）

```
模拟器机器运行 VNC Server + websockify → 浏览器通过 noVNC 查看/操控模拟器画面
```

- 优点：一个浏览器窗口内完成全部操作，Demo 效果惊艳
- 缺点：需要部署 VNC 基础设施
- 延迟：同机 <10ms，局域网 20-50ms
- 适合：正式展示

### 5.3 方案 C：后端截图流

```
后端编译运行 → 模拟器截图 → SSE 推送截图 URL → 前端展示
```

- 优点：前端极简，只展示图片
- 缺点：不可交互
- 适合：快速出效果

### 5.4 方案对比

| 维度 | 本地落盘 | noVNC | 截图流 |
|------|---------|-------|-------|
| 实现难度 | 低 | 中 | 低 |
| 可交互性 | 是（切换窗口） | 是（嵌入网页） | 否 |
| Demo 效果 | 好 | 极好 | 一般 |
| 基础设施 | DevEco 本机 | VNC + websockify | 后端模拟器 |
| 建议优先级 | P1 | P2 | P3 |

---

## 6. 实施路线图

### Phase 1 — 框架搭建与核心对接（第 1 周）

| 天数 | 任务 | 产出 | 状态 |
|------|------|------|------|
| Day 1 | 项目瘦身：删除不需要的模块（LLM Provider、部署、Supabase/MCP 等约 90 个文件） | 精简后的代码库 | ✅ 完成 (04-02) |
| Day 1 | 重写 `api.chat.ts` 为 Mock SSE 流（含鸿蒙文件 artifact） | Mock 对话端点 | ✅ 完成 (04-02) |
| Day 1 | 简化 `Chat.client.tsx`：去掉模型选择、消息前缀 | 纯净的用户输入链路 | ✅ 完成 (04-02) |
| Day 2 | `FilesStore` 去 WebContainer 化：纯内存 FileMap | 文件树正常展示后端返回的文件 | ✅ 完成 (04-03) |
| Day 2 | `WorkbenchStore._runAction` / `ActionRunner` 脱钩 WebContainer | 工作台正常运行 | ✅ 完成 (04-03) |
| Day 2 | Mock API 补充 AI SDK 流结束信号（`e:` / `d:` 事件） | `useChat` 正确完成 | ✅ 完成 (04-03) |
| Day 2 | Preview 面板替换为 HarmonyOS 占位符 | 品牌化占位 UI | ✅ 完成 (04-03) |
| Day 3-5 | 端到端验证、UI 微调、准备对接真实后端 | 可交互的完整 Mock 流程 | 进行中 |

### Phase 2 — 文件系统与 UI 适配（第 2 周）

| 天数 | 任务 | 产出 |
|------|------|------|
| Day 6-7 | 终端组件改为日志展示 | 后端日志正常显示 |
| Day 8 | UI 品牌化：更换 Logo、调整配色（鸿蒙风格）、欢迎页改造 | 有辨识度的 UI |

### Phase 3 — 打磨与 Demo 准备（第 3 周）

| 天数 | 任务 | 产出 |
|------|------|------|
| Day 11-12 | 端到端联调；Mock Server 开发（模拟后端流） | 完整流程跑通 |
| Day 13 | 状态进度条优化；错误处理完善 | 交互体验提升 |
| Day 14 | 准备 2-3 个 Demo 场景 | 演示脚本就绪 |
| Day 15 | Buffer / 最终打磨 | 可展示的 Demo |

---

## 7. 风险评估与应对

| 风险 | 概率 | 影响 | 应对策略 |
|------|------|------|---------|
| 后端 Agent 进度滞后，无法联调 | 中 | 高 | 开发 Mock SSE Server，前端独立推进 |
| `useChat` Hook 与自定义流格式不兼容 | 低 | 高 | 已验证 AI SDK Data Stream 格式可以手动构造；备选方案：自定义 SSE Hook |
| `FilesStore` 去 WebContainer 牵连范围大 | 中 | 中 | 逐步剥离，先做最小可用，再完善 |
| 鸿蒙文件语法高亮不支持 | 低 | 低 | CodeMirror 支持 TypeScript 高亮，ArkTS 语法接近 TS，基本可用 |
| 2-3 周时间不够 | 中 | 高 | 优先保证核心链路（对话 → 流式 → 文件树），其他功能降级 |

---

## 8. 决策日志与讨论记录

### 2025-04-02 — 初始架构讨论

**参与方**：前端团队

**讨论要点**：

1. **确认基线项目**：选定 bolt.diy 作为改造基础，核心复用其对话 UI、流式显示、文件树、编辑器、Diff 等组件。

2. **确认架构方案**：Remix 适配层做格式翻译，浏览器端 UI 逻辑尽量不动。后端 Agent 返回结构化 SSE 事件，适配层翻译为 `<boltArtifact>` 格式。

3. **确认系统提示词归属**：全部由后端 Agent 管理。本项目移除所有 ~715 行系统提示词及相关模块。前端不注入任何提示词，也不做用户消息的包装/前缀。

4. **确认预览方案暂缓**：优先完成核心对接链路。预览方案（本地模拟器 / noVNC / 截图流）作为后续迭代内容。

5. **确认 SSE 协议**：定义 5 种事件类型（thinking、file、status、log、error），后端按此规范输出。

6. **确认 Remix 服务端定位**：
   - 浏览器 ↔ Remix 之间基本不改动（保留 `useChat` + SSE）
   - 只重写 `api.chat.ts` 一个核心路由文件
   - 其余删除的都是不再需要的服务端模块

**后续行动**：
- [x] 将 SSE 协议规范同步给后端团队
- [x] 开始 Phase 1 项目瘦身
- [x] 搭建 Mock SSE Server 支持独立开发

### 2026-04-02 — Day 1 项目瘦身

完成 6 层渐进式瘦身，删除约 90 个文件（~15,000 行），包括 LLM Provider 体系、部署功能、Supabase/MCP/GitHub/GitLab 集成。使用桩替换策略保证编译始终通过。详见 WEEK1-REPORT.md §1。

### 2026-04-03 — Day 2 WebContainer 脱钩

**决策**：完全移除 WebContainer 运行时依赖，FilesStore 改为纯内存文件系统。

**技术要点**：
- WebContainer 的 `webcontainer` 导出（never-resolving Promise）是 spinner 永转和文件树为空的根因
- FilesStore 所有方法改为直接操作 nanostores Map，不再依赖 `webcontainer.fs`
- WorkbenchStore._runAction 使用常量 `WORK_DIR` 拼接路径
- ActionRunner 文件/构建操作改为 no-op（日志级跳过）
- Mock API 补充 AI SDK v4 协议要求的 `e:` 和 `d:` 终止事件
- Preview 面板改为 HarmonyOS 品牌化占位符

详见 WEEK1-REPORT.md §2。

### 2026-04-03 — Day 2 文件树修复 & 编辑器只读

**Bug 修复**：`_runAction` 中首次处理文件时，由于 ActionRunner 已改为 no-op 且 editorStore 中无文档条目，导致文件内容从未写入 filesStore → 文件树始终为空。修复方案：在 `!doc` 分支中主动调用 `filesStore.createFile` + 手动注册 editorStore 文档。

**决策：编辑器只读**：Demo 阶段没有真实编译运行环境（无 WebContainer、无 HarmonyOS 工具链），用户修改代码无法生效。将 CodeMirror 编辑器设为只读模式，避免演示时的困惑。后续对接真实后端后可按需开放编辑。

详见 WEEK1-REPORT.md §3。

---

*本文档将随项目推进持续更新。每次重要讨论和决策变更请记录在第 8 章。*
