#!/usr/bin/env node
// Installs the chat-titler skill and tells each agent to use it in new chats.
//   node install.mjs                  every agent found on this computer
//   node install.mjs claude codex     only these agents
//   node install.mjs --lang zh        also save the title language: en, zh, auto or ask
//   node install.mjs --uninstall      undo all of this
//   node install.mjs --dry-run        show what would change
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { getLanguage, setLanguage } from './skills/chat-titler/scripts/chat-titler.mjs';

const NAME = 'chat-titler';
const home = os.homedir();
const source = path.join(path.dirname(fileURLToPath(import.meta.url)), 'skills', NAME);
const claudeHome = process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
const codexHome = process.env.CODEX_HOME || path.join(home, '.codex');
const geminiHome = path.join(home, '.gemini');

const scriptIn = (skill) => path.join(skill, 'scripts', 'chat-titler.mjs').replaceAll('\\', '/');
const isOurs = (hook) => [hook.command, ...(hook.args || [])].join(' ').includes(`${NAME}.mjs`);

// Claude Code and Codex: { hooks: { Event: [ { matcher, hooks: [...] } ] } }
function removeGroups(config) {
  for (const [event, groups] of Object.entries(config.hooks || {})) {
    const kept = groups
      .map((group) => ({ ...group, hooks: (group.hooks || []).filter((hook) => !isOurs(hook)) }))
      .filter((group) => group.hooks.length);
    if (kept.length) config.hooks[event] = kept;
    else delete config.hooks[event];
  }
  if (config.hooks && !Object.keys(config.hooks).length) delete config.hooks;
}

function addGroup(config, event, group) {
  config.hooks ??= {};
  (config.hooks[event] ??= []).push(group);
}

/** Edits a JSON settings file. Returns the new text, or the old one if nothing changes. */
function editJson(text, change) {
  const config = text.trim() ? JSON.parse(text.replace(/^\uFEFF/, '')) : {};
  const before = JSON.stringify(config);
  change(config);
  return JSON.stringify(config) === before ? text : JSON.stringify(config, null, 2) + '\n';
}

// Codex skips every hook until the user trusts it by hand, so a hook would leave most
// people with a skill that seems broken. Its global instructions file is read in every
// session without that step, so a short marked note goes there instead.
const NOTE = /(\r?\n)?<!-- chat-titler:start -->[^]*?<!-- chat-titler:end -->\r?\n?/;

function codexNote(skill) {
  return [
    '<!-- chat-titler:start -->',
    '## Chat titles',
    '',
    `When the user's first message arrives in a new chat and you have a \`set_thread_title\` tool (it may need loading first), name the chat as described under "New chat" in ${path.join(skill, 'SKILL.md')}. Codex adds its own title to new chats; replace it. Skip this for later messages, resumed chats, subagents and runs where no user can answer.`,
    '<!-- chat-titler:end -->',
  ].join('\n');
}

function editNote(text, note) {
  if (!note) return text.replace(NOTE, '');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const block = note.replaceAll('\n', eol) + eol;
  if (NOTE.test(text)) return text.replace(NOTE, (_, gap = '') => gap + block);
  const gap = !text ? '' : text.endsWith('\n') ? eol : eol + eol;
  return text + gap + block;
}

// Each agent lists the files to edit: [path, (text, installing) => new text].
const agents = {
  claude: {
    label: 'Claude Code',
    found: claudeHome,
    skill: path.join(claudeHome, 'skills', NAME),
    edits() {
      const hook = { type: 'command', command: 'node', args: [scriptIn(this.skill), 'hook', 'claude'], timeout: 10 };
      const change = (installing) => (config) => {
        removeGroups(config);
        if (!installing) return;
        addGroup(config, 'SessionStart', { matcher: 'startup|clear|resume', hooks: [hook] });
        addGroup(config, 'UserPromptSubmit', { hooks: [hook] });
      };
      return [[path.join(claudeHome, 'settings.json'), (text, installing) => editJson(text, change(installing))]];
    },
    next: 'Start a new chat to try it.',
  },
  codex: {
    label: 'Codex',
    found: codexHome,
    skill: path.join(home, '.agents', 'skills', NAME),
    edits() {
      // Codex reads only the first of these two that isn't empty.
      const override = path.join(codexHome, 'AGENTS.override.md');
      const normal = path.join(codexHome, 'AGENTS.md');
      const active = readText(override).replace(NOTE, '').trim() ? override : normal;
      const note = (file) => [file, (text, installing) => editNote(text, installing && file === active && codexNote(this.skill))];
      // Earlier versions used a hook; take it out again.
      return [note(override), note(normal), [path.join(codexHome, 'hooks.json'), (text) => editJson(text, removeGroups)]];
    },
    next: 'Start a new chat to try it.',
  },
  antigravity: {
    label: 'Antigravity',
    found: geminiHome,
    skill: path.join(geminiHome, 'config', 'skills', NAME),
    edits() {
      const command = `node "${scriptIn(this.skill)}" hook antigravity`;
      const change = (installing) => (config) => {
        delete config[NAME];
        if (installing) config[NAME] = { SessionStart: [{ hooks: [{ type: 'command', command, timeout: 10 }] }] };
      };
      return [[path.join(geminiHome, 'config', 'hooks.json'), (text, installing) => editJson(text, change(installing))]];
    },
    next: 'Restart Antigravity, then start a new chat.',
  },
};

