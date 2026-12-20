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

Do the naming silently. About the title, the user should see only the receipt and the few lines this skill tells you to write, never the steps or your thinking about them, not even in a short aside. This doesn't limit what you write about their task.

## New chat

1. **Check that the user hasn't named it.** If they have, stop here: no title and no questions.
   - Claude desktop app: look at `label` from `get_session` with `session_id: "self"`. It says who wrote the title: `auto-generated title` is the app, and `title set by an agent` is an AI, such as the session that started this chat. Carry on in both cases. With no such note, the user wrote it.
   - Codex and Antigravity: these apps title new chats themselves and don't show who wrote a title. Carry on even if there is one, unless the user said they named the chat. In Codex, get the current title from `list_threads`, if you have it, and pass it to the script with `--from`.
   - Elsewhere the script checks for you.
2. **Find the topic** in the user's first message.
   - **Clear:** you can say what the chat is for in a few words. Don't ask about it.
   - **Unclear:** a greeting, a bare "continue", a file or link with no goal, or several unrelated things. Ask one short question in the user's language, such as "What is the main thing you want this chat to solve?" / "这个对话主要想解决什么问题？". When they answer, repeat step 1, because they may have named the chat meanwhile, and then name it. If the answer is still vague, don't ask again: use the best label you can.
3. **Write the title and apply it**, as described below.

Never hold up the user's task for a title. If the topic is unclear but there is something to do, do it first and ask at the end. When the topic is clear, name the chat first because it is quick, then do the task in the same turn.

If nobody is there to answer (a scheduled run, a script, or a subagent working inside another chat), don't ask anything and don't name the chat.

**A chat that another session started for the user is a real chat,** even though its first message is a task from that session. The user finds it in their sidebar, so name it from that task before you start on it. Don't put questions to that session: if the topic is unclear, use the best label you can, and if no title language is saved, use the language of the task.

## When the user asks

| They want | Do this |
| :- | :- |
| A new title ("rename this chat", "跑题了，重新起个名") | Read the whole conversation, title what the user is working on now (if they say it drifted, the newer topic), and add `--requested`. Don't ask about the topic unless two are equally likely. |
| A title they give you ("call it PC-Bot") | Use their words exactly, even a full sentence, with a fitting emoji in front if they gave none, and add `--exact`. The style rules below don't apply. |
| The old title back ("换回原来的名字") | Run `node SCRIPT undo`, then follow "Apply the title". |

## Title language

The chat-titler note gives the saved choice, including `unset`. If there is no note or it doesn't say, run `node SCRIPT lang`.

- **A language code:** use it, even if the chat is in another language.
- **`auto`:** use the language the user writes in.
- **`unset`:** ask once, with the two finished titles as the choices, such as `💼 Job Hunting` or `💼 求职面试`. Save the answer with `node SCRIPT lang en` or `node SCRIPT lang zh`.
- **`ask`:** offer the two titles every time, and don't save the answer.

Use the agent's question tool for this if it has one. If the topic is unclear too, ask both in one plain message instead. If only the language is missing, do the user's task and put this question at the end of the reply.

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

Run `node SCRIPT set "💻 PC-Bot"`, plus `--requested` or `--exact` if one applies. If you can see the chat's title now, add `--from "<that title>"` so it can be restored later. Leave `--from` out only if that title contains double quotes, backticks or `$`.

| It prints | Do this |
| :- | :- |
| `TOOL` | Call the rename tool it names straight away. The tool may need loading first. When it has worked, show the receipt. If it fails, do what `MANUAL` says. |
| `RENAMED` or `QUEUED` | Show the receipt. |
| `TAKEN` | Pick a more specific title, as described above, and run it again. Mention the other chat just above the receipt. |
| `INVALID` | Fix what it lists and run it again. |
| `KEPT` | The chat has a title that counts as the user's. Leave it, and don't mention naming. |
| `NOTHING` | If you know the earlier title from this conversation, set it with `--exact`. Otherwise say there is none to go back to. |
| `MANUAL` | Say you can't rename the chat from here, and give the title on its own line, ready to paste into `/rename` or the title field. |

If the script can't run, use the agent's own rename tool. If there is none, do what `MANUAL` says.

Write everything you tell the user in the language of the chat, whatever language the title is in.

## Show the receipt

The receipt is how the user sees that chat-titler did this. The script prints it under `RECEIPT`, ready to copy:

```
Chat named:

💻 𝗣𝗖-𝗕𝗼𝘁

------------------------------------
                      🏷️ Chat Titler
```

- Copy it exactly, as a code block, including the empty lines, the bold letters and the spaces before 🏷️. The script already picked the language of the first line from the user's computer, so don't translate it. Don't decorate it or add anything.
- The bold letters are for the receipt only. The chat's real title uses normal ones.
- Put it at the end of your final reply for this turn, after the answer to the user's task. If that reply ends with a question, put the receipt just above the question.
- It says everything. Don't also announce the title, explain the choice, or tell the user how to change it or bring the old one back. When renaming was all they asked for, the receipt is the whole reply.
- Never show it if the rename failed. If you renamed the chat without the script, write it yourself in the same layout.
