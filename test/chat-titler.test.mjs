import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(root, 'skills', 'chat-titler', 'scripts', 'chat-titler.mjs');
const { checkTitle, applyTitle } = await import(`file://${script.replaceAll('\\', '/')}`);

function sandbox() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-titler-'));
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home };
  const run = (file, args, { input = '', extra = {} } = {}) =>
    spawnSync(process.execPath, [file, ...args], { env: { ...env, ...extra }, input, encoding: 'utf8' });
  const hook = (agent, input, extra) => run(script, ['hook', agent], { input: JSON.stringify(input), extra }).stdout;
  return { home, run, hook };
}

test('accepts the titles this project was made for', () => {
  for (const title of ['💻 PC-Bot', '🍌 Gemini-Banana', '📒 English Coach', '🎮 Game Assistant', '💼 求职面试', '🍌 Gemini 生图', '👩‍💻 Code Review', '🇯🇵 Trip', '🟢 Node.js'])
    assert.deepEqual(checkTitle(title), { ok: true, title, problems: [] });
  assert.equal(checkTitle('✈ Japan Trip').title, '✈️ Japan Trip');
});

test('rejects sentences and broken formats', () => {
  for (const title of ['', 'PC-Bot', '💻', '💻PC-Bot', '💻  PC-Bot', '💻 PC-Bot 🤖', '💻🤖 PC-Bot', '1 PC-Bot', '💻 Help me fix my PC', '💼 帮我准备下周的面试，谢谢', '💼 帮我准备下周一上午的产品经理面试', '💻 Fix this.', '💻 PC\nBot'])
    assert.equal(checkTitle(title).ok, false, JSON.stringify(title));
});

test('remembers the language', () => {
  const { run } = sandbox();
  const lang = (...args) => run(script, ['lang', ...args]).stdout.trim();
  assert.equal(lang(), 'unset');
  assert.equal(lang('zh'), 'zh');
  assert.equal(lang(), 'zh');
  assert.equal(run(script, ['lang', '../x']).status, 2);
  assert.equal(lang('unset'), 'unset');
});

test('Claude Code: note on a new chat, title on the next message, once', () => {
  const { run, hook } = sandbox();
  const session_id = 'abc-123';
  run(script, ['lang', 'en']);
  const start = { session_id, hook_event_name: 'SessionStart', source: 'startup' };
  assert.match(JSON.parse(hook('claude', start)).hookSpecificOutput.additionalContext, /no title yet.*language: en\./);
  assert.equal(hook('claude', { ...start, source: 'resume' }), '');
  assert.equal(hook('claude', { ...start, session_title: 'Mine' }), '');
  assert.equal(hook('claude', start, { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }), '');

  const prompt = { session_id, hook_event_name: 'UserPromptSubmit', prompt: 'hi' };
  assert.equal(hook('claude', prompt), '');
  assert.match(run(script, ['set', '💻 PC-Bot'], { extra: { CLAUDE_CODE_SESSION_ID: session_id } }).stdout, /^QUEUED/);
  assert.equal(hook('claude', { ...prompt, session_id: 'other' }), '');
  assert.equal(JSON.parse(hook('claude', prompt)).hookSpecificOutput.sessionTitle, '💻 PC-Bot');
  assert.equal(hook('claude', prompt), '');
});

test('Codex and Antigravity notes use each agent\'s own shape', () => {
  const { hook, run } = sandbox();
  const codex = JSON.parse(hook('codex', { hook_event_name: 'SessionStart', source: 'startup' }));
  assert.match(codex.hookSpecificOutput.additionalContext, /unset/);
  const antigravity = JSON.parse(hook('antigravity', { conversationId: 'x', hookEventName: 'SessionStart' }));
  assert.match(antigravity.injectSteps[0].systemMessage.systemMessage, /chat-titler/);
  assert.match(run(script, ['set', '💻 PC-Bot']).stdout, /^MANUAL/);
});

test('a broken hook input stays silent and succeeds', () => {
  const result = sandbox().run(script, ['hook', 'claude'], { input: 'not json' });
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', '']);
});

test('Antigravity: calls the local service, and falls back when refused', async () => {
  let seen;
  let status = 200;
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    seen = { url: req.url, token: req.headers['x-antigravity-csrf-token'], body: JSON.parse(body) };
    res.writeHead(status).end('{}');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const env = { ANTIGRAVITY_LS_ADDRESS: `127.0.0.1:${server.address().port}`, ANTIGRAVITY_CSRF_TOKEN: 't', ANTIGRAVITY_CONVERSATION_ID: 'c1' };
  try {
    assert.match(await applyTitle('💻 PC-Bot', env), /^RENAMED/);
    assert.deepEqual(seen, {
      url: '/product.v1.ConversationService/UpdateConversation',
      token: 't',
      body: { conversationId: 'c1', annotations: { title: '💻 PC-Bot' } },
    });
    status = 500;
    assert.match(await applyTitle('💻 PC-Bot', env), /^MANUAL/);
  } finally {
    server.close();
  }
});

test('installer keeps other settings, is repeatable, and uninstalls cleanly', () => {
  const { home, run } = sandbox();
  const installer = path.join(root, 'install.mjs');
  const file = (...parts) => path.join(home, ...parts);
  const read = (...parts) => JSON.parse(fs.readFileSync(file(...parts), 'utf8'));
  for (const dir of ['.claude', '.codex', '.gemini/config']) fs.mkdirSync(file(dir), { recursive: true });
  const mine = { model: 'opus', hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'echo hi' }] }] } };
  fs.writeFileSync(file('.claude/settings.json'), JSON.stringify(mine));
  fs.writeFileSync(file('.gemini/config/hooks.json'), JSON.stringify({ other: { enabled: false } }));

  assert.equal(run(installer, ['--dry-run']).status, 0);
  assert.deepEqual(read('.claude/settings.json'), mine);

  run(installer, []);
  const once = read('.claude/settings.json');
  run(installer, []);
  assert.deepEqual(read('.claude/settings.json'), once);
  assert.equal(once.model, 'opus');
  assert.equal(once.hooks.SessionStart.length, 2);
  assert.ok(read('.codex/hooks.json').hooks.SessionStart);
  assert.ok(read('.gemini/config/hooks.json')['chat-titler']);
  for (const dir of ['.claude/skills', '.agents/skills', '.gemini/config/skills'])
    assert.ok(fs.existsSync(file(dir, 'chat-titler/scripts/chat-titler.mjs')));

  run(installer, ['--uninstall']);
  assert.deepEqual(read('.claude/settings.json'), mine);
  assert.deepEqual(read('.gemini/config/hooks.json'), { other: { enabled: false } });
  assert.ok(!fs.existsSync(file('.claude/skills/chat-titler')));
});

test('installer leaves a broken settings file alone', () => {
  const { home, run } = sandbox();
  const settings = path.join(home, '.claude', 'settings.json');
  fs.mkdirSync(path.dirname(settings));
  fs.writeFileSync(settings, '{ broken');
  assert.equal(run(path.join(root, 'install.mjs'), ['claude']).status, 1);
  assert.equal(fs.readFileSync(settings, 'utf8'), '{ broken');
  assert.ok(!fs.existsSync(path.join(home, '.claude', 'skills')));
});
