# chat-titler 🏷️

<p align="center"><b>English</b> · <a href="README.zh.md">简体中文</a></p>

**A skill that gives every AI agent chat a title you can spot at a glance: one emoji, one space, a short phrase.**

| What agents often write | With chat-titler |
| :- | :- |
| Help me figure out why my PC keeps freezing | `💻 PC-Bot` |
| Discussion about improving spoken English | `📒 English Coach` |
| 帮我准备下周的面试 | `💼 求职面试` |

## How it works

1. You open a new chat, and a hook tells the agent that it has no title yet.
2. If your first message makes the topic clear, the agent names the chat and gets on with the task. If not, it asks what the chat is mainly for.
3. The first time, it also asks whether you want titles in English or Chinese, and remembers the answer for all your agents.

You can also say "rename this chat" at any time. The agent then titles the chat after the whole conversation, not just the first message.

## Supported agents

| Agent | Asks in new chats | Renames the chat | Tested |
| :- | :- | :- | :- |
| Claude desktop app | Hook | Yes, with the app's own tool | Renaming tested in the app |
| Claude Code in a terminal | Hook | Yes, when you send your next message | Hook and renaming tested on 2.1.347 for Windows |
| Codex | Hook | Yes, if the `set_thread_title` tool is available; otherwise it gives you a title to paste into `/rename` | Not yet in the real app |
| Antigravity | Hook | Yes, through Antigravity's local service, which is not a documented interface | Not yet in the real app |
| Other agents that read `SKILL.md` | No, ask it to name the chat | If the agent has a rename tool | No |

## Install

You need [Node.js](https://nodejs.org) 20 or later.

```
git clone https://github.com/Aisland-SJL/chat-titler.git
cd chat-titler
node install.mjs
```

This copies the skill and adds the hook for each agent it finds. To pick agents yourself, run `node install.mjs claude codex antigravity` with the ones you want. Add `--dry-run` to see the changes first. Your other settings are kept, and each settings file is backed up before it changes.

- **Codex:** open `/hooks` and trust the new hook.
- **Antigravity:** restart the app.

To update, run `git pull` and `node install.mjs` again. To remove everything, run `node install.mjs --uninstall` and delete the `.chat-titler` folder in your home folder.

## Change the language

Tell the agent "use Chinese chat titles from now on", or run:

```
node skills/chat-titler/scripts/chat-titler.mjs lang zh
```

| Value | Effect |
| :- | :- |
| `en`, `zh` or another language code | Always use this language |
| `ask` | Ask in every new chat |
| `unset` | Ask once more, then remember |

## Make it yours

The title style lives in section 3 of [SKILL.md](skills/chat-titler/SKILL.md), in plain English. The length limits are at the top of [chat-titler.mjs](skills/chat-titler/scripts/chat-titler.mjs). Run `node install.mjs` after a change, and `node --test` to check the code.

## Privacy

Everything stays on your computer. The script stores only your language choice and any title waiting to be applied, and contacts nothing except Antigravity's service on your own machine.

## License

[MIT](LICENSE)
