#!/usr/bin/env node
// chat-titler helper: checks and applies titles, protects titles the user wrote,
// stores the language preference, and answers each agent's hooks.
// No dependencies. Node.js 20+.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAX_WIDTH = 24; // a Chinese character counts as 2
const MAX_WORDS = 4;
const KEEP_DAYS = 90; // how long a chat's title counts as taken

const dataDir = () => process.env.CHAT_TITLER_HOME || path.join(os.homedir(), '.chat-titler');
const configFile = () => path.join(dataDir(), 'config.json');

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

// ---------- title rules ----------

const EMOJI = /^\p{RGI_Emoji}$/v;
const ANY_EMOJI = /\p{RGI_Emoji}/v;
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

export function checkTitle(input) {
  const title = String(input ?? '').trim();
  const space = title.indexOf(' ');
  let emoji = space < 0 ? title : title.slice(0, space);
  const phrase = space < 0 ? '' : title.slice(space + 1);
  const problems = [];

  // "✈" and "✈️" look the same when typed; accept both and store the full form.
  if (!EMOJI.test(emoji) && EMOJI.test(emoji + '️')) emoji += '️';

  if (!EMOJI.test(emoji)) problems.push('start with exactly one emoji, then one normal space');
  if (!phrase) problems.push('add a short phrase after the emoji');
  if (/^\s|\s{2}|[^\S ]|\p{Cc}/u.test(phrase)) problems.push('use single normal spaces only');
  if (/[。！？!?，,；;：:、…]|\.$/u.test(phrase)) problems.push('remove punctuation; a title is a label, not a sentence');
  if (ANY_EMOJI.test(phrase)) problems.push('use only one emoji');
  if (phrase.split(' ').length > MAX_WORDS) problems.push(`use at most ${MAX_WORDS} words`);
  const width = [...phrase].reduce((sum, ch) => sum + (WIDE.test(ch) ? 2 : 1), 0);
  if (width > MAX_WIDTH) problems.push(`shorten it to ${MAX_WIDTH} letters or ${MAX_WIDTH / 2} Chinese characters`);

  return { ok: problems.length === 0, title: `${emoji} ${phrase}`, problems };
}

// ---------- what we know about each chat ----------
// One small file per chat, so chats running side by side never overwrite each other:
//   current   the title last seen on the chat
//   ours      the last title chat-titler gave it; anything else was not written by us
//   previous  the title before that, for undo
//   pending   a title waiting for Claude Code's next hook

const chatsDir = () => path.join(dataDir(), 'chats');
const chatFile = (key) => path.join(chatsDir(), `${key.replace(/[^\w-]/g, '_')}.json`);
const loadChat = (key) => readJson(chatFile(key)) || {};

/** Returns false if it can't write, as in a sandbox. Titles still work, without the memory. */
function saveChat(key, chat) {
  try {
    writeJson(chatFile(key), chat);
    return true;
  } catch {
    return false;
  }
}

/** Records that chat-titler changed the title from `before` to `title`. */
const renamed = (chat, title, before) => ({ ...chat, current: title, ours: title, previous: before || chat.previous, pending: undefined });

const isUsers = (chat, title) => Boolean(title) && title !== chat.ours;

// Codex and Antigravity title new chats themselves and don't say who wrote a title.
// So the first time, ours simply replaces whatever is there (undo brings it back).
// From then on, any title that isn't ours counts as the user's.
const changedSinceOurs = (chat, title) => Boolean(chat.ours) && isUsers(chat, title);

// "💻 PC-Bot" and "🤖 pc bot" are the same name to someone scanning a sidebar.
const nameOnly = (title) => title.replace(/^\p{RGI_Emoji}\s*/v, '').toLowerCase().replace(/[\s_-]+/g, '');

function findTaken(title, ownKey) {
  if (!fs.existsSync(chatsDir())) return null;
  const own = path.basename(chatFile(ownKey));
  for (const name of fs.readdirSync(chatsDir())) {
    const file = path.join(chatsDir(), name);
    if (Date.now() - fs.statSync(file).mtimeMs > KEEP_DAYS * 86400e3) {
      try {
        fs.rmSync(file, { force: true });
      } catch {} // a sandbox may forbid it
      continue;
    }
    if (name === own) continue;
    const chat = readJson(file) || {};
    const match = [chat.current, chat.pending?.title].find((other) => other && nameOnly(other) === nameOnly(title));
    if (match) return match;
  }
  return null;
}