function readText(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function apply(agent, { uninstall, dryRun }) {
  // Work out every edit first: broken JSON stops here, before anything is touched.
  const changes = agent
    .edits()
    .map(([file, edit]) => {
      const before = readText(file);
      try {
        return { file, before, after: edit(before, !uninstall) };
      } catch (err) {
        throw new Error(`${file}: ${err.message}`);
      }
    })
    .filter(({ before, after }) => after !== before);

  console.log(`${agent.label}\n  skill: ${agent.skill}`);
  for (const { file } of changes) console.log(`  edit:  ${file}`);
  if (!changes.length) console.log('  edit:  no settings to change');
  if (dryRun) return;

  fs.rmSync(agent.skill, { recursive: true, force: true });
  if (!uninstall) fs.cpSync(source, agent.skill, { recursive: true });
  for (const { file, before, after } of changes) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (before) fs.writeFileSync(`${file}.${NAME}.bak`, before);
    if (after) fs.writeFileSync(file, after);
    else fs.rmSync(file); // only our note was in it
  }
  if (!uninstall) console.log(`  next:  ${agent.next}`);
}

async function chooseLanguage(wanted) {
  if (wanted) return setLanguage(wanted);
  if (getLanguage() !== 'unset') return true;
  if (!process.stdin.isTTY) {
    // An AI agent is running this, so let it pass the question on.
    console.log(`
Title language: not chosen yet. Ask the user which one they want, then run
"node install.mjs --lang <value>" again. Otherwise the first new chat asks.
  en    English            zh   中文
  auto  match each chat    ask  ask in every new chat`);
    return true;
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`
Title language / 标题语言
  1  English
  2  中文
  3  Match each chat / 跟随对话语言
  4  Ask every time / 每次都问
Choose 1-4 (Enter to decide later / 回车以后再选): `);
  rl.close();
  const value = { 1: 'en', 2: 'zh', 3: 'auto', 4: 'ask' }[answer.trim()];
  return value ? setLanguage(value) : true;
}

const args = process.argv.slice(2);
const langAt = args.indexOf('--lang');
const lang = langAt < 0 ? null : args.splice(langAt, 2)[1] || 'missing value';
const options = { uninstall: args.includes('--uninstall'), dryRun: args.includes('--dry-run') };
const named = args.filter((arg) => !arg.startsWith('--'));
const unknown = [
  ...named.filter((name) => !agents[name]),
  ...args.filter((arg) => arg.startsWith('--') && !['--uninstall', '--dry-run'].includes(arg)),
];

if (unknown.length) {
  console.error(`Unknown: ${unknown.join(', ')}. Agents: ${Object.keys(agents).join(', ')}. Options: --lang, --uninstall, --dry-run.`);
  process.exit(2);
}

const chosen = named.length ? named : Object.keys(agents).filter((name) => fs.existsSync(agents[name].found));
if (!chosen.length) console.log(`No supported agent found. Name one: ${Object.keys(agents).join(', ')}.`);

for (const name of chosen) {
  try {
    apply(agents[name], options);
  } catch (err) {
    process.exitCode = 1;
    console.error(`${agents[name].label}: skipped, could not update ${err.message}`);
  }
}

if (!options.uninstall && !options.dryRun && !(await chooseLanguage(lang))) {
  process.exitCode = 2;
  console.error(`Title language "${lang}" isn't valid. Use en, zh, another language code, auto or ask.`);
}
