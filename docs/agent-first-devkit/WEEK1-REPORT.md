# Week 1 周报 — Agent-First-App-DevKit 改造工程

> **周期**：2026-04-02 ~  
> **目标**：完成项目瘦身，剥离不需要的模块，搭建可运行的基础框架  
> **分支**：`develop`

---

## 本周进展总览

| 序号 | 改造项 | 状态 | 日期 |
|------|-------|------|------|
| 1 | [项目瘦身：剥离无关模块，保留核心 UI 框架](#1-项目瘦身) | ✅ 完成 | 04-02 |
| 2 | [WebContainer 脱钩 & 纯内存文件系统 & Mock API 完善](#2-webcontainer-脱钩--纯内存文件系统--mock-api-完善) | ✅ 完成 | 04-03 |
| 3 | [文件树修复 & 编辑器只读模式](#3-文件树修复--编辑器只读模式) | ✅ 完成 | 04-03 |
| 4 | [前后端对接方案文档完善](#4-前后端对接方案文档完善) | ✅ 完成 | 04-07 |

---

## 1. 项目瘦身

**目标**：从 bolt.diy 中剥离与鸿蒙 Agent 场景无关的模块（LLM Provider 体系、WebContainer 运行时、部署功能、Supabase/MCP/GitHub/GitLab 集成等），保留核心 UI 框架（对话、文件树、编辑器、Diff、终端），使瘦身后仍为可启动运行的 Web App。

**改造策略**：分 6 层逐步执行，确保每层改动后编译不断裂。

### 1.1 第 1 层：桩替换根级依赖

**目的**：将被大量文件引用的根级模块替换为空壳，防止级联编译错误。

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/lib/modules/llm/manager.ts` | 重写 | 保留类签名，`getAllProviders()` 返回空数组，`getDefaultProvider()` 返回桩对象 |
| `app/lib/modules/llm/registry.ts` | 清空 | 不再导出任何 Provider，仅保留空导出 `export {}` |
| `app/lib/webcontainer/index.ts` | 重写 | 导出永不 resolve 的 `Promise<any>`，与 SSR 模式行为一致，所有依赖 WebContainer 的代码将静默跳过 |
| `app/utils/constants.ts` | 重写 | 移除 `LLMManager.getInstance()` 调用，`PROVIDER_LIST` 改为空数组，`DEFAULT_PROVIDER` 改为桩对象，`STARTER_TEMPLATES` 清空 |

### 1.2 第 2 层：Mock API 路由

**目的**：将 `api.chat.ts` 替换为 Mock SSE 流，使对话 UI 可完整体验。

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/routes/api.chat.ts` | 重写 | 接收 POST 请求，解析 `messages`，返回 AI SDK 格式的 SSE 流（`0:` 前缀）。内容包含 4 段思考文本 + 6 个鸿蒙工程文件（`<boltArtifact>` / `<boltAction>` 标签包裹），模拟真实 Agent 输出 |

Mock 流输出的鸿蒙工程文件包含：
- `entry/src/main/module.json5` — 模块配置
- `entry/src/main/ets/pages/Index.ets` — 主页面（含计数器交互）
- `entry/src/main/ets/entryability/EntryAbility.ets` — Ability 入口
- `entry/src/main/resources/base/profile/main_pages.json` — 页面路由
- `oh-package.json5` — 包配置
- `build-profile.json5` — 构建配置

### 1.3 第 3 层：清理 Chat 组件

**目的**：移除对话组件中对已删模块的引用，简化消息发送逻辑。

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/components/chat/Chat.client.tsx` | 重写 | 移除 supabaseConnection、useMCPStore、usePromptEnhancer、selectStarterTemplate、DesignScheme 等导入和逻辑；model/provider 改为固定默认值不再可选；sendMessage 不再添加 `[Model: xx][Provider: xx]` 前缀 |
| `app/components/chat/ChatBox.tsx` | 修改 | 移除 ModelSelector、APIKeyManager、SupabaseConnection、McpTools 的导入和 JSX 渲染 |
| `app/components/chat/BaseChat.tsx` | 修改 | 移除 DeployChatAlert、SupabaseChatAlert 的导入和 JSX 渲染；移除 APIKeyManager 导入（改为内联空函数）；移除模型列表加载逻辑（`fetch('/api/models')`） |

### 1.4 第 4 层：精简设置面板

**目的**：移除不再需要的设置 Tab 入口。

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/components/@settings/core/ControlPanel.tsx` | 修改 | 移除 GitHub/GitLab/Supabase/Vercel/Netlify/CloudProviders/LocalProviders/MCP 8 个 Tab 的导入和 switch-case |
| `app/components/@settings/core/constants.tsx` | 重写 | DEFAULT_TAB_CONFIG 仅保留 features、data、notifications、event-logs 4 个 Tab |

### 1.5 第 5 层：批量删除文件

**目的**：删除所有不再被引用的模块文件，减小项目体积。

#### 删除的文件/目录清单

**LLM Providers（22 文件）**：
- `app/lib/modules/llm/providers/` — 整个目录删除（anthropic、cerebras、cohere、deepseek、fireworks、google、groq、huggingface、lmstudio、mistral、ollama、open-router、openai-like、openai、perplexity、together、xai、hyperbolic、amazon-bedrock、github、moonshot、z-ai）

**服务端 LLM 工具链（7 文件）**：
- `app/lib/.server/llm/` — 整个目录删除（utils、switchable-stream、stream-text、stream-recovery、select-context、create-summary、constants）

**系统提示词（5 文件）**：
- `app/lib/common/prompts/` — 整个目录删除（prompts、optimized、new-prompt、discuss-prompt）
- `app/lib/common/prompt-library.ts` — 删后重建为桩（FeaturesTab 仍引用）

**部署组件（9 文件）**：
- `app/components/deploy/` — 整个目录删除

**设置 Tab 组件（18 文件）**：
- `app/components/@settings/tabs/github/` — 删除
- `app/components/@settings/tabs/gitlab/` — 删除
- `app/components/@settings/tabs/supabase/` — 删除
- `app/components/@settings/tabs/vercel/` — 删除
- `app/components/@settings/tabs/netlify/` — 删除
- `app/components/@settings/tabs/mcp/` — 删除（4 文件）
- `app/components/@settings/tabs/providers/` — 删除（10 文件，含 cloud + local）

**API 路由（24 文件）**：
- `api.models.ts`、`api.models.$provider.ts`
- `api.enhancer.ts`
- `api.supabase.variables.ts`、`api.supabase.ts`、`api.supabase.query.ts`、`api.supabase-user.ts`
- `api.vercel-user.ts`、`api.vercel-deploy.ts`
- `api.netlify-user.ts`、`api.netlify-deploy.ts`
- `api.mcp-update-config.ts`、`api.mcp-check.ts`
- `api.llmcall.ts`
- `api.github-user.ts`、`api.github-template.ts`、`api.github-stats.ts`、`api.github-branches.ts`
- `api.gitlab-projects.ts`、`api.gitlab-branches.ts`
- `api.configured-providers.ts`、`api.check-env-key.ts`、`api.export-api-keys.ts`、`api.bug-report.ts`

**聊天组件（4 文件）**：
- `app/components/chat/SupabaseAlert.tsx`
- `app/components/chat/MCPTools.tsx`
- `app/components/chat/ModelSelector.tsx`
- `app/components/chat/APIKeyManager.tsx`

**Hooks（6 文件）**：
- `app/lib/hooks/useGitHubConnection.ts`
- `app/lib/hooks/useGitHubStats.ts`
- `app/lib/hooks/useGitLabConnection.ts`
- `app/lib/hooks/useGitLabAPI.ts`
- `app/lib/hooks/useSupabaseConnection.ts`
- `app/lib/hooks/useConnectionTest.ts`

#### 桩替换的文件

| 文件 | 说明 |
|------|------|
| `app/lib/stores/supabase.ts` | 保留导出接口但状态为空（其他文件可能间接引用） |
| `app/lib/stores/mcp.ts` | 保留 zustand store 签名但全部为空操作 |
| `app/lib/common/prompt-library.ts` | 仅返回一个 default 提示词条目 |
| `app/lib/hooks/usePromptEnhancer.ts` | 返回不执行操作的空函数 |

#### 其他修改

| 文件 | 说明 |
|------|------|
| `app/lib/hooks/index.ts` | 移除 6 个已删 hook 的 re-export |
| `app/components/header/HeaderActionButtons.client.tsx` | 移除 DeployButton 导入和渲染 |
| `app/components/chat/GitCloneButton.tsx` | 移除 GitHubRepositorySelector / GitLabRepositorySelector 导入，改为简单 URL 输入框克隆 |

### 1.6 第 6 层：编译验证与修复

**过程**：
1. 首次 `pnpm run build` 失败 → 缺少 `APIKeyManager` 模块引用 → 修复 BaseChat.tsx
2. 二次 `pnpm run build` 失败 → 缺少 `GitLabRepositorySelector` 模块引用 → 重写 GitCloneButton.tsx
3. 三次 `pnpm run build` ✅ 成功（client + server 均构建通过）
4. `pnpm run dev` 启动成功 → `http://localhost:5173/` 返回 HTTP 200
5. `POST /api/chat` 测试成功 → 流式返回思考文本 + 鸿蒙工程文件

**最终状态**：Web App 可正常编译、启动、运行，UI 完整可交互，Mock 对话可流式展示鸿蒙工程。

---

### 瘦身统计

| 指标 | 数值 |
|------|------|
| 删除文件数 | ~90 个 |
| 桩替换文件数 | 8 个 |
| 修改文件数 | 10 个 |
| 删除代码行数（估算） | ~15,000+ 行 |

---

## 2. WebContainer 脱钩 & 纯内存文件系统 & Mock API 完善

**目标**：解决瘦身后残留的两个关键问题——「Creating initial files」转圈永不结束、右侧文件树无文件显示。同时完善 Mock API 的流结束信号，使整个 UI 流程端到端可用。

**根因分析**：
- 瘦身阶段将 `webcontainer` 导出替换为永不 resolve 的 `Promise`
- `FilesStore`、`WorkbenchStore._runAction`、`ActionRunner.#runFileAction` 中所有 `await webcontainer` 调用均阻塞无限期
- 文件内容无法写入内存 `files` Map → 文件树为空、编辑器无文档
- Action 状态永远停留在 `running` → Artifact 组件 spinner 永不消失
- Mock API 缺少 AI SDK v4 协议要求的 `e:`（finish step）和 `d:`（finish message）事件 → `useChat.onFinish` 不触发

### 2.1 步骤 1：FilesStore 改为纯内存文件系统

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/lib/stores/files.ts` | 重写 | 移除 `#webcontainer` 字段和 `WebContainer` 类型导入；构造函数改为接受 `any`（兼容调用方）；`#init()` 改为同步，不再 await webcontainer 或注册文件监听器；`saveFile` / `createFile` / `createFolder` / `deleteFile` / `deleteFolder` 均改为纯内存操作（直接操作 `this.files` Map）；新增 `#ensureFolderEntries(path)` 递归确保父目录存在；移除 `#processEventBuffer` / `#decodeFileContent` / `isBinaryFile` / `convertToBuffer` 等 WebContainer 专属代码；移除 `istextorbinary`、`node:buffer`、`@webcontainer/api` 导入 |

### 2.2 步骤 2：workbench `_runAction` 脱钩 WebContainer

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/lib/stores/workbench.ts` | 修改 | `_runAction` 中 file 类型分支由 `const wc = await webcontainer; path.join(wc.workdir, ...)` 改为 `path.join(WORK_DIR, data.action.filePath)`，完全不再 await webcontainer；新增 `WORK_DIR` 导入 |

### 2.3 步骤 3：ActionRunner 文件操作改为 no-op

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/lib/runtime/action-runner.ts` | 修改 | `#runFileAction` 改为仅打日志的 no-op（文件处理已由 FilesStore 内存接管）；`#runBuildAction` 改为 no-op（无 WebContainer 运行时）；`getFileHistory` 直接返回 `null`；`#validateShellCommand` 简化为直接返回 `{ shouldModify: false }` |

### 2.4 步骤 4：Mock API 补充流结束信号

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/routes/api.chat.ts` | 修改 | 在 `controller.close()` 前追加两个事件行：`e:{"finishReason":"stop",...}`（finish step）和 `d:{"finishReason":"stop",...}`（finish message），使 `useChat` hook 正确触发 `onFinish` 回调 |

### 2.5 步骤 5：Preview 面板显示占位符

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/components/workbench/Preview.tsx` | 修改 | 将「No preview available」替换为鸿蒙风格占位 UI：设备图标 + 「HarmonyOS 预览区」标题 + 「接入 DevEco 模拟器后可在此预览生成的鸿蒙应用」说明 |

### 2.6 步骤 6：编译验证与运行时验证

| 验证项 | 结果 |
|--------|------|
| `pnpm run build` | ✅ 客户端和服务端均构建成功 |
| `pnpm run dev` | ✅ 开发服务器正常启动 |
| `POST /api/chat` curl 测试 | ✅ 流式返回思考文本 + 鸿蒙文件 + `e:` / `d:` 结束事件 |
| UI 交互验证 | 待用户手动确认（spinner 消失、文件树填充、编辑器打开文件） |

### 2.7 修改统计

| 指标 | 数值 |
|------|------|
| 核心修改文件数 | 5 个 |
| 删除代码行数（估算） | ~500 行（WebContainer 相关逻辑） |
| 新增代码行数（估算） | ~30 行（内存文件系统 + 占位 UI + 流事件） |

---

## 3. 文件树修复 & 编辑器只读模式

**目标**：修复文件树不显示 Mock 生成文件的 Bug；将编辑器改为只读浏览模式（Demo 阶段无真实编译环境）。

### 3.1 修复文件树不显示

**根因**：`_runAction` 中 file 类型的处理存在逻辑空洞——首次遇到新文件时 `editorStore.documents` 中无该文件条目，`ActionRunner.#runFileAction` 已被改为 no-op 不再写入 WebContainer，导致：
- `editorStore.updateFile()` 因 doc 不存在直接 return
- `workbenchStore.saveFile()` 因 document 不存在直接 return
- 最终 `filesStore.files` Map 中从未写入任何文件 → 文件树为空

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/lib/stores/workbench.ts` | 修改 | `_runAction` 中 `if (!doc)` 分支改为：先调用 `filesStore.createFile(fullPath, content)` 在内存文件系统中创建文件（含递归创建父目录），再手动向 `editorStore.documents` 写入初始文档条目，确保后续 `updateFile` 和文件树渲染均可正常工作；`saveFile` 调用也改为直接调用 `filesStore.saveFile` 避免再经过 editorStore 中转 |

### 3.2 编辑器只读模式

**决策依据**：当前 Demo 形态没有真实运行环境（无 WebContainer、无 HarmonyOS 编译工具链），用户修改代码无法生效。设为只读可避免演示时的误解。

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `app/components/workbench/EditorPanel.tsx` | 修改 | `CodeMirrorEditor` 的 `editable` prop 固定为 `false` |
| `app/components/editor/codemirror/CodeMirrorEditor.tsx` | 修改 | 只读提示文案改为中文：「代码由 AI Agent 生成，当前为只读浏览模式」 |

### 3.3 编译验证

| 验证项 | 结果 |
|--------|------|
| `pnpm run build` | ✅ 客户端和服务端均构建成功 |

---

## 4. 前后端对接方案文档完善

**目标**：完善 `RENOVATION-PLAN.md` 第 3 章"前后端对接方案"，补充技术细节，使文档可直接作为后端开发参考指南。

**背景**：原有文档对请求体字段含义、后端事件发送时机、AI SDK 协议格式等说明不够详细，后端开发者看完仍不清楚具体实现细节。

### 4.1 新增/重写的文档章节

| 章节编号 | 标题 | 内容摘要 |
|---------|------|---------|
| 3.1 | 通信协议设计 | 增加两段链路的可视化示意，明确第一段（AI SDK 协议）和第二段（自定义 SSE 协议）的职责边界 |
| 3.2 | 第一段：浏览器→适配层 | **新增**。详解 `useChat` 自动构造的请求体结构（`messages`、`files`、`chatMode`）；说明各字段的维护机制（messages 如何由 useChat 自动管理、files 如何从 workbenchStore 获取快照、chatMode 如何由用户操作控制）；提供首轮/多轮请求体的完整 JSON 示例 |
| 3.3 | 第二段：适配层→后端 | 细化请求体构造逻辑（伪代码 + 字段提取规则表）；**大幅扩充五种事件的说明**，每种事件增加：字段类型表、何时发送、发送频率、可选性、编码注意事项；新增完整事件序列示例 |
| 3.4 | Remix 适配层翻译逻辑 | **新增**。翻译规则表；AI SDK Data Stream 协议的六种前缀（`0:`/`2:`/`3:`/`8:`/`e:`/`d:`）完整说明，每种含示例解读和前端消费方；翻译层实现的完整伪代码（约 80 行 TypeScript） |
| 3.5 | 浏览器端处理管线与视觉效果 | **新增**。完整数据处理管线图（从 AI SDK 流 → useChat → messageParser → workbenchStore → UI）；四个阶段的 ASCII 视觉效果图（思考文字、Artifact 卡片出现、文件逐个生成、生成完成）；不同 AI SDK 前缀在 UI 中的渲染位置对照 |
| 3.9 | 对接真实后端的修改清单 | **新增**。明确对接时只需改 1 个文件（`api.chat.ts`，~100-150 行） |
| 3.10 | UI 组件与底层状态变化对应表 | **新增**。列出前端界面所有可交互组件及其对应的底层状态变化，分为聊天区、工作台、侧栏三组，共 25+ 条映射关系 |

### 4.2 章节编号调整

原 3.4（系统提示词归属）→ 3.6、原 3.5（联调 Checklist）→ 3.7、原 3.6（后端注意事项）→ 3.8。

### 4.3 涉及文件

| 文件 | 改动类型 |
|------|---------|
| `docs/agent-first-devkit/RENOVATION-PLAN.md` | 大幅扩充第 3 章，从 ~180 行增至 ~530 行 |
| `docs/agent-first-devkit/WEEK1-REPORT.md` | 新增本节记录 |

---

*记录人：AI Assistant | 日期：2026-04-02 ~ 04-07*
