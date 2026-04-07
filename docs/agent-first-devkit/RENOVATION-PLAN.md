# Agent-First-App-DevKit 改造工程计划书

> **项目代号**：Agent-First-App-DevKit  
> **基线项目**：bolt.diy (开源 AI 驱动全栈开发工具)  
> **目标**：基于 bolt.diy 快速改造，构建面向鸿蒙应用生成的 AI Agent 交互平台  
> **文档性质**：活文档，随项目推进持续更新  
> **最后更新**：2026-04-07

---

## 目录

- [1. 项目概述](#1-项目概述)
- [2. 架构设计](#2-架构设计)
- [3. 前后端对接方案](#3-前后端对接方案)
  - [3.1 通信协议设计](#31-通信协议设计)
  - [3.2 第一段：浏览器 → Remix 适配层](#32-第一段浏览器--remix-适配层)
  - [3.3 第二段：Remix 适配层 → 后端 Agent API](#33-第二段remix-适配层--后端-agent-api)
  - [3.4 Remix 适配层翻译逻辑](#34-remix-适配层翻译逻辑)
  - [3.5 浏览器端处理管线与视觉效果](#35-浏览器端处理管线与视觉效果)
  - [3.6 系统提示词归属](#36-系统提示词归属)
  - [3.7 联调 Checklist](#37-联调-checklist)
  - [3.8 后端对接注意事项](#38-后端对接注意事项)
  - [3.9 对接真实后端的修改清单](#39-对接真实后端的修改清单)
  - [3.10 UI 组件与底层状态变化对应表](#310-ui-组件与底层状态变化对应表)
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

整体通信链路分为**两段**：

```
┌──────────┐     POST /api/chat     ┌──────────────────┐     POST /api/v1/generate     ┌──────────────┐
│  浏览器   │  ─────────────────▶   │  Remix 适配层     │  ────────────────────────▶   │  后端 Agent   │
│ (useChat) │  ◀─ AI SDK 数据流 ──  │  api.chat.ts      │  ◀──── SSE 事件流 ────────   │  Harness      │
└──────────┘                        └──────────────────┘                                └──────────────┘
    第一段：AI SDK 数据流协议                                第二段：自定义 SSE 协议
    （浏览器自动处理，无需后端关心）                           （后端需要实现的接口）
```

- **第一段**（浏览器 ↔ Remix）：使用 Vercel AI SDK Data Stream 协议，由 `useChat` hook 自动处理，前端代码无需任何修改
- **第二段**（Remix ↔ 后端）：使用自定义的 SSE 事件协议，后端按本文档规范输出
- **Remix 适配层**：负责在两种协议之间做翻译

### 3.2 第一段：浏览器 → Remix 适配层

#### 3.2.1 请求体结构

`useChat` hook 自动构造请求，开发者无需手动拼装。请求格式如下：

```
POST /api/chat
Content-Type: application/json
```

```json
{
  "messages": [
    { "role": "user", "content": "帮我做一个带计数器的鸿蒙App", "id": "1743609600000", "createdAt": "2026-04-02T12:00:00.000Z" },
    { "role": "assistant", "content": "正在分析...<boltArtifact>...</boltArtifact>\n\n✅ 生成完成", "id": "msg_xxx" },
    { "role": "user", "content": "把按钮颜色改成红色", "id": "1743609610000" }
  ],
  "files": {
    "/home/project/entry/src/main/module.json5": { "type": "file", "content": "{...}", "isBinary": false },
    "/home/project/entry/src/main/ets/pages/Index.ets": { "type": "file", "content": "@Entry...", "isBinary": false }
  },
  "chatMode": "build"
}
```

#### 3.2.2 各字段详解

| 字段 | 类型 | 维护方 | 详细说明 |
|------|------|--------|---------|
| `messages` | `Array<{role, content, id, createdAt, parts?}>` | `useChat` 自动维护 | 完整的对话历史数组。每次用户发消息调用 `append()` 追加 user 消息；每次收到响应流后自动拼出 assistant 消息。**assistant 消息的 `content` 包含所有原始内容**，包括思考文字、`<boltArtifact>` XML 标签、完成文字等——即所有 `0:` text token 的拼接结果 |
| `files` | `Record<string, FileEntry>` | `workbenchStore.files` | 当前内存文件系统的**实时完整快照**。key 为完整路径（含 `/home/project/` 前缀），value 包含 `type`（`"file"` 或 `"folder"`）、`content`（文件内容字符串）、`isBinary` 等字段。首轮对话时为 `{}`（空对象），后续轮次包含已生成的所有文件 |
| `chatMode` | `"build" \| "discuss"` | 用户点击 Discuss 按钮切换 | 交互模式。`"build"`（默认）表示需要生成/修改代码；`"discuss"` 表示纯讨论，不需要生成文件。后端可据此决定是否执行代码生成流程 |

**`messages` 数组的详细维护机制**：

1. 用户输入文字并发送 → `append({ role: 'user', content: '用户文本' })` → 追加到 `messages` 末尾
2. `useChat` 自动发起 POST 请求（携带完整 `messages` 数组 + `body` 扩展字段）
3. 收到响应流后，`useChat` **自动**创建一条 `{ role: 'assistant', content: '' }` 消息
4. 每收到一个 `0:"文本片段"` token → 将引号内字符串**追加**到该 assistant 消息的 `content`
5. 所有 `0:` token 按顺序拼接 → 形成最终的 `content`（包含思考文字 + `<boltArtifact>` 标签 + 完成文字）
6. 收到 `e:` + `d:` 终止信号 → `isLoading` 变为 `false`，流结束
7. 对话持久化到 IndexedDB

**重要**：`2:`（data annotation）、`3:`（error）、`8:`（message annotation）前缀的数据**不会**进入 `messages[].content`，它们走独立通道（分别进入 `useChat` 返回的 `data` 字段、`onError` 回调、`message.annotations`）。

**`files` 字段的详细维护机制**：

1. 初始为空 `{}`
2. `MessageParser` 解析到 `<boltAction type="file" filePath="...">` → 触发 `onActionClose` 回调
3. 回调调用 `workbenchStore.runAction()` → `_runAction()` → `filesStore.createFile(fullPath, content)`
4. `filesStore.files`（nanostores Map）中插入新条目 `{ type: 'file', content: '...', isBinary: false }`
5. `Chat.client.tsx` 通过 `useStore(workbenchStore.files)` 订阅变化，自动获取最新快照
6. 下次请求时，`useChat` 自动将 `body.files`（即最新的 `workbenchStore.files`）随请求发出

#### 3.2.3 首轮 vs 多轮请求体示例

**首轮**（用户第一次发送消息）：

```json
{
  "messages": [
    { "role": "user", "content": "帮我做一个带计数器的鸿蒙App", "id": "1743609600000" }
  ],
  "files": {},
  "chatMode": "build"
}
```

- `messages` 只有一条 user 消息
- `files` 为空，因为还未生成过任何文件

**第二轮**（用户说"把按钮颜色改成红色"）：

```json
{
  "messages": [
    { "role": "user", "content": "帮我做一个带计数器的鸿蒙App", "id": "1743609600000" },
    { "role": "assistant", "content": "正在分析...（很长的内容，含 <boltArtifact>...</boltArtifact> 标签）...\n\n✅ 生成完成", "id": "msg_xxx" },
    { "role": "user", "content": "把按钮颜色改成红色", "id": "1743609610000" }
  ],
  "files": {
    "/home/project/entry/src/main/module.json5": { "type": "file", "content": "{\n  \"module\": {...}\n}", "isBinary": false },
    "/home/project/entry/src/main/ets/pages/Index.ets": { "type": "file", "content": "@Entry\n@Component\n...", "isBinary": false },
    "/home/project/oh-package.json5": { "type": "file", "content": "...", "isBinary": false }
  },
  "chatMode": "build"
}
```

- `messages` 包含完整对话历史（user-assistant-user 交替）
- `files` 包含第一轮生成的所有文件（完整路径 + 完整内容）

### 3.3 第二段：Remix 适配层 → 后端 Agent API

#### 3.3.1 请求体构造逻辑

适配层从第一段请求中提取信息，重新构造后端需要的格式。

```
POST /api/v1/generate
Content-Type: application/json
```

```json
{
  "session_id": "abc123",
  "prompt": "把按钮颜色改成红色",
  "mode": "build",
  "context": {
    "existing_files": {
      "entry/src/main/module.json5": "{\n  \"module\": {...}\n}",
      "entry/src/main/ets/pages/Index.ets": "@Entry\n@Component\n..."
    },
    "history": [
      { "role": "user", "content": "帮我做一个带计数器的鸿蒙App" },
      { "role": "assistant", "content": "（精简摘要）" }
    ]
  }
}
```

**各字段的构造方式**：

| 后端字段 | 从何处提取 | 构造逻辑 |
|---------|----------|---------|
| `session_id` | 前端 URL 中的 chat ID（由 `chatId.get()` 获取） | 直接使用，格式为数字 ID 或 UUID |
| `prompt` | `messages` 数组 | 取**最后一条 `role === 'user'`** 的 `content`，即当前轮用户的实际输入 |
| `mode` | `chatMode` 字段 | 直接传递 `"build"` 或 `"discuss"` |
| `context.existing_files` | `files` 对象 | 遍历所有文件条目，去掉 key 中的 `/home/project/` 路径前缀，value 只取 `content` 字符串 |
| `context.history` | `messages` 数组 | 取除最后一条 user 消息外的所有历史消息。可选精简 assistant 消息（去掉 `<boltArtifact>` XML 部分，只保留思考文字摘要）。如果后端自行维护 session 上下文，此字段可传空数组 |

**适配层伪代码**：

```typescript
const { messages, files, chatMode } = await request.json();

const lastUserMsg = messages.filter(m => m.role === 'user').pop();
const prompt = lastUserMsg?.content || '';

const existingFiles: Record<string, string> = {};
for (const [fullPath, entry] of Object.entries(files)) {
  if (entry.type === 'file') {
    const relativePath = fullPath.replace('/home/project/', '');
    existingFiles[relativePath] = entry.content;
  }
}

const history = messages.slice(0, -1).map(m => ({
  role: m.role,
  content: m.role === 'assistant'
    ? m.content.replace(/<boltArtifact[\s\S]*?<\/boltArtifact>/g, '[代码工程]')
    : m.content,
}));

const backendPayload = {
  session_id: getChatIdFromUrl(request),
  prompt,
  mode: chatMode,
  context: { existing_files: existingFiles, history },
};
```

#### 3.3.2 后端 API 请求体字段说明（供后端开发参考）

| 字段 | 类型 | 必须 | 说明 | 示例 |
|------|------|------|------|------|
| `session_id` | `string` | 是 | 会话唯一标识。用于关联多轮对话上下文。由前端 URL 生成，格式为 UUID 或自增数字。后端应用此 ID 查找/保存历史上下文 | `"a1b2c3d4"` |
| `prompt` | `string` | 是 | 当前轮用户的自然语言输入（纯文本）。适配层已从对话历史中提取最后一条 user 消息，去除了所有内部标记 | `"帮我做一个带底部导航栏的鸿蒙App"` |
| `mode` | `string` | 否 | 交互模式。`"build"` 要求生成/修改代码；`"discuss"` 只需文字回答不生成文件。默认 `"build"` | `"build"` |
| `context.existing_files` | `Record<string, string>` | 否 | 当前已有的文件快照。key 为相对路径（如 `entry/src/main/ets/pages/Index.ets`），value 为文件内容字符串。多轮修改场景下，后端可据此做增量修改而非全量重新生成 | `{"pages/Index.ets": "@Entry\n..."}` |
| `context.history` | `Array<{role, content}>` | 否 | 精简的对话历史摘要。适配层可只传最近 N 轮。如果后端自己维护了 session 历史，此字段可忽略 | `[{"role":"user","content":"做个计数器"}]` |

#### 3.3.3 响应格式：SSE 事件流

```
Content-Type: text/event-stream
```

后端须返回以下 **5 种事件类型**，每个事件格式为标准 SSE：

```
data: {"type":"xxx","data":{...}}\n\n
```

---

#### 事件 1：`thinking`（思考过程）

```
data: {"type":"thinking","data":{"content":"正在分析用户需求..."}}\n\n
data: {"type":"thinking","data":{"content":"确定使用ArkUI声明式开发范式..."}}\n\n
```

| 属性 | 类型 | 说明 |
|------|------|------|
| `content` | `string` | **增量**文本片段（不是累积全文），会被直接追加显示在聊天气泡中 |

**何时发送**：Agent 在**思考/规划阶段**（在产出实际文件之前）。每产生一段思考文字就发一条。

**发送频率**：每次发一小段（1-3 句话），不要攒很长一段再发，否则失去流式感。

**可选性**：可选但强烈建议。如果不发，用户看到的效果是直接开始出文件，缺少"思考中"的过渡展示。

**典型顺序**：在 `status(analyzing)` 之后、第一个 `file` 之前。

**content 格式**：纯文本，支持 `\n` 换行。**不要包含 HTML/XML 标签**，前端会把内容当 Markdown 渲染。末尾建议加 `\n\n` 以产生段落分隔。

---

#### 事件 2：`file`（生成的文件）— 核心事件

```
data: {"type":"file","data":{"path":"entry/src/main/ets/pages/Index.ets","content":"@Entry\n@Component\nstruct Index {\n  build() {\n    Column() {\n      Text('Hello HarmonyOS')\n        .fontSize(50)\n    }\n  }\n}\n"}}\n\n
```

| 属性 | 类型 | 说明 |
|------|------|------|
| `path` | `string` | 文件相对路径，从工程根目录算起，使用 `/` 分隔符，**不以 `/` 开头** |
| `content` | `string` | 文件**完整**内容。必须经过 `json.dumps()` 处理 |

**何时发送**：**每生成一个完整文件就发一条**。适配层会将第一个 file 事件翻译为打开 `<boltArtifact>` + 首个 `<boltAction>`，后续 file 事件翻译为追加 `<boltAction>`。

**发送频率**：一个文件一条事件。典型鸿蒙工程约 5-20 个文件。

**可选性**：`build` 模式下必须有，否则前端没有文件可展示。

**content 必须是完整文件内容**：不支持增量/diff 片段。多轮修改场景也要发整个文件的完整最新内容。

**路径格式要求**：

```
entry/src/main/module.json5              ✅ 正确
entry/src/main/ets/pages/Index.ets       ✅ 正确
/entry/src/main/ets/pages/Index.ets      ❌ 不要以 / 开头
D:\project\entry\src\main\module.json5   ❌ 不要用绝对路径或反斜杠
```

**编码注意**：`content` 必须用 `json.dumps()` 编码，手动拼接字符串极易出错：

```python
import json
content = '@Entry\n@Component\nstruct Index {\n  build() {\n    Text("Hello")\n  }\n}'
event = json.dumps({"type": "file", "data": {"path": "pages/Index.ets", "content": content}})
yield f"data: {event}\n\n"
```

---

#### 事件 3：`status`（状态变化）

```
data: {"type":"status","data":{"phase":"analyzing","message":"正在分析需求","progress":10}}\n\n
```

| 属性 | 类型 | 说明 |
|------|------|------|
| `phase` | `string` | 阶段枚举，见下方 |
| `message` | `string` | 人类可读的状态文字 |
| `progress` | `number?` | 可选，0-100，用于进度条 |

**phase 枚举及推荐使用顺序**：

| phase | 含义 | 何时发送 |
|-------|------|---------|
| `analyzing` | 分析需求 | 收到请求后立即发送（让用户知道后端已开始处理） |
| `generating` | 生成代码 | 发完 thinking、准备开始输出文件之前 |
| `validating` | 校验工程 | 所有文件发送完毕、开始校验时 |
| `complete` | 成功完成 | **必须在最后发送**，适配层据此关闭 artifact + 发终止信号 |
| `failed` | 生成失败 | 异常时替代 `complete` 发送 |

**可选性**：建议至少发送 `analyzing`（开始）和 `complete`/`failed`（结束），中间阶段可选。

**`complete` 是重要信号**：适配层收到 `phase: "complete"` 时会关闭 `</boltArtifact>` 标签并发送 AI SDK 结束信号（`e:` + `d:`），前端据此切换加载状态。

---

#### 事件 4：`log`（构建/校验日志，可选）

```
data: {"type":"log","data":{"level":"info","message":"工程结构校验通过"}}\n\n
```

| 属性 | 类型 | 说明 |
|------|------|------|
| `level` | `string` | `"info"` / `"warn"` / `"error"` |
| `message` | `string` | 日志内容 |

**何时发送**：在 `validating` 阶段输出校验详情。完全可选，不发不影响核心流程。

---

#### 事件 5：`error`（致命错误）

```
data: {"type":"error","data":{"message":"生成失败：模型调用超时","retryable":true}}\n\n
```

| 属性 | 类型 | 说明 |
|------|------|------|
| `message` | `string` | 错误信息（对用户可见） |
| `retryable` | `boolean?` | 可选，是否可重试 |

**何时发送**：出现不可恢复异常时，作为**最后一条事件**发送，然后关闭连接。

**与 `status(failed)` 的区别**：`error` 表示意外异常（模型超时、服务崩溃）；`status(failed)` 表示业务层面的失败（如校验不通过但过程正常结束）。

**重要**：出错时一定要发这个事件再关闭连接，不要直接断开——前端需要它来展示友好的错误提示。

---

#### 3.3.4 完整事件序列示例

```
data: {"type":"status","data":{"phase":"analyzing","message":"正在分析需求","progress":5}}\n\n
data: {"type":"thinking","data":{"content":"正在分析您的需求：「做一个带计数器的鸿蒙App」...\n\n"}}\n\n
data: {"type":"thinking","data":{"content":"确定技术方案：使用 ArkUI 声明式开发范式，ArkTS 语言\n\n"}}\n\n
data: {"type":"status","data":{"phase":"generating","message":"正在生成代码","progress":30}}\n\n
data: {"type":"file","data":{"path":"entry/src/main/module.json5","content":"{\n  \"module\": {...}\n}"}}\n\n
data: {"type":"file","data":{"path":"entry/src/main/ets/pages/Index.ets","content":"@Entry\n@Component\n..."}}\n\n
data: {"type":"file","data":{"path":"oh-package.json5","content":"{\n  ...}"}}\n\n
data: {"type":"status","data":{"phase":"validating","message":"正在校验工程","progress":80}}\n\n
data: {"type":"log","data":{"level":"info","message":"工程结构校验通过"}}\n\n
data: {"type":"log","data":{"level":"info","message":"模块依赖检查通过"}}\n\n
data: {"type":"status","data":{"phase":"complete","message":"生成完成","progress":100}}\n\n
```

### 3.4 Remix 适配层翻译逻辑

适配层位于 `app/routes/api.chat.ts`，核心职责是**协议翻译**：读取后端 SSE 事件 → 翻译为 AI SDK Data Stream 格式 → 回写给浏览器。

**当前状态**：翻译层尚未实现。当前 `api.chat.ts` 是一个 Mock，直接硬编码输出 AI SDK 格式的假数据，跳过了"接收后端事件 → 翻译"这一步。对接真实后端时需要**重写这一个文件**（约 100-150 行）。

#### 3.4.1 翻译规则表

| 后端 Agent 事件 | 翻译为 AI SDK 格式 | 前端处理方 |
|----------------|-------------------|----------|
| `thinking` | `0:${JSON.stringify(content)}\n` | `useChat` 自动追加到 assistant 消息 `content` → 聊天区流式显示 |
| `file`（首个） | `0:${JSON.stringify('<boltArtifact title="鸿蒙工程" type="bundled">')}\n` + `0:${JSON.stringify('<boltAction type="file" filePath="...">内容</boltAction>')}\n` | `MessageParser` → 打开工作台 → 文件树 |
| `file`（后续） | `0:${JSON.stringify('<boltAction type="file" filePath="...">内容</boltAction>')}\n` | `MessageParser` → 追加文件 |
| `status(complete)` | `0:${JSON.stringify('</boltArtifact>')}\n` + `0:${JSON.stringify('✅ 生成完成')}\n` + `e:{...}\n` + `d:{...}\n` | `MessageParser` 关闭 artifact；`useChat` 结束流 |
| `status`（其他） | `2:${JSON.stringify([{type:"progress",...}])}\n` | `ProgressCompilation` 进度组件 |
| `log` | `2:${JSON.stringify([{type:"log",...}])}\n` | 终端日志组件 |
| `error` | `3:${JSON.stringify(errorMessage)}\n` | `useChat.onError` → 错误提示 |

#### 3.4.2 AI SDK Data Stream 协议完整说明

这是 Vercel AI SDK v4 定义的逐行文本流协议。每行格式为 `前缀:内容\n`，前缀（冒号前的字符）决定数据类型：

| 前缀 | 名称 | 内容格式 | 用途 | 前端谁消费 |
|------|------|---------|------|-----------|
| `0:` | **Text Part** | `JSON.stringify(字符串)` | 文本 token，逐段追加到助手消息 `content` | `useChat` 自动追加到 `messages[last].content` |
| `2:` | **Data Annotation** | `JSON.stringify(数组)` | 结构化数据，不显示在聊天气泡 | `useChat.data` 字段，可被自定义组件读取 |
| `3:` | **Error** | `JSON.stringify(字符串)` | 错误信息 | `useChat.onError` 回调 |
| `8:` | **Message Annotation** | `JSON.stringify(数组)` | 附加到特定消息上的元数据 | `message.annotations` |
| `e:` | **Finish Step** | JSON 对象 | 标志一个生成步骤完成 | `useChat` 内部状态机 |
| `d:` | **Finish Message** | JSON 对象 | 标志整条消息完成，流即将关闭 | `useChat` 把 `isLoading` 设为 `false` |

**具体示例解读**：

```
0:"正在分析您的需求...\n\n"\n
```
- 前缀 `0:` → Text Part
- 冒号后 `"正在分析您的需求...\n\n"` → 是 `JSON.stringify()` 后的字符串
- 前端效果：`useChat` 将 `正在分析您的需求...\n\n` 追加到当前 assistant 消息的 `content`

```
e:{"finishReason":"stop","usage":{"promptTokens":0,"completionTokens":0},"isContinued":false}\n
d:{"finishReason":"stop","usage":{"promptTokens":0,"completionTokens":0}}\n
```
- `e:` → Finish Step，`useChat` 内部标记步骤完成
- `d:` → Finish Message，`useChat` 将 `isLoading` 设为 `false`，触发 `onFinish`
- **如果缺少 `e:` 和 `d:` 事件，前端的加载指示器会永远转圈！**

#### 3.4.3 翻译层实现伪代码

```typescript
export async function action({ request }: ActionFunctionArgs) {
  const { messages, files, chatMode } = await request.json();

  // 1. 构造后端请求体
  const prompt = messages.filter(m => m.role === 'user').pop()?.content || '';
  const existingFiles = {};
  for (const [path, entry] of Object.entries(files)) {
    if (entry.type === 'file') {
      existingFiles[path.replace('/home/project/', '')] = entry.content;
    }
  }

  // 2. 向后端发起请求
  const backendResponse = await fetch(process.env.AGENT_API_URL + '/api/v1/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      session_id: getChatId(request),
      prompt,
      mode: chatMode,
      context: { existing_files: existingFiles, history: buildHistory(messages) },
    }),
  });

  // 3. 逐事件读取后端 SSE → 翻译 → 输出
  const encoder = new TextEncoder();
  let isFirstFile = true;

  const stream = new ReadableStream({
    async start(controller) {
      const reader = backendResponse.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // 按 SSE 分隔符解析
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const part of parts) {
          if (!part.startsWith('data: ')) continue;
          const event = JSON.parse(part.slice(6));

          switch (event.type) {
            case 'thinking':
              controller.enqueue(encoder.encode(`0:${JSON.stringify(event.data.content)}\n`));
              break;
            case 'file':
              if (isFirstFile) {
                controller.enqueue(encoder.encode(
                  `0:${JSON.stringify('<boltArtifact title="鸿蒙工程" type="bundled">')}\n`
                ));
                isFirstFile = false;
              }
              const tag = `<boltAction type="file" filePath="${event.data.path}">${event.data.content}</boltAction>`;
              controller.enqueue(encoder.encode(`0:${JSON.stringify(tag)}\n`));
              break;
            case 'status':
              if (event.data.phase === 'complete' || event.data.phase === 'failed') {
                if (!isFirstFile) {
                  controller.enqueue(encoder.encode(`0:${JSON.stringify('</boltArtifact>')}\n`));
                }
                const msg = event.data.phase === 'complete'
                  ? '\n\n✅ 鸿蒙工程生成完成'
                  : '\n\n❌ 生成失败: ' + event.data.message;
                controller.enqueue(encoder.encode(`0:${JSON.stringify(msg)}\n`));
                controller.enqueue(encoder.encode(
                  `e:{"finishReason":"stop","usage":{"promptTokens":0,"completionTokens":0},"isContinued":false}\n`
                ));
                controller.enqueue(encoder.encode(
                  `d:{"finishReason":"stop","usage":{"promptTokens":0,"completionTokens":0}}\n`
                ));
              } else {
                controller.enqueue(encoder.encode(
                  `2:${JSON.stringify([{ type: 'progress', ...event.data }])}\n`
                ));
              }
              break;
            case 'log':
              controller.enqueue(encoder.encode(
                `2:${JSON.stringify([{ type: 'log', ...event.data }])}\n`
              ));
              break;
            case 'error':
              controller.enqueue(encoder.encode(`3:${JSON.stringify(event.data.message)}\n`));
              break;
          }
        }
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Connection': 'keep-alive',
      'Cache-Control': 'no-cache',
    },
  });
}
```

### 3.5 浏览器端处理管线与视觉效果

#### 3.5.1 数据处理管线

```
AI SDK 数据流（来自适配层）
    │
    ▼
useChat hook
    ├── 0: text token → 追加到 messages[last].content
    ├── 2: data annotation → 存入 useChat.data
    ├── 3: error → 触发 onError
    ├── 8: message annotation → 存入 message.annotations
    └── e: + d: → isLoading = false, 触发 onFinish
    │
    ▼
messages 数组更新 → React re-render
    │
    ▼
processSampledMessages（50ms 采样频率）
    │
    ▼
messageParser.parse(messageId, content)
    ├── 普通文字 → 直接输出为 HTML
    ├── 检测到 <boltArtifact> → onArtifactOpen → workbenchStore.addArtifact()
    │                                           → workbenchStore.showWorkbench = true（打开右侧面板）
    │                           标签被替换为 <div class="__boltArtifact__" data-artifact-id="...">
    ├── 检测到 <boltAction type="file"> → onActionOpen → workbenchStore.addAction()
    │                                   → onActionStream → workbenchStore.runAction(data, true)（流式更新编辑器）
    │                                   → onActionClose → workbenchStore.runAction(data, false)
    │                                     → filesStore.createFile()（写入内存文件系统）
    │                                     → editorStore.documents.setKey()（注册编辑器文档）
    └── 检测到 </boltArtifact> → onArtifactClose → artifact.closed = true
    │
    ▼
parsedMessages（XML 标签已替换为 HTML 占位符）
    │
    ▼
Markdown 渲染器
    ├── 普通文本 → Markdown 渲染
    └── 检测到 div.className === '__boltArtifact__'
        → 渲染为 <Artifact> React 组件（即聊天区中的 "Project Created" 卡片）
```

#### 3.5.2 各阶段视觉效果详解

**阶段 1：思考文字（thinking → `0:` text token）**

用户发送消息后，聊天区出现助手消息气泡，文字逐句流式出现（如打字机效果）：

```
┌──────────────────────────────────────────────┐
│  🤖 Assistant                                │
│                                              │
│  正在分析您的需求：「做一个带计数器的鸿蒙App」...   │
│  确定技术方案：使用 ArkUI 声明式开发范式...       │
│  规划工程结构：Entry Ability → 主页面 → 组件...   │
│  ▊ （光标闪烁，文字仍在流式输出）                │
└──────────────────────────────────────────────┘
```

这些文字被当作普通 Markdown 渲染，没有特殊样式。

**阶段 2：Artifact 卡片出现（第一个 file → `<boltArtifact>` 标签被解析）**

当 `<boltArtifact>` 被 MessageParser 检测到，聊天区文字下方出现一个 **圆角卡片组件**，同时右侧工作台面板自动滑出：

```
┌──────────────────────────────────────────────┐
│  🤖 Assistant                                │
│                                              │
│  正在分析...（前面的思考文字）                    │
│                                              │
│  ┌────────────────────────────────────────┐  │
│  │  Creating Project...                   │◀── 点击可 toggle 右侧工作台面板
│  │  ────────────────────────────────────  │  │
│  │  🔄 Creating initial files             │◀── 旋转的 spinner + 状态文字
│  │    ✅ Create entry/src/main/module.json5│◀── 每个文件一行，路径可点击
│  │    🔄 Create pages/Index.ets           │◀── 正在流式写入的文件
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

**阶段 3：文件逐个出现（后续 file 事件）**

每个 `<boltAction type="file">` 被解析时：
- Artifact 卡片内新增一行 "Create {文件路径}"
- 右侧文件树出现对应文件
- 右侧编辑器自动选中该文件，内容逐渐出现（流式追加）

**阶段 4：生成完成（`</boltArtifact>` + `e:` + `d:`）**

- Artifact 卡片标题变为 **"Project Created"**（绿色对勾）
- 状态行变为 **"✅ Initial files created"**（spinner 消失）
- 卡片下方出现完成文字："✅ 鸿蒙工程生成完成，共 N 个文件"
- 输入框恢复可用（`isLoading = false`）

**Data Annotation 的渲染（`2:` 前缀）**：

`2:` data annotation 不在聊天气泡中显示，而是在输入框上方的 `ProgressCompilation` 组件中渲染：
- `type: "progress"` → 显示进度信息
- `type: "log"` → 显示为日志条目

**Error 的渲染（`3:` 前缀）**：

触发 `useChat.onError` → 在聊天区底部弹出红色错误提示卡片。

### 3.6 系统提示词归属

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

### 3.7 联调 Checklist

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

### 3.8 后端对接注意事项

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

### 3.9 对接真实后端的修改清单

| 序号 | 修改点 | 文件 | 工作量 |
|------|--------|------|--------|
| 1 | 重写适配层（核心） | `app/routes/api.chat.ts` | ~100-150 行 |
| 2 | 添加后端 URL 环境变量 | `.env` + `api.chat.ts` 中读取 | ~3 行 |
| 3 | （可选）细化 `context` 字段提取 | `api.chat.ts` 中从 `files` 和 `messages` 构造 | ~20 行 |

前端其他组件**零改动**。这是选择"保留 `<boltArtifact>` + 适配层翻译"架构的核心收益——对接复杂度全部收敛在一个文件里。

### 3.10 UI 组件与底层状态变化对应表

下表列出前端界面上所有可交互组件，及其对应的底层状态变化。供调试和理解整体系统行为时参考。

#### 聊天区操作

| UI 组件 | 用户操作 | 触发的底层变化 |
|---------|----------|-------------|
| **文字输入框** | 输入文字 | `useChat.input` 更新；debounce 写入 Cookie 缓存 |
| **发送按钮 / Enter** | 发送消息 | `append()` → `messages` 增加 user 消息 → POST `/api/chat` → 流式填充 assistant 消息 |
| **发送按钮（流式中）** | 停止生成 | `useChat.stop()` → 中断 HTTP 连接；`chatStore.aborted = true`；`workbenchStore.abortAllActions()` |
| **Discuss 按钮**（💬图标） | 切换 chatMode | `chatMode` 在 `'build'` / `'discuss'` 间切换 → 影响请求体 `body.chatMode` 和输入框 placeholder |
| **上传文件按钮**（📎回形针） | 选择图片 | `uploadedFiles` + `imageDataList` 更新 → 发送时作为 `experimental_attachments` 附加到消息 |
| **语音输入按钮**（🎤麦克风） | 开始/停止录音 | `SpeechRecognition` API → 识别结果写入 `input` |
| **Enhance Prompt 按钮**（✨星星） | 增强提示词 | 当前已 stub 为 no-op |
| **Color Scheme 按钮**（🎨调色板） | 设计方案对话框 | `designScheme` state 更新 |
| **"Project Created" 卡片** | 点击卡片主体 | `workbenchStore.showWorkbench` toggle → 打开/关闭右侧工作台 |
| **文件路径链接**（卡片内） | 点击 `Create xxx` | `workbenchStore.setSelectedFile(path)` + `currentView = 'code'` → 编辑器跳到该文件 |
| **Rewind 按钮**（↩️） | 回退到该消息 | URL 参数 `rewindTo=messageId` → 页面重载回退 |
| **Fork 按钮**（🔀分叉） | 分叉对话 | `forkChat()` → IndexedDB 创建分支 → 导航新 URL |

#### 工作台操作

| UI 组件 | 用户操作 | 触发的底层变化 |
|---------|----------|-------------|
| **Code / Diff / Preview 滑块** | 切换视图 | `workbenchStore.currentView` → `'code'` / `'diff'` / `'preview'` |
| **× 关闭按钮** | 关闭工作台 | `workbenchStore.showWorkbench = false` |
| **侧栏切换按钮**（≡） | 显示/隐藏聊天区 | `chatStore.showChat` toggle |
| **文件树中的文件项** | 点击文件 | `workbenchStore.setSelectedFile(path)` → CodeMirror 加载该文件 |
| **Sync 按钮** | 同步到本地磁盘 | `window.showDirectoryPicker()` → `workbenchStore.syncFiles()` → File System Access API 写盘 |
| **Toggle Terminal** | 显示/隐藏终端 | `workbenchStore.toggleTerminal()` |
| **Export Chat** | 导出对话 | `useChatHistory.exportChat()` → IndexedDB 读取 → 下载 JSON |

#### 侧栏 & 全局操作

| UI 组件 | 用户操作 | 触发的底层变化 |
|---------|----------|-------------|
| **汉堡菜单按钮** | 展开侧栏 | `Menu` 组件 open state → 显示历史对话列表 |
| **历史对话项** | 点击 | 导航 `/chat/{urlId}` → IndexedDB 加载历史 → `messages` 恢复 |
| **New Chat** | 新建对话 | 导航 `/` → 清空消息、重置 UI |
| **Theme Switch** | 切换明/暗模式 | Cookie/localStorage 写入 → CSS 主题变量切换 |
| **Settings 按钮**（⚙️齿轮） | 打开设置 | `ControlPanel` 显示 → features / data / notifications / event-logs 标签页 |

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