// ---------- the receipt ----------
// Shown to the user after a title is applied, so they can see that chat-titler did it.
// What happened, the new title in bold, then the skill's name at the bottom right.

const RECEIPT = {
  en: { named: 'Chat named:', renamed: 'Chat renamed:', undone: 'Title restored:', queued: 'New title, from your next message:' },
  zh: { named: '对话已命名：', renamed: '对话已改名：', undone: '已换回原名：', queued: '新标题，发下一条消息后生效：' },
};
const RECEIPT_WIDTH = 36;
const BRAND = '🏷️ Chat Titler';
const BRAND_WIDTH = 14; // the emoji takes two columns

// Code blocks can't hold Markdown bold, so use Unicode's own bold letters and digits.
const bold = (text) =>
  text.replace(/[A-Za-z0-9]/g, (ch) => {
    const [first, start] = ch < 'A' ? ['0', 0x1d7ec] : ch < 'a' ? ['A', 0x1d5d4] : ['a', 0x1d5ee];
    return String.fromCodePoint(start + ch.charCodeAt(0) - first.charCodeAt(0));
  });

/** The words follow the computer's language, whatever language the title is in. */
export function receipt(title, kind, locale = Intl.DateTimeFormat().resolvedOptions().locale) {
  const text = locale.startsWith('zh') ? RECEIPT.zh : RECEIPT.en;
  return [
    '',
    'RECEIPT  Once the title is applied, end your reply with this block, exactly as it is, instead of a sentence about the title:',
    '```',
    text[kind],
    '',
    bold(title),
    '',
    '-'.repeat(RECEIPT_WIDTH),
    ' '.repeat(RECEIPT_WIDTH - BRAND_WIDTH) + BRAND,
    '```',
  ].join('\n');
}

// ---------- applying a title ----------

function antigravityService(env) {
  const address = env.ANTIGRAVITY_LS_ADDRESS.replace(/\/$/, '');
  const base = /^https?:\/\//.test(address) ? address : `http://${address}`;
  const conversationId = env.ANTIGRAVITY_CONVERSATION_ID;
  const call = async (method, body) => {
    const res = await fetch(`${base}/product.v1.ConversationService/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': env.ANTIGRAVITY_CSRF_TOKEN,
      },
      body: JSON.stringify({ conversationId, ...body }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`);
    return res.json();
  };
  return {
    async title() {
      const reply = await call('GetConversation');
      return (reply.conversation ?? reply).annotations?.title || null;
    },
    rename: (title) => call('UpdateConversation', { annotations: { title } }),
  };
}

function findChat(env) {
  if (env.ANTIGRAVITY_LS_ADDRESS && env.ANTIGRAVITY_CSRF_TOKEN && env.ANTIGRAVITY_CONVERSATION_ID)
    return { agent: 'antigravity', key: `antigravity-${env.ANTIGRAVITY_CONVERSATION_ID}` };
  if (env.CLAUDE_CODE_SESSION_ID)
    return {
      agent: env.CLAUDE_CODE_ENTRYPOINT === 'claude-desktop' ? 'claude-desktop' : 'claude',
      key: `claude-${env.CLAUDE_CODE_SESSION_ID}`,
    };
  if (env.CODEX_THREAD_ID) return { agent: 'codex', key: `codex-${env.CODEX_THREAD_ID}` };
  return { agent: 'other', key: 'other' };
}

const KEPT = (title) => `KEPT  "${title}" didn't come from chat-titler, so it counts as the user's. Leave it, and don't mention naming.`;

/**
 * options.requested  the user asked for a new title, so theirs may be replaced
 * options.exact      the user dictated this title, so skip the duplicate check too
 * options.from       the chat's title now, for agents where only the model can see it
 */
