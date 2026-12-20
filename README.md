# Chat Titler 🏷️

<p align="center"><b>English</b> · <a href="README.zh.md">简体中文</a></p>

**A skill that gives every AI agent chat a title you can spot at a glance: one emoji, one space, a short phrase.**

| What agents often write | With chat-titler |
| :- | :- |
| Help me figure out why my PC keeps freezing | `💻 PC-Bot` |
| Discussion about improving spoken English | `📒 English Coach` |
| 帮我准备下周的面试 | `💼 求职面试` |

## How it works

1. You open a new chat, and the agent is told that it has no title yet.
2. If your first message makes the topic clear, the agent names the chat and gets on with the task. If not, it asks what the chat is mainly for.
3. Its reply ends with a small receipt, so you can see the new title at once:

   ```
   Chat named:

   💻 𝗣𝗖-𝗕𝗼𝘁

   ------------------------------------
                         🏷️ Chat Titler
   ```

4. Chats that an agent starts for you, such as a session that hands a task to a new one, get a title the same way.
5. Then it stays out of the way. It never brings up the title again unless you ask.

**Your own titles are safe.** If you name a chat yourself, even seconds after sending the first message, chat-titler leaves it alone. Codex and Antigravity can't show who wrote a title, so there the first naming replaces whatever is there. Later titles of yours are safe, and "bring back the old title" restores the first one.

## What you can say

| Say | What happens |
| :- | :- |
| "Rename this chat" | A new title based on the whole conversation, not just the first message |
| "Call this chat PC-Bot" | Your words are used as they are, with an emoji in front |
| "Bring back the old title" | The title before the last change returns |

If another chat already has the title, the agent picks a more specific one. Next to `💻 PC-Bot`, a chat about drivers becomes `💻 PC-Drivers`. It knows the titles that chat-titler gave on this computer in the last 90 days, in any agent.

## Supported agents

| Agent | Names new chats | How it knows a title is yours | Tested |
| :- | :- | :- | :- |
| Claude desktop app | Yes, right away | The app says who set the title | Tested in the app's Code tab on Windows |
| Claude's ordinary chats (the Chat tab, claude.ai) | No. The installer only adds it to Claude Code, and Anthropic documents no way for a skill to rename these chats | Not applicable | Doesn't trigger |
| Claude Code in a terminal | Yes, when you send your next message | The hook sees titles you set, and checks again just before renaming | Tested on 2.1.347 for Windows |
| Codex | Yes, right away, where Codex offers its `set_thread_title` tool. Otherwise nothing happens until you ask | It can't tell at the first naming. After that, any title that it didn't set counts as yours | Not yet in the real app |
| Antigravity | Yes, through its local service, which is not a documented interface | Same as Codex | Not yet in the real app |
| Other agents that read `SKILL.md` | No, ask for it. Without a rename tool, you get a title to paste | Depends on the agent | No |

## Install

You need [Node.js](https://nodejs.org) 20 or later.

```
git clone https://github.com/Aisland-SJL/chat-titler.git
cd chat-titler
node install.mjs
```

The installer asks for your title language, copies the skill and sets up each agent it finds: a hook in Claude Code and Antigravity, and a short marked note in your global `AGENTS.md` in Codex. To pick agents yourself, run `node install.mjs claude codex antigravity` with the ones you want. Add `--dry-run` to see the changes first. The rest of those files stays as it is, and each one is backed up before it changes.

Then start a new chat. In Antigravity, restart the app first.

To update, run `git pull` and `node install.mjs` again. To remove everything, run `node install.mjs --uninstall` and delete the `.chat-titler` folder in your home folder.

**If you are an AI agent installing this for someone:** first ask whether they want titles in English, in Chinese, in the language of each chat, or to choose every time. Then run `node install.mjs --lang en`, with `zh`, `auto` or `ask` in place of `en` as needed.

## Change the language

Tell the agent "use Chinese chat titles from now on", or run:

```
node skills/chat-titler/scripts/chat-titler.mjs lang zh
```

| Value | Effect |
| :- | :- |
| `en`, `zh` or another language code | Always use this language |
| `auto` | Use the language you write in |
| `ask` | Ask in every new chat |
| `unset` | Ask once more, then remember |

## Make it yours

The title style is under "Write the title" in [SKILL.md](skills/chat-titler/SKILL.md), in plain English. The length limits and the receipt are in [chat-titler.mjs](skills/chat-titler/scripts/chat-titler.mjs). Run `node install.mjs` after a change, and `node --test` to check the code.

## Privacy

Everything stays on your computer. The script stores only your language choice and the titles of recent chats, in the `.chat-titler` folder, and contacts nothing except Antigravity's service on your own machine.

## License

[MIT](LICENSE)
