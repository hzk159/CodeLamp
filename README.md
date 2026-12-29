# CodeLamp · 编程学习助手

CodeLamp 是一款基于 **Electron** 的 Windows 桌面 AI 编程学习助手。它不自带模型，而是通过任意兼容 **OpenAI Chat Completions** 协议的接口（OpenAI、阿里云百炼、DeepSeek、Moonshot 或自定义地址）与你的模型对话，提供「循序讲解 / 启发提问 / 代码审查」三种学习模式，并支持流式输出、代码高亮、一键复制与语音朗读。

> 当前版本：v1.0.0（Windows x64 绿色版）

---

## 目录

- [功能特性](#功能特性)
- [技术栈](#技术栈)
- [目录结构](#目录结构)
- [快速开始](#快速开始)
- [模型配置](#模型配置)
- [使用指南](#使用指南)
- [安全与隐私设计](#安全与隐私设计)
- [常见问题](#常见问题)
- [已知限制](#已知限制)
- [第三方组件与许可](#第三方组件与许可)

---

## 功能特性

| 功能 | 说明 |
| --- | --- |
| 多服务商接入 | 内置 OpenAI、阿里云百炼（北京）、DeepSeek、Moonshot（中国）预设，也可填任意自定义 Base URL |
| 三种学习模式 | **循序讲解**（类比 + 可运行示例 + 思考题）、**启发提问**（苏格拉底式，一次只给一个提示和问题）、**代码审查**（指出问题、原因、最小修复与验证用例） |
| 流式回复 | SSE 逐字输出，可随时点击「停止」中断；中断的轮次不会进入后续上下文 |
| 代码块渲染 | 自研轻量 Markdown 渲染：围栏代码块、语言标签、关键字/字符串/注释/数字高亮、行内代码、加粗、标题、列表 |
| 多会话管理 | 同一窗口内可新建、切换多个对话；每个对话保留自己的草稿 |
| 语音朗读 | 点击回复下方「朗读」，优先用系统本地语音（Web Speech API），失败时回退到 Windows `System.Speech`；可调语速、可跳过代码块 |
| 密钥加密存储 | API Key 通过 Electron `safeStorage`（Windows DPAPI）加密后保存在本机，也可选「仅本次使用」不落盘 |
| 安全加固 | 严格 CSP、`contextIsolation` + `sandbox`、禁用 `nodeIntegration`、拒绝新窗口/跳转/权限请求、禁用重定向、渲染层不使用 `innerHTML` |

---

## 技术栈

CodeLamp **没有使用前端框架，也没有打包构建步骤**，全部是原生技术 + Electron 主进程能力：

| 层次 | 技术 |
| --- | --- |
| 桌面容器 | Electron 45.3.1（Windows 版内嵌 Chromium 与 Node.js，`titleBarStyle: hidden` + 原生标题栏覆盖） |
| 主进程 | Node.js 内置模块 `fs` / `path` / `child_process` / `url`，Electron `net.fetch`、`ipcMain`、`safeStorage`、`clipboard`、`session` |
| 渲染进程 | 原生 HTML5 + CSS3 + 原生 JavaScript（ES2020+），无框架、无依赖 |
| 进程通信 | `preload.js` 通过 `contextBridge` 暴露 `window.lamp`，仅 8 个白名单 IPC 方法，并校验调用来源 |
| 模型接口 | OpenAI 兼容的 `POST {base}/chat/completions`，手写 SSE（`text/event-stream`）流式解析，支持非流式 JSON 降级 |
| 语音合成 | 浏览器 `speechSynthesis` 分句朗读；Windows 下回退到 PowerShell + .NET `System.Speech.Synthesis.SpeechSynthesizer` |
| 安全机制 | CSP 元标签、`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`、`setPermissionRequestHandler` 全部拒绝、`setWindowOpenHandler` 拒绝、`will-navigate` 拦截、`redirect: 'error'` |
| 密钥保护 | `safeStorage.encryptStringAsync`（Windows 上为 DPAPI，绑定当前系统账户） |

**运行环境要求**

- 直接运行绿色版：Windows 10/11 x64，无需安装 Node.js。
- 从源码运行：Node.js ≥ 18（建议 20+）与 npm。

---

## 目录结构

```
CodeLamp/
├── package.json    应用元信息与脚本（start / test / build:win）
├── main.js         Electron 主进程：窗口创建、配置加密读写、IPC 路由、请求超时与错误处理
├── preload.js      预加载脚本：contextBridge 暴露 window.lamp
├── api.js          模型接口层：Base URL 校验、配置校验、Chat Completions 请求与 SSE 解析
├── speech.js       朗读回退：调用 Windows PowerShell System.Speech 合成语音
├── index.html      页面结构：侧栏、对话区、输入区、配置/朗读/确认三个弹窗
├── style.css       深色主题样式（墨绿强调色 #bcf391）
├── ui.js           交互逻辑：会话管理、配置表单、流式渲染、朗读控制、快捷键
├── format.js       轻量 Markdown 渲染与代码高亮（仅创建文本节点）
└── buddy.svg       首页像素风吉祥物插画
```

> **发布包与源码的关系**：桌面绿色版 `CodeLamp-Win64/` 根目录下的 `CodeLamp.exe`、`*.dll`、`*.pak`、`locales/` 等是 Electron 运行时文件；应用本身的源码位于 `resources/app/`，即本仓库的内容。
>
> 注：`package.json` 中声明的 `test`（`tests/*.test.js`）与 `build:win`（`build.js`）脚本对应的文件**未随发布包附带**，仅 `npm start` 可直接使用。

---

## 快速开始

### 方式一：直接运行绿色版

> 没有现成的文件夹？可直接从 [Releases](https://github.com/hzk159/CodeLamp/releases/tag/v1.0.0) 下载 `CodeLamp-Win64-v1.0.0.zip`（约 151 MB），解压后得到下方的 `CodeLamp-Win64` 目录。

1. 解压 `CodeLamp-Win64` 文件夹到任意目录（路径不要包含特殊符号）。
2. 双击 `CodeLamp.exe` 启动。
3. 首次启动会自动弹出「模型配置」窗口，按下一节填写后即可使用。

### 方式二：从源码运行

```bash
# 1. 安装依赖（仅 electron 一个开发依赖，首次会下载 Electron 运行时）
npm install

# 2. 启动应用
npm start
```

如国内网络下载 Electron 较慢，可先设置镜像源再安装：

```bash
npm config set electron_mirror https://npmmirror.com/mirrors/electron/
npm install
```

---

## 模型配置

启动后点击左下角 **「模型配置」**（或顶部模型名）打开配置弹窗：

| 配置项 | 说明 |
| --- | --- |
| 服务商 | 选择预设后自动填入 Base URL 与常用模型；手动修改 Base URL 会自动切换为「自定义接口」 |
| Base URL | 接口根地址，应用会自动拼接 `/chat/completions`；粘贴带 `/chat/completions` 的完整地址也会被自动去除。**远程地址必须为 HTTPS**，仅 `localhost` / `127.0.0.1` / `[::1]` 允许 HTTP；地址中不能携带账号、密码、查询参数或 `#` |
| 模型名称 | 可从下拉候选选择，也可手动输入任意模型 ID（最长 256 字符） |
| API Key | 所选服务商对应的密钥，仅允许可见 ASCII 字符、不能含空格或换行；同一 Base URL 下再次保存可留空沿用已有密钥 |
| 流式输出 | 默认开启；关闭后等待完整 JSON 回复（部分不支持 SSE 的接口可关闭） |
| 仅本次使用 | 勾选后配置只保留在内存中，不写入磁盘、不覆盖已保存的配置，关闭应用即失效 |

**预设服务商一览**

| 服务商 | Base URL | 候选模型 |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4.1-mini`、`gpt-4.1`、`gpt-4o-mini` |
| 阿里云百炼（北京） | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus`、`qwen-turbo`、`qwen-max` |
| DeepSeek | `https://api.deepseek.com` | `deepseek-flash`、`deepseek-v4-pro` |
| Moonshot（中国） | `https://api.moonshot.cn/v1` | `kimi-k2.5`、`moonshot-v1-8k` |
| 自定义接口 | 自行填写 | 自行填写 |

> 候选模型只是输入提示，实际可用模型以服务商控制台为准；若返回 404 请核对模型 ID 与 Base URL。

**密钥保存位置与删除**

- 加密配置文件：`%APPDATA%\CodeLamp\connection.bin`（Windows，随 Electron `userData` 目录）。
- 在配置弹窗中点击 **「删除本机配置」** 可清除本机保存的密钥与配置（不影响服务商侧密钥，也不会清除当前会话消息）。

---

## 使用指南

### 界面速览

- **左侧栏**：品牌标识、`新建对话`（`Ctrl+N`）、本次会话列表、底部「朗读设置」与「模型配置」。
- **顶部栏**：折叠侧栏按钮、当前模型名（点击打开配置）、`清空对话`。
- **中间区域**：未开始对话时显示首页与 3 个示例问题卡片；开始后显示问答记录。
- **底部输入区**：多行输入框、模式切换（循序讲解 / 启发提问 / 代码审查）、`插入代码`、`发送 / 停止`。

### 基本流程

1. 配置好模型（左下角状态显示「已保存」或「临时」）。
2. 在输入框输入问题，或点击首页示例卡片快速填入。
3. 选择学习模式后按 `Enter` 或点击「发送」。
4. 回复过程中按钮变为「停止」，可随时中断；中断后该轮标记为未完成，不会作为上下文继续发送。
5. 回复完成后可点击下方的 **朗读**、**复制**；未完成的回复会显示 **重新提问**（把原问题填回输入框）。

### 三种学习模式

| 模式 | 内置提示词要点 | 适用场景 |
| --- | --- | --- |
| 循序讲解（默认） | 先用通俗类比解释核心概念 → 给一个小而可运行的例子 → 说明预期输出 → 留一个思考题 | 学新概念、打基础 |
| 启发提问 | 苏格拉底式反问，引导你自己推理；每次只给一个提示和一个问题，除非你明确要求否则不公布完整答案 | 做练习、巩固思路 |
| 代码审查 | 像代码审阅者一样指出具体问题、说明原因、给出最小修复和验证用例；缺少代码或报错时先追问关键信息 | 贴代码找 bug、代码评审 |

> 所有模式都会附带统一系统提示：你是 CodeLamp，一位耐心的编程老师，默认中文回答，用带语言名的 Markdown 代码块展示代码，不假装执行过代码。

### 输入与快捷键

| 操作 | 方式 |
| --- | --- |
| 发送 | `Enter`（输入法组合输入期间不会误发送） |
| 换行 | `Shift + Enter` |
| 新建对话 | `Ctrl + N` 或点击「新建对话」 |
| 插入代码块 | 点击「插入代码」；若已选中文本会自动包裹为围栏代码块，否则插入 ``` 并把光标放到块内 |
| 关闭弹层 / 停止朗读 | `Esc` |
| 切换侧栏 | 点击顶部折叠按钮 |

### 多会话说明

- 每个对话保留独立消息列表与输入框草稿，切换对话时会停止当前朗读。
- 对话上下文只发送**已完成**的轮次（用户问题 + 完整回复）。不同模型/对话互不干扰。
- 若在已有消息的对话中切换了 Base URL，应用会要求你切回原地址或新建对话，防止把历史消息发到另一个服务商。

### 语音朗读

- 点击回复下方「朗读」开始，再点一次（按钮变为「停止」）可停止。
- 朗读前可在「朗读设置」中调整 **语速**（较慢 / 正常 / 较快 / 快速）与是否 **跳过代码块**（默认跳过）。
- 中英文自动识别：文本含中文时选中文语音，否则选英文语音。
- Windows 下优先使用系统本地语音引擎（Web Speech API），不可用时自动回退到 PowerShell `System.Speech`；两者都失败会提示检查系统语音包与音频输出。

---

## 安全与隐私设计

CodeLamp 在安全方面的处理相当克制，适合处理学习过程中的代码片段：

1. **密钥不落明文**：API Key 只在保存时通过 `safeStorage` 加密写入 `connection.bin`，文件权限 `0600`；若系统加密不可用会自动退回「仅本次使用」。渲染进程永远拿不到已保存的密钥明文（`prefs` 只返回是否已配置）。
2. **密钥只发往你指定的接口**：请求头 `Authorization: Bearer <key>` 仅发送给配置的 Base URL；应用强制 `redirect: 'error'`，防止被重定向到第三方；`credentials: 'omit'` 不带 Cookie。
3. **只允许 HTTPS**：远程接口强制 HTTPS，HTTP 仅限本机回环地址，避免密钥在局域网/公网明文传输。
4. **渲染层隔离**：`nodeIntegration: false`、`contextIsolation: true`、`sandbox: true`，页面加载本地 `index.html`；禁止窗口打开新窗口与页面跳转；所有权限请求一律拒绝；会话使用独立 `partition`。
5. **严格 CSP**：`default-src 'none'; img-src 'self'; script-src 'self'; style-src 'self'`，页面不加载任何外部脚本、样式、图片，也不允许内联脚本。
6. **不执行模型输出**：模型回复只创建文本节点（不使用 `innerHTML`），不渲染链接和图片，不自动执行代码；代码高亮为自研纯文本着色。
7. **IPC 白名单**：仅暴露 `prefs / save / forget / copy / send / abort / speak / silence` 八个方法，并校验发送方必须为主窗口主 frame 且 URL 为本地页面。
8. **错误信息脱敏**：主进程不透传服务器响应体、认证头或底层网络错误中的敏感字段，只给出映射后的中文提示。
9. **语音在本机完成**：朗读使用系统本地语音，不把文本上传到云端 TTS。

**你需要知道的边界**：本应用不存储聊天记录到磁盘（仅内存），但你的问题与代码会发送给你所配置的模型服务商，请遵守对应服务商的数据政策，不要输入真实的密钥、密码或敏感数据。

---

## 常见问题

| 现象 | 原因与处理 |
| --- | --- |
| 保存配置提示「远程接口必须使用 HTTPS」 | Base URL 不是 HTTPS 且不是本机地址；改用 `https://` 或填写 `http://localhost:端口` |
| 保存配置提示「请输入该地址对应的 API Key」 | 首次配置某地址或换地址后必须重新填 Key；同一地址保存后再次打开可留空沿用 |
| 提示系统加密不可用 | Windows 账户的 DPAPI 不可用（如异常系统环境）；勾选「仅本次使用」即可继续，但重启后需重新填写 |
| 发送后报 `HTTP 401` | API Key 无效、与所选服务商/地域不匹配，或复制时带了空格 |
| `HTTP 402` / `429` | 账户余额/额度不足或请求过于频繁；到服务商控制台充值或稍后再试 |
| `HTTP 404` | Base URL 或模型名错误；确认地址为接口根路径（不含 `/chat/completions` 也可，应用会自动处理） |
| 提示「返回内容不是有效的 Chat Completions 数据」 | 接口不是 Chat Completions 兼容协议，或地址指向了网页而非 API |
| 一直停在「正在思考…」后报超时 | 流式请求超过 **3 分钟**没有任何新内容会自动中断（每次收到新片段会重新计时）；检查网络、代理或换模型，也可关闭流式输出重试 |
| 提示「流式连接提前中断，已保留收到的部分」 | 网络波动或服务商中断了 SSE；可重新提问，或关闭流式输出 |
| 提示「达到模型输出上限，可发送“请继续”」 | 回复被 `length` 截断，发送“请继续”让模型续写 |
| 朗读没有声音 / 提示无法朗读 | 检查系统是否安装中文/英文语音包、音量与输出设备；可先在「朗读设置」点「试听」 |
| 关闭应用后对话没了 | 符合设计：CodeLamp 仅在本机内存保存当前会话，不落盘聊天记录 |

---

## 已知限制

- **仅发布 Windows x64 绿色版**；源码中朗读回退逻辑（PowerShell `System.Speech`）也仅适用于 Windows，其他平台只能依赖浏览器 `speechSynthesis`。
- 会话、草稿只存在于内存，重启不保留；不支持导出对话。
- Markdown 渲染为轻量自研实现，仅支持围栏代码块、行内代码、加粗、标题（`#`）、无序列表（`-` / `*`）与段落，不支持表格、链接、图片、有序列表嵌套等。
- 应用只做对话与展示，**不会实际运行代码**。
- 发布包中未包含 `build.js` 打包脚本与 `tests/` 测试文件，无法直接 `npm run build:win` / `npm test`。
- 不支持多模态（图片/文件上传）与函数调用。

---

## 第三方组件与许可

- 桌面运行时基于 **Electron 45.3.1**（MIT License，Copyright © Electron contributors / GitHub Inc.）与 **Chromium**（BSD 风格许可）。绿色版目录中的 `LICENSE` 与 `LICENSES.chromium.html` 为 Electron / Chromium 的许可文件，与这些运行时文件一同分发。
- CodeLamp 应用源码本身未附带独立的开源许可文件；如需公开分发，建议由作者补充明确的开源协议。

---

<p align="center">用一盏小灯，陪你把编程学明白。</p>
