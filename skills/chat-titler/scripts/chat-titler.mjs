#!/usr/bin/env node
// chat-titler helper: validates and applies titles, stores the language
// preference, and answers each agent's hooks. No dependencies. Node.js 20+.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAX_WIDTH = 24; // a Chinese character counts as 2
const MAX_WORDS = 4;

const dataDir = () => process.env.CHAT_TITLER_HOME || path.join(os.homedir(), '.chat-titler');
const configFile = () => path.join(dataDir(), 'config.json');
const pendingFile = (id) => path.join(dataDir(), 'pending', `${String(id).replace(/[^\w-]/g, '_')}.json`);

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

// ---------- applying a title ----------

async function renameAntigravity(title, env) {
  const address = env.ANTIGRAVITY_LS_ADDRESS.replace(/\/$/, '');
  const base = /^https?:\/\//.test(address) ? address : `http://${address}`;
  const res = await fetch(`${base}/product.v1.ConversationService/UpdateConversation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Connect-Protocol-Version': '1',
      'x-antigravity-csrf-token': env.ANTIGRAVITY_CSRF_TOKEN,
    },
    body: JSON.stringify({ conversationId: env.ANTIGRAVITY_CONVERSATION_ID, annotations: { title } }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export async function applyTitle(title, env = process.env) {
  const manual = `MANUAL  Ask the user to rename this chat to: ${title}`;
  if (env.ANTIGRAVITY_LS_ADDRESS && env.ANTIGRAVITY_CSRF_TOKEN && env.ANTIGRAVITY_CONVERSATION_ID) {
    try {
      await renameAntigravity(title, env);
      return `RENAMED  ${title}`;
    } catch (err) {
      return `${manual}\n(Antigravity refused the rename: ${err.message})`;
    }
  }
  if (env.CLAUDE_CODE_SESSION_ID) {
    // Claude Code lets only a hook set the title, so leave it for the next one.
    writeJson(pendingFile(env.CLAUDE_CODE_SESSION_ID), { title });
    return `QUEUED  ${title}  (needs the chat-titler hook; appears with the user's next message)`;
  }
  return manual;
}

// ---------- language preference ----------

export function getLanguage() {
  return readJson(configFile())?.language || 'unset';
}

function setLanguage(value) {
  if (value !== 'unset' && !/^[a-z]{2,3}(-[a-z0-9]+)*$/i.test(value)) return false;
  const config = readJson(configFile()) || {};
  if (value === 'unset') delete config.language;
  else config.language = value;
  writeJson(configFile(), config);
  return true;
}

// ---------- hooks ----------

function newChatNote() {
  const language = getLanguage();
  const saved = {
    unset: 'not chosen yet (unset)',
    ask: 'ask, meaning the user wants to choose for every chat',
  }[language] || language;
  const skill = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'SKILL.md');
  return [
    'The user installed the chat-titler skill so that each new chat gets a short title such as "💻 PC-Bot".',
    'This is a new chat and it has no title yet.',
    `Saved title language: ${saved}.`,
    `The chat-titler skill covers naming it when the user's first message arrives, including when to ask them first. It is at ${skill}.`,
    'It does not apply when no user is present to answer, such as scheduled runs and subagents.',
  ].join(' ');
}

function takePending(id) {
  const file = pendingFile(id);
  const title = readJson(file)?.title;
  fs.rmSync(file, { force: true });
  return title;
}

/** Returns what the hook should print, or null to stay silent. */
export function runHook(agent, input, env = process.env) {
  if (agent === 'antigravity') {
    return { injectSteps: [{ systemMessage: { systemMessage: newChatNote() } }] };
  }

  const hookEventName = input.hook_event_name;
  const isNew = hookEventName === 'SessionStart' && ['startup', 'clear'].includes(input.source);

  if (agent === 'claude') {
    if (env.CLAUDE_CODE_ENTRYPOINT === 'sdk-cli') return null; // claude -p: nobody to ask
    if (!isNew) {
      const sessionTitle = input.session_id && takePending(input.session_id);
      return sessionTitle ? { hookSpecificOutput: { hookEventName, sessionTitle } } : null;
    }
    if (input.session_title) return null; // the user already named it
  }

  return isNew ? { hookSpecificOutput: { hookEventName, additionalContext: newChatNote() } } : null;
}

// ---------- command line ----------

const USAGE = `Usage:
  chat-titler.mjs set "<emoji> <phrase>"   check a title and apply it to this chat
  chat-titler.mjs check "<emoji> <phrase>" only check the format
  chat-titler.mjs lang [en|zh|ask|unset]   show or save the title language
  chat-titler.mjs hook <claude|codex|antigravity>   used by the agent's hooks`;

async function main([command, ...args]) {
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
    const { ok, title, problems } = checkTitle(args.join(' '));
    if (!ok) {
      console.log(`INVALID  ${problems.join('; ')}`);
      return 2;
    }
    console.log(command === 'set' ? await applyTitle(title) : `OK  ${title}`);
    return 0;
  }
  if (command === 'lang') {
    if (args[0] && !setLanguage(args[0])) {
      console.log('INVALID  use a language code such as en or zh, or ask, or unset');
      return 2;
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
