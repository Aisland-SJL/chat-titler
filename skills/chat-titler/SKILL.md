---
name: chat-titler
description: Gives the current chat a short, eye-catching title in the form "emoji + space + short phrase", such as "💻 PC-Bot" or "💼 求职面试". Use at the start of every new chat, when a chat-titler note says the chat has no title yet, and whenever the user asks to name, rename or retitle this chat, conversation, session or thread (给对话起名、改标题、重命名对话).
license: MIT
compatibility: The helper script needs Node.js 20 or later. Without it, the title rules and host rename tools still work.
---

# chat-titler

Name the chat after what it is really about, so the user can find it in a crowded sidebar at a glance.

`SCRIPT` below means `scripts/chat-titler.mjs` in this skill's folder. Use its absolute path.

## 1. Find the core topic

Read the user's first message. For a chat already under way, read the whole conversation, because the topic has often moved since the first message.

- **Clear:** you can say what the chat is for in a few words. Don't ask about the topic.
- **Unclear:** a greeting, a bare "continue", a file or link with no goal, or several unrelated things. Ask one short question in the user's language, such as "What is the main thing you want this chat to solve?" / "你希望这个对话主要解决什么问题？", and name the chat once they answer.

Never hold up the user's task for a title. When the topic is clear, name the chat first because it is quick, then do the task in the same turn. If only the language is missing, do the task and put the language question at the end of the reply.

If nobody is there to answer (a scheduled run, a script, a subagent), don't ask anything and don't name the chat.

## 2. Settle the language

The chat-titler note gives the saved preference, including `unset`. Only if there is no note, run `node SCRIPT lang`.

- **A language is saved:** use it, even if the chat is in another language.
- **`unset`:** ask once, and offer the two finished titles as the choices, such as `💼 Job Hunting` or `💼 求职面试`. Save the answer with `node SCRIPT lang en` or `node SCRIPT lang zh`, so later chats skip this question.
- **`ask`:** the user wants to choose every time. Offer the two titles, and don't save the answer.

When the topic is unclear too, ask both questions in one message. Use the agent's question tool if it has one.

## 3. Write the title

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

## 4. Apply the title

Use the first option that this agent has:

1. **A built-in tool that renames the current chat.** It may need loading first.
   - Claude desktop app: `set_session_title` with `session_id: "self"`
   - Codex: `set_thread_title` without `threadId`
2. **The script:** `node SCRIPT set "💻 PC-Bot"`. It checks the format and prints one of these:
   - `RENAMED`: done.
   - `QUEUED`: the title appears when the user sends their next message.
   - `MANUAL`: this agent can't be renamed from here. Go to option 3.
   - `INVALID`: fix what it lists and run it again.
3. **The user**, also when the script can't run: say you can't rename the chat from here, and give them the title on its own line, ready to paste into `/rename` or the chat's title field.

Then mention the title in a few words, in the language of the chat, and carry on. Say the chat was renamed only if the tool succeeded or the script printed `RENAMED`.

If the user doesn't like the title, offer up to three others. Never replace a title the user wrote unless they ask. A title the app generated is fine to replace.
