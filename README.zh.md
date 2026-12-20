# Chat Titler 🏷️

<p align="center"><a href="README.md">English</a> · <b>简体中文</b></p>

**给每个 AI Agent 对话起一个一眼能认出来的标题：一个 emoji + 一个空格 + 一个短词组。**

| Agent 常起的名字 | 用 chat-titler |
| :- | :- |
| Help me figure out why my PC keeps freezing | `💻 PC-Bot` |
| Discussion about improving spoken English | `📒 English Coach` |
| 帮我准备下周的面试 | `💼 求职面试` |

## 它怎么工作

1. 你新开一个对话，Agent 会收到提示：这个对话还没有标题。
2. 第一句话已经说清主题，Agent 就直接起名并开始干活；没说清，它会先问你这个对话主要想解决什么。
3. 回复的最后会附上一张小回执，新标题一眼就能看到：

   ```
   对话已命名：

   💻 𝗣𝗖-𝗕𝗼𝘁

   ------------------------------------
                         🏷️ Chat Titler
   ```

4. Agent 替你新开的对话也一样会起名，比如一个对话把任务派给新的子对话。
5. 起完名就不再出现。除非你开口，它不会再提标题的事。

**你自己起的名字不会被动。** 哪怕你刚发出第一句话就顺手改了名，chat-titler 也不会覆盖。例外是 Codex 和 Antigravity：它们不说明标题是谁起的，所以第一次起名会直接替换现有标题。之后你再改的名字就不会动了；想要第一次被换掉的那个，说「换回原来的名字」。

## 你可以这样说

| 你说 | 结果 |
| :- | :- |
| 「给这个对话改个名」 | 按整段对话的内容重新起名，不只看第一句 |
| 「这个对话就叫 PC-Bot」 | 照用你的原话，只在前面加个 emoji |
| 「换回原来的名字」 | 恢复上一次改名之前的标题 |

如果别的对话已经用了同一个标题，它会换个更具体的。比如已有 `💻 PC-Bot`，聊驱动的新对话就叫 `💻 PC-Drivers`。它能认出 chat-titler 最近 90 天在这台电脑上起过的标题，不分哪个 Agent。

## 支持哪些 Agent

| Agent | 给新对话起名 | 怎么认出是你起的名字 | 测试情况 |
| :- | :- | :- | :- |
| Claude 桌面应用 | 可以，立即生效 | 应用会注明标题是谁起的 | 已在 Windows 版的 Code 模式里实测 |
| Claude 的普通对话（Chat 模式、claude.ai） | 不行。安装程序只把它装进 Claude Code，官方文档里也没有让 skill 给这类对话改名的办法 | 不适用 | 实测不触发 |
| 终端里的 Claude Code | 可以，在你发下一条消息时生效 | 钩子能看到你起的标题，改名前会再核对一次 | 已在 Windows 版 2.1.347 实测 |
| Codex | 可以，立即生效，前提是 Codex 提供了 `set_thread_title` 改名工具。没有的话，你不开口它就不出现 | 第一次起名时分不清。之后凡不是它自己起的标题，都当作你起的 | 还没在真实应用里测 |
| Antigravity | 可以，通过它的本地服务，但这不是官方文档公开的接口 | 同 Codex | 还没在真实应用里测 |
| 其他能读 `SKILL.md` 的 Agent | 不会，需要你开口。没有改名工具时，给你标题自己粘贴 | 取决于那个 Agent | 没测 |

## 安装

需要 [Node.js](https://nodejs.org) 20 或更高版本。

```
git clone https://github.com/Aisland-SJL/chat-titler.git
cd chat-titler
node install.mjs
```

安装程序会先问你标题用什么语言，再找到电脑上已有的 Agent，给每个复制 skill 并设置好：Claude Code 和 Antigravity 用钩子（hook），Codex 则在你的全局 `AGENTS.md` 里加一小段带标记的说明。想自己指定，就运行 `node install.mjs claude codex antigravity`，只写你要的。加上 `--dry-run` 可以先看会改什么。这些文件里的其他内容都不会动，每个文件改动前也会备份。

然后新开一个对话就行。Antigravity 要先重启应用。

更新时，先 `git pull`，再运行一次 `node install.mjs`。要完全删除，运行 `node install.mjs --uninstall`，再删掉用户文件夹里的 `.chat-titler`。

**如果你是正在帮用户安装的 AI Agent：** 先问用户标题要用英文、中文、跟随每个对话的语言，还是每次都选。然后运行 `node install.mjs --lang en`，按用户的选择把 `en` 换成 `zh`、`auto` 或 `ask`。

## 改标题语言

直接告诉 Agent「以后对话标题都用中文」，或者运行：

```
node skills/chat-titler/scripts/chat-titler.mjs lang zh
```

| 值 | 效果 |
| :- | :- |
| `en`、`zh` 或其他语言代码 | 一直用这种语言 |
| `auto` | 跟随你在对话里用的语言 |
| `ask` | 每个新对话都问 |
| `unset` | 再问一次，然后记住 |

## 改成你喜欢的风格

标题风格写在 [SKILL.md](skills/chat-titler/SKILL.md) 的「Write the title」一节，是普通英文，直接改就行。长度上限和回执的样子在 [chat-titler.mjs](skills/chat-titler/scripts/chat-titler.mjs) 里。改完运行 `node install.mjs` 生效，运行 `node --test` 检查代码。

## 隐私

所有内容都留在你的电脑上。脚本只在 `.chat-titler` 文件夹里保存你选的语言和近期对话的标题；除了你本机上的 Antigravity 服务，不连接任何地方。

## 许可证

[MIT](LICENSE)
