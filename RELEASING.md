# CodeLamp 版本发布指南

在 Windows x64 上打开含 `package.json` 和 `.git` 的仓库目录。若已有本地仓库，请直接进入该目录。换电脑时才需要重新克隆。

```powershell
git clone https://github.com/hzk159/CodeLamp.git
cd CodeLamp
```

## 1. 同步、修改与测试

```powershell
git switch main
git pull --ff-only
npm.cmd install
```

| 想改的部分 | 对应文件 |
| --- | --- |
| 界面、按钮和样式 | index.html、style.css、ui.js |
| 模型预设、请求和学习提示 | ui.js、api.js |
| 文件选择、过滤和容量 | picker.js、attachments.js、clipboard.js、project.js、batch.js |
| 系统朗读、桌面窗口和配置 | speech.js、main.js、preload.js |
| 新增运行时文件 | 同步添加到 build.js 的复制列表，检查 HTML 引用 |
| 行为变化 | 更新 README.md、tests/，必要时更新 docs/ 中的截图 |

改完后，更新 `package.json` 中的 `version`。例如修复问题从 1.1.0 改为 1.1.1，增加兼容功能改为 1.2.0。不要在这里加 v。如果仓库跟踪了 package-lock.json，请同步更新其版本号。下面以 1.1.1 为例。

```powershell
npm.cmd start
```

关闭测试窗口后执行下面的命令。脚本根据版本号运行测试、打包并打印 SHA-256，不会推送代码。

```powershell
.\pack.ps1
```

检查 `dist/v1.1.1/CodeLamp-Win64-v1.1.1.zip`，完整解压后双击 CodeLamp.exe，确认主要功能能用。若同名输出已存在，先移走该版本的构建目录。

## 2. 提交源码并创建版本标签

```powershell
git status --short
git diff
git add -u
# 新增的脚本、图片或测试要单独 git add 对应路径。
git diff --cached --stat
git diff --cached
git commit -m "Release v1.1.1"
git push origin main
git tag -a v1.1.1 -m "CodeLamp v1.1.1"
git push origin v1.1.1
```

逐条执行，出错先停止。不要提交 .env、密钥、connection.bin、个人项目、node_modules、dist 或运行日志。已发布的版本号和标签不要重复使用。

## 3. 发布用户可下载的版本

1. 到 [新建 Release](https://github.com/hzk159/CodeLamp/releases/new) 选择刚推送的标签 `v1.1.1`，标题填 `CodeLamp v1.1.1`。
2. 填写本次改动、兼容性提示和打包时打印的 SHA-256。
3. 将 `CodeLamp-Win64-v1.1.1.zip` 拖到附件区，等上传完成后点击 **Publish release**。GitHub 自动提供的 Source code 压缩包只含源码。
4. 打开 [最新版](https://github.com/hzk159/CodeLamp/releases/latest) 核对版本和下载链接。仓库主页链接会自动指向最新正式版。

仓库首页 About 旁的齿轮可以修改 Topics。一般只有项目用途、技术栈变化时才需要更新。Topics 用于描述项目，Git 标签用于标记具体版本。