export async function applyTitle(title, options = {}, env = process.env) {
  const requested = options.requested || options.exact;
  const { agent, key } = findChat(env);
  const chat = loadChat(key);
  const kind = options.undone ? 'undone' : chat.ours ? 'renamed' : 'named';

  if (!options.exact) {
    const taken = findTaken(title, key);
    if (taken) return `TAKEN  Another chat is already called "${taken}". Make this title more specific and try again.`;
  }

  if (agent === 'antigravity') {
    try {
      const service = antigravityService(env);
      const now = await service.title();
      if (!requested && changedSinceOurs(chat, now)) return KEPT(now);
      await service.rename(title);
      saveChat(key, renamed(chat, title, now));
      return `RENAMED  ${title}\n${receipt(title, kind)}`;
    } catch (err) {
      return `MANUAL  ${title}  (Antigravity refused the rename: ${err.message})`;
    }
  }

  if (agent === 'claude') {
    // Claude Code lets only a hook set the title, so leave it for the next one.
    if (!requested && isUsers(chat, chat.current)) return KEPT(chat.current);
    const pending = { title, requested: Boolean(requested), before: chat.current ?? null };
    if (!saveChat(key, { ...chat, pending })) return `MANUAL  ${title}`;
    return `QUEUED  ${title}  (appears with the user's next message, unless they name the chat first)\n${receipt(title, 'queued')}`;
  }

  if (agent === 'claude-desktop' || agent === 'codex') {
    if (agent === 'codex' && !requested && changedSinceOurs(chat, options.from)) return KEPT(options.from);
    saveChat(key, renamed(chat, title, options.from));
    const tool = agent === 'codex' ? 'set_thread_title without threadId' : 'set_session_title with session_id "self"';
    return `TOOL  ${title}  (apply it now with ${tool})\n${receipt(title, kind)}`;
  }

  return `MANUAL  ${title}`;
}

export async function undo(options = {}, env = process.env) {
  const { previous } = loadChat(findChat(env).key);
  if (!previous) return 'NOTHING  No earlier title is saved for this chat.';
  return applyTitle(previous, { ...options, exact: true, undone: true }, env);
}

// ---------- language preference ----------

export function getLanguage() {
  return readJson(configFile())?.language || 'unset';
}

export function setLanguage(value) {
  if (!['auto', 'ask', 'unset'].includes(value) && !/^[a-z]{2,3}(-[a-z0-9]+)*$/i.test(value)) return false;
  const config = readJson(configFile()) || {};
  if (value === 'unset') delete config.language;
  else config.language = value;
  writeJson(configFile(), config);
  return true;
}

// ---------- hooks ----------

/** For Claude Code and Antigravity. Codex gets a note in its AGENTS.md from the installer. */
function newChatNote(agent) {
  const language = getLanguage();
  const saved = {
    unset: 'not chosen yet (unset)',
    auto: 'auto, meaning the language the user writes in',
    ask: 'ask, meaning the user wants to choose for every chat',
  }[language] || language;
  const skill = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'SKILL.md');
  return [
    'The user installed the chat-titler skill so that each new chat gets a short title such as "💻 PC-Bot".',
    agent === 'claude'
      ? 'This is a new chat and the user has not named it yet. A title they write themselves always stays. If another session started this chat for the user, it still gets a title: the one it came with is from that session, not from the user.'
      : 'This is a new chat. If it already has a title, that is normally an automatic one from the app, which chat-titler replaces.',
    `Saved title language: ${saved}.`,
    `The chat-titler skill covers naming it when the first message arrives, including when to ask the user first. It is at ${skill}.`,
    'It does not apply to scheduled or scripted runs.',
  ].join(' ');
}

/**
 * Claude Code passes `session_title` only when someone set a title, never for its own
 * generated one. Comparing it with the title from when ours was queued shows whether
 * the user renamed the chat in the meantime. If they did, ours is dropped, and the
 * model is told once that there is nothing left to name or ask.
 */
function claudePrompt(input) {
  const key = `claude-${input.session_id}`;
  const chat = loadChat(key);
  const now = input.session_title || null;
  const { pending } = chat;

  if (pending && now === pending.before && (pending.requested || !isUsers(chat, now))) {
    saveChat(key, renamed(chat, pending.title, now));
    return { sessionTitle: pending.title };
  }
  const justNamed = now !== (chat.current ?? null) && isUsers(chat, now) && !chat.ours;
  if (pending || now !== (chat.current ?? null)) saveChat(key, { ...chat, current: now, pending: undefined });
  return justNamed ? { additionalContext: `The user named this chat "${now}" themselves, so chat-titler has nothing to name or ask here.` } : null;
}

