# chat-titler 🏷️

<p align="center"><a href="README.md">English</a> · <b>简体中文</b></p>

**给每个 AI Agent 对话起一个一眼能认出来的标题：一个 emoji + 一个空格 + 一个短词组。**

| Agent 常起的名字 | 用 chat-titler |
| :- | :- |
| Help me figure out why my PC keeps freezing | `💻 PC-Bot` |
| Discussion about improving spoken English | `📒 English Coach` |
| 帮我准备下周的面试 | `💼 求职面试` |

## 它怎么工作

1. 你新开一个对话，钩子（hook）会告诉 Agent：这个对话还没有标题。
2. 第一句话已经说清主题，Agent 就直接起名并开始干活；没说清，它会先问你这个对话主要想解决什么。
3. 第一次使用时，它还会问标题用英文还是中文，然后记住，你的所有 Agent 通用。

你也可以随时说「给这个对话改个名」。这时它会按整段对话的内容起名，而不只看第一句。

## 支持哪些 Agent

| Agent | 新对话主动询问 | 改名 | 测试情况 |
| :- | :- | :- | :- |
| Claude 桌面应用 | 钩子 | 可以，用应用自带的工具 | 改名已在应用里实测 |
| 终端里的 Claude Code | 钩子 | 可以，在你发下一条消息时生效 | 钩子和改名已在 Windows 版 2.1.347 实测 |
| Codex | 钩子 | 有 `set_thread_title` 工具时可以；没有时给出标题，由你粘贴到 `/rename` | 还没在真实应用里测 |
| Antigravity | 钩子 | 可以，通过它的本地服务，但这不是官方文档公开的接口 | 还没在真实应用里测 |
| 其他能读 `SKILL.md` 的 Agent | 不会，需要你开口让它起名 | 取决于它有没有改名工具 | 没测 |

## 安装

需要 [Node.js](https://nodejs.org) 20 或更高版本。

```
git clone https://github.com/Aisland-SJL/chat-titler.git
cd chat-titler
node install.mjs
```

它会找到电脑上已有的 Agent，给每个复制 skill 并加上钩子。想自己指定，就运行 `node install.mjs claude codex antigravity`，只写你要的。加上 `--dry-run` 可以先看会改什么。你原有的设置会保留，每个设置文件改动前都会备份。

- **Codex：** 打开 `/hooks`，信任新加的钩子。
- **Antigravity：** 重启应用。

更新时，先 `git pull`，再运行一次 `node install.mjs`。要完全删除，运行 `node install.mjs --uninstall`，再删掉用户文件夹里的 `.chat-titler`。

## 改标题语言

直接告诉 Agent「以后对话标题都用中文」，或者运行：

```
node skills/chat-titler/scripts/chat-titler.mjs lang zh
```

| 值 | 效果 |
| :- | :- |
| `en`、`zh` 或其他语言代码 | 一直用这种语言 |
| `ask` | 每个新对话都问 |
| `unset` | 再问一次，然后记住 |

## 改成你喜欢的风格

标题风格写在 [SKILL.md](skills/chat-titler/SKILL.md) 的第 3 节，是普通英文，直接改就行。长度上限在 [chat-titler.mjs](skills/chat-titler/scripts/chat-titler.mjs) 开头。改完运行 `node install.mjs` 生效，运行 `node --test` 检查代码。

## 隐私

所有内容都留在你的电脑上。脚本只保存你选的语言和等待生效的标题；除了你本机上的 Antigravity 服务，不连接任何地方。

## 许可证

[MIT](LICENSE)
