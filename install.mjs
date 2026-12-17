#!/usr/bin/env node
// Installs the chat-titler skill and its new-chat hook.
//   node install.mjs                  every agent found on this computer
//   node install.mjs claude codex     only these agents
//   node install.mjs --uninstall      remove the skill and hook again
//   node install.mjs --dry-run        show what would change
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const agents = {
  claude: {
    label: 'Claude Code',
    found: claudeHome,
    skill: path.join(claudeHome, 'skills', NAME),
    config: path.join(claudeHome, 'settings.json'),
    add(config) {
      const hook = { type: 'command', command: 'node', args: [scriptIn(this.skill), 'hook', 'claude'], timeout: 10 };
      addGroup(config, 'SessionStart', { matcher: 'startup|clear|resume', hooks: [hook] });
      addGroup(config, 'UserPromptSubmit', { hooks: [hook] });
    },
    remove: removeGroups,
    next: 'Start a new chat to try it.',
  },
  codex: {
    label: 'Codex',
    found: codexHome,
    skill: path.join(home, '.agents', 'skills', NAME),
    config: path.join(codexHome, 'hooks.json'),
    add(config) {
      const hook = { type: 'command', command: `node "${scriptIn(this.skill)}" hook codex`, timeout: 10 };
      addGroup(config, 'SessionStart', { matcher: 'startup|clear', hooks: [hook] });
    },
    remove: removeGroups,
    next: 'Open /hooks in Codex and trust the new hook, then start a new chat.',
  },
  antigravity: {
    label: 'Antigravity',
    found: geminiHome,
    skill: path.join(geminiHome, 'config', 'skills', NAME),
    config: path.join(geminiHome, 'config', 'hooks.json'),
    add(config) {
      const command = `node "${scriptIn(this.skill)}" hook antigravity`;
      config[NAME] = { SessionStart: [{ hooks: [{ type: 'command', command, timeout: 10 }] }] };
    },
    remove: (config) => delete config[NAME],
    next: 'Restart Antigravity, then start a new chat.',
  },
};

function readConfig(file) {
  if (!fs.existsSync(file)) return {};
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  return text.trim() ? JSON.parse(text) : {};
}

function apply(agent, { uninstall, dryRun }) {
  const existed = fs.existsSync(agent.config);
  const config = readConfig(agent.config); // throws on broken JSON, before anything is touched
  const before = JSON.stringify(config);
  agent.remove(config);
  if (!uninstall) agent.add(config);
  const changed = JSON.stringify(config) !== before;

  console.log(`${agent.label}\n  skill: ${agent.skill}\n  hook:  ${agent.config}${changed ? '' : ' (no change)'}`);
  if (dryRun) return;

  fs.rmSync(agent.skill, { recursive: true, force: true });
  if (!uninstall) fs.cpSync(source, agent.skill, { recursive: true });
  if (changed) {
    fs.mkdirSync(path.dirname(agent.config), { recursive: true });
    if (existed) fs.copyFileSync(agent.config, `${agent.config}.${NAME}.bak`);
    fs.writeFileSync(agent.config, JSON.stringify(config, null, 2) + '\n');
  }
  if (!uninstall) console.log(`  next:  ${agent.next}`);
}

const args = process.argv.slice(2);
const options = { uninstall: args.includes('--uninstall'), dryRun: args.includes('--dry-run') };
const named = args.filter((arg) => !arg.startsWith('--'));
const unknown = [
  ...named.filter((name) => !agents[name]),
  ...args.filter((arg) => arg.startsWith('--') && !['--uninstall', '--dry-run'].includes(arg)),
];

if (unknown.length) {
  console.error(`Unknown: ${unknown.join(', ')}. Agents: ${Object.keys(agents).join(', ')}. Options: --uninstall, --dry-run.`);
  process.exit(2);
}

const chosen = named.length ? named : Object.keys(agents).filter((name) => fs.existsSync(agents[name].found));
if (!chosen.length) console.log(`No supported agent found. Name one: ${Object.keys(agents).join(', ')}.`);

for (const name of chosen) {
  try {
    apply(agents[name], options);
  } catch (err) {
    process.exitCode = 1;
    console.error(`${agents[name].label}: skipped, could not update ${agents[name].config} (${err.message})`);
  }
}