// Whether a message may be asking for a new chat title. It only adds a hint, so a wrong
// guess is harmless, but long messages must mention the chat to keep those rare.
const RENAME = /(改|换|換|起|取|命).{0,6}名|标题|標題|\b(re)?(name|title)\b|(对话|對話|会话|會話|聊天).{0,6}叫|\bcall (this|the|our)\b/i;
const CHAT = /对话|對話|会话|會話|聊天|\b(chat|conversation|session|thread)\b/i;
const mayWantTitle = (text) => RENAME.test(text) && (CHAT.test(text) || text.length <= 20);
const TITLE_HINT = "If the user is asking to change this chat's title, the chat-titler skill covers it.";

/** Returns what the hook should print, or null to stay silent. */
export function runHook(agent, input, env = process.env) {
  if (agent === 'antigravity') {
    return { injectSteps: [{ systemMessage: { systemMessage: newChatNote(agent) } }] };
  }

  if (agent !== 'claude' || env.CLAUDE_CODE_ENTRYPOINT === 'sdk-cli') return null; // claude -p: nobody to ask

  // The desktop app tells the model who set a title, which is more reliable than
  // `session_title`, so there the hook doesn't look at it.
  const desktop = env.CLAUDE_CODE_ENTRYPOINT === 'claude-desktop';
  const hookEventName = input.hook_event_name;

  if (hookEventName === 'UserPromptSubmit') {
    const result = { ...(!desktop && input.session_id && claudePrompt(input)) };
    if (mayWantTitle(input.prompt ?? '')) result.additionalContext = TITLE_HINT;
    return Object.keys(result).length ? { hookSpecificOutput: { hookEventName, ...result } } : null;
  }
  const isNew = hookEventName === 'SessionStart' && ['startup', 'clear'].includes(input.source);
  if (!isNew || (input.session_title && !desktop)) return null; // old, or already named by the user
  return { hookSpecificOutput: { hookEventName, additionalContext: newChatNote(agent) } };
}

// ---------- command line ----------

const USAGE = `Usage:
  chat-titler.mjs set "<emoji> <phrase>" [--requested | --exact] [--from "<current title>"]
      check a title, apply it to this chat and print a receipt
      --requested  the user asked for a new title
      --exact      the user gave this exact title
  chat-titler.mjs undo [--from "<current title>"]   go back to the title before
  chat-titler.mjs check "<emoji> <phrase>"          only check the format
  chat-titler.mjs lang [en|zh|auto|ask|unset]       show or save the title language
  chat-titler.mjs hook <claude|antigravity>         used by the agent's hooks`;

function parseTitleArgs(args) {
  const options = {};
  const words = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--requested') options.requested = true;
    else if (args[i] === '--exact') options.exact = true;
    else if (args[i] === '--from') options.from = args[++i];
    else if (args[i].startsWith('--')) options.unknown = args[i];
    else words.push(args[i]);
  }
  return { text: words.join(' '), options };
}

async function main([command, ...args]) {
  if (['set', 'check', 'undo'].includes(command)) {
    const { unknown } = parseTitleArgs(args).options;
    if (unknown) {
      console.log(`INVALID  there is no option ${unknown}; leave it out`);
      return 2;
    }
  }
  if (command === 'hook') {
    // A naming helper must never break a chat: on any error, print nothing.
    try {
      const output = runHook(args[0], JSON.parse(fs.readFileSync(0, 'utf8')));
      if (output) console.log(JSON.stringify(output));
      else if (args[0] === 'antigravity') console.log('{}');
    } catch {}
    return 0;
  }
  if (command === 'set' || command === 'check') {
    const { text, options } = parseTitleArgs(args);
    let { ok, title, problems } = checkTitle(text);
    if (options.exact) {
      // The user's own words win over the style rules.
      title = text.replace(/\s+/g, ' ').trim();
      ok = title !== '';
    }
    if (!ok) {
      console.log(`INVALID  ${problems.join('; ')}`);
      return 2;
    }
    console.log(command === 'set' ? await applyTitle(title, options) : `OK  ${title}`);
    return 0;
  }
  if (command === 'undo') {
    console.log(await undo(parseTitleArgs(args).options));
    return 0;
  }
  if (command === 'lang') {
    try {
      if (args[0] && !setLanguage(args[0])) {
        console.log('INVALID  use a language code such as en or zh, or auto, ask or unset');
        return 2;
      }
    } catch (err) {
      console.log(`FAILED  could not save the language (${err.message})`);
      return 1;
    }
    console.log(getLanguage());
    return 0;
  }
  console.log(USAGE);
  return command ? 2 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
