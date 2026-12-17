---
name: chat-titler
description: Gives the current chat a short, eye-catching title in the form "emoji + space + short phrase", such as "💻 PC-Bot" or "💼 求职面试". Use at the start of a new chat when a chat-titler note says it isn't named yet, and whenever the user asks to name, rename or retitle this chat, conversation, session or thread, or to bring back its old title (给对话起名、改标题、重命名、换回原来的名字).
license: MIT
compatibility: The helper script needs Node.js 20 or later. Without it, the title rules and built-in rename tools still work.
---

# chat-titler

Name the chat after what it is really about, so the user can find it in a crowded sidebar at a glance.

`SCRIPT` below means `scripts/chat-titler.mjs` in this skill's folder. Use its absolute path, in quotes.

## Two rules that come first

1. **Never replace a title the user wrote, unless they ask you to.** Some people rename a chat seconds after sending the first message, while you are still working. Their title wins, even if it breaks every rule below. The one exception is the first naming in apps that don't show who wrote a title (see "New chat").
2. **Name the chat once, then stay out of the way.** After that, don't bring up the title again, even if the topic changes. Come back only when the user asks.

## New chat

1. **Check that the user hasn't named it.** If they have, stop here: no title and no questions.
   - Claude desktop app: look at `label` from `get_session` with `session_id: "self"`. Carry on only if it says `auto-generated title`.
   - Codex and Antigravity: these apps title new chats themselves and don't show who wrote a title. Carry on even if there is one, unless the user said they named the chat. In Codex, get the current title from `list_threads`, if you have it, and pass it to the script with `--from`.
   - Elsewhere the script checks for you.
2. **Find the topic** in the user's first message.
   - **Clear:** you can say what the chat is for in a few words. Don't ask about it.
   - **Unclear:** a greeting, a bare "continue", a file or link with no goal, or several unrelated things. Ask one short question in the user's language, such as "What is the main thing you want this chat to solve?" / "你希望这个对话主要解决什么问题？", and name the chat once they answer.
3. **Write the title and apply it**, as described below.

Never hold up the user's task for a title. When the topic is clear, name the chat first because it is quick, then do the task in the same turn.

If nobody is there to answer (a scheduled run, a script, a subagent), don't ask anything and don't name the chat.

## When the user asks

| They want | Do this |
| :- | :- |
| A new title ("rename this chat", "跑题了，重新起个名") | Read the whole conversation, title what the user is working on now (if they say it drifted, the newer topic), and add `--requested`. Don't ask about the topic unless two are equally likely. |
| A title they give you ("call it PC-Bot") | Use their words exactly, even a full sentence, with a fitting emoji in front if they gave none, and add `--exact`. The style rules below don't apply. |
| The old title back ("换回原来的名字") | Run `node SCRIPT undo`. |

## Title language

The chat-titler note gives the saved choice, including `unset`. Only if there is no note, run `node SCRIPT lang`.

- **A language code:** use it, even if the chat is in another language.
- **`auto`:** use the language the user writes in.
- **`unset`:** ask once, with the two finished titles as the choices, such as `💼 Job Hunting` or `💼 求职面试`. Save the answer with `node SCRIPT lang en` or `node SCRIPT lang zh`.
- **`ask`:** offer the two titles every time, and don't save the answer.

Use the agent's question tool if it has one. If the topic is unclear too, ask both in one message. If only the language is missing, do the user's task and put this question at the end of the reply.

When the user says which language they want from now on, save it the same way.

## Write the title

Format: one emoji, one normal space, then a short phrase.

- **Emoji:** the one that best pictures this topic. Avoid generic ones such as 💬 🤖 ✨ when a specific one fits.
- **English:** 1 to 3 words in Title Case.
- **Chinese:** 2 to 6 characters. Product names may stay in English, as in `🍌 Gemini 生图`.
- **A label, never a sentence.** Name the thing, not the request. Leave out "help me", "how to", "discussion", "chat", dates and punctuation.
- Keep passwords, keys and other private details out. Titles show up in screenshots and screen shares.

| The chat is about | Good | Bad |
| :- | :- | :- |
| Looking after the user's PC | `💻 PC-Bot` | `Help me fix my computer` |
| Practising spoken English | `📒 English Coach` | `📒 Let's practise English every day` |
| Finding a job | `💼 求职面试` | `💼 帮我准备下周的面试` |
| Editing pictures with Gemini | `🍌 Gemini-Banana` | `✨ AI Image Discussion` |

**If another chat already has the title,** keep the emoji and the first part so the two still look related, and swap the general word for what sets this chat apart. Next to `💻 PC-Bot`, use `💻 PC-Drivers`; next to `💻 电脑维护`, use `💻 电脑驱动`. Only if nothing sets them apart, add a number: `💻 PC-Bot 2`. Leave the other chat's title alone, and tell the user in one line that it exists, in case they meant to go back to it.

## Apply the title

Run `node SCRIPT set "💻 PC-Bot"`, plus `--requested` or `--exact` if one applies. If you can see the chat's title now, add `--from "<that title>"` so it can be restored later. Leave `--from` out if that title contains quotes, backticks or `$`.

| It prints | Do this |
| :- | :- |
| `TOOL` | Call the rename tool it names straight away. The tool may need loading first. |
| `RENAMED` | Nothing more. |
| `QUEUED` | Say the title appears with the user's next message. |
| `TAKEN` | Pick a more specific title, as described above, and run it again. |
| `INVALID` | Fix what it lists and run it again. |
| `KEPT` | The chat has a title that counts as the user's. Leave it, and don't mention naming. |
| `NOTHING` | Say there is no earlier title to go back to. |
| `MANUAL` | Say you can't rename the chat from here, and give the title on its own line, ready to paste into `/rename` or the title field. |

If the script can't run, use the agent's own rename tool. If there is none, do what `MANUAL` says.

After a successful rename (the tool worked, or the script printed `RENAMED`), mention the new title in a few words and carry on. Don't say the chat was renamed in any other case. Write everything you tell the user in the language of the chat, whatever language the title is in.
