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
const { checkTitle, applyTitle, undo, receipt } = await import(`file://${script.replaceAll('\\', '/')}`);

function sandbox() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-titler-'));
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home };
  const run = (file, args, { input = '', extra = {} } = {}) =>
    spawnSync(process.execPath, [file, ...args], { env: { ...env, ...extra }, input, encoding: 'utf8' });
  const hook = (agent, input, extra) => run(script, ['hook', agent], { input: JSON.stringify(input), extra }).stdout;
  return { home, env, run, hook };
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
  assert.equal(lang('auto'), 'auto');
  assert.equal(lang('unset'), 'unset');
});

test('Claude Code: note on a new chat, title on the next message, once', () => {
  const { run, hook } = sandbox();
  const session_id = 'abc-123';
  run(script, ['lang', 'en']);
  const start = { session_id, hook_event_name: 'SessionStart', source: 'startup' };
  assert.match(JSON.parse(hook('claude', start)).hookSpecificOutput.additionalContext, /has not named it yet.*another session started this chat.*language: en\./);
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

test('the Antigravity note uses its own shape', () => {
  const { hook, run } = sandbox();
  const antigravity = JSON.parse(hook('antigravity', { conversationId: 'x', hookEventName: 'SessionStart' }));
  assert.match(antigravity.injectSteps[0].systemMessage.systemMessage, /automatic one from the app.*unset/);
  assert.match(run(script, ['set', '💻 PC-Bot']).stdout, /^MANUAL/);
});

test('a broken hook input stays silent and succeeds', () => {
  const result = sandbox().run(script, ['hook', 'claude'], { input: 'not json' });
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', '']);
});

// A terminal Claude Code chat: `say` sends a message and returns the title the hook
// sets, `set` is the model running the script.
function claudeChat(box, id) {
  const extra = { CLAUDE_CODE_SESSION_ID: id };
  return {
    say(session_title) {
      const out = box.hook('claude', { session_id: id, hook_event_name: 'UserPromptSubmit', prompt: 'x', session_title });
      const { sessionTitle, additionalContext } = out ? JSON.parse(out).hookSpecificOutput : {};
      return sessionTitle ?? (additionalContext ? 'NOTE' : null);
    },
    set: (...args) => box.run(script, ['set', ...args], { extra }).stdout.split('  ')[0].trim(),
    undo: () => box.run(script, ['undo'], { extra }).stdout.split('  ')[0].trim(),
  };
}

test('a title the user writes before ours arrives always wins', () => {
  const chat = claudeChat(sandbox(), 'a');
  assert.equal(chat.say(), null);
  assert.equal(chat.set('💻 PC-Bot'), 'QUEUED');
  assert.equal(chat.say('my own name'), 'NOTE'); // tells the model once, then stays quiet
  assert.equal(chat.say('my own name'), null);
  assert.equal(chat.set('💻 PC-Bot'), 'KEPT');
});

test('a title the user writes over ours wins too, until they ask for a new one', () => {
  const chat = claudeChat(sandbox(), 'a');
  chat.say();
  chat.set('💻 PC-Bot');
  assert.equal(chat.say(), '💻 PC-Bot');
  assert.equal(chat.say('my own name'), null);
  assert.equal(chat.set('🎮 Game Assistant'), 'KEPT');

  assert.equal(chat.set('🎮 Game Assistant', '--requested'), 'QUEUED');
  assert.equal(chat.say('my own name'), '🎮 Game Assistant');
  assert.equal(chat.say('🎮 Game Assistant'), null);

  assert.equal(chat.undo(), 'QUEUED');
  assert.equal(chat.say('🎮 Game Assistant'), 'my own name');
});

test('even a requested title gives way if the user renames the chat first', () => {
  const chat = claudeChat(sandbox(), 'a');
  chat.say('old');
  assert.equal(chat.set('💻 PC-Bot', '--requested'), 'QUEUED');
  assert.notEqual(chat.say('typed it myself'), '💻 PC-Bot');
});

test('undo without an earlier title says so', () => {
  assert.equal(claudeChat(sandbox(), 'a').undo(), 'NOTHING');
});

test('duplicate titles are caught across chats, but dictated ones are used as given', () => {
  const box = sandbox();
  const [first, second] = [claudeChat(box, 'a'), claudeChat(box, 'b')];
  assert.equal(first.set('💻 PC-Bot'), 'QUEUED');
  assert.equal(first.set('💻 PC-Bot'), 'QUEUED');
  assert.equal(second.set('🤖 PC Bot'), 'TAKEN');
  assert.equal(second.set('💻 PC-Drivers'), 'QUEUED');
  assert.equal(second.set('💻 PC-Bot', '--exact'), 'QUEUED');
  assert.equal(second.set('💻 What should I cook tonight, really?', '--exact'), 'QUEUED');
});

test('the receipt says what happened and shows the title in bold', () => {
  const block = (...args) => receipt(...args).match(/\n```\n([^]*)\n```$/)[1].split('\n');
  assert.deepEqual(block('💻 PC-Bot 2', 'named', 'en-US'), [
    'Chat named:',
    '',
    '💻 𝗣𝗖-𝗕𝗼𝘁 𝟮',
    '',
    '-'.repeat(36),
    ' '.repeat(22) + '🏷️ Chat Titler',
  ]);
  assert.deepEqual(block('💼 求职 Az az', 'renamed', 'zh-CN').slice(0, 3), ['对话已改名：', '', '💼 求职 𝗔𝘇 𝗮𝘇']);
  assert.equal(block('💼 求职', 'undone', 'fr')[0], 'Title restored:');

  const { run } = sandbox();
  const chat = (id, entrypoint, ...args) =>
    run(script, args, { extra: { CLAUDE_CODE_SESSION_ID: id, CLAUDE_CODE_ENTRYPOINT: entrypoint } }).stdout;
  const desktop = 'claude-desktop';
  const first = chat('a', desktop, 'set', '💻 PC-Bot', '--from', 'Fix PC');
  assert.match(first, /^TOOL {2}💻 PC-Bot /); // the rename tool gets normal letters
  assert.match(first, /Chat named|对话已命名/);
  assert.match(chat('a', desktop, 'set', '💻 PC-Drivers', '--requested'), /Chat renamed|对话已改名/);
  assert.match(chat('a', desktop, 'undo'), /Title restored|已换回原名/);
  assert.match(chat('c', 'cli', 'set', '💼 求职面试'), /next message:|发下一条消息后生效：/);
  assert.doesNotMatch(chat('d', desktop, 'set', '💼 求职面试'), /RECEIPT/); // TAKEN
  assert.match(chat('d', desktop, 'set', '🎮 Game Guide', '--nope'), /^INVALID .*--nope/);
});

test('a hint appears when the user asks for a title, in any wording', () => {
  const { hook } = sandbox();
  const desktop = { CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' };
  const hinted = (prompt, extra) =>
    /chat-titler skill covers/.test(hook('claude', { session_id: 'a', hook_event_name: 'UserPromptSubmit', prompt }, extra));
  for (const prompt of ['给本对话改个名字', '跑题了，重新改个名字', '换回原来的名字', '换个名字', '这个对话就叫 PC-Bot', '标题太长了', 'Rename this chat', 'give this conversation a better title', 'call this chat PC-Bot'])
    for (const extra of [{}, desktop]) assert.ok(hinted(prompt, extra), prompt);
  for (const prompt of ['你好', '帮我看看我这电脑有没有D盘', 'Fix the login bug', '把 photos 文件夹里所有照片按拍摄日期重新命名，格式是年月日加序号'])
    assert.ok(!hinted(prompt, desktop), prompt);
});

test('Claude desktop and Codex are told to use their own tool', () => {
  const { run, hook } = sandbox();
  const desktop = { CLAUDE_CODE_SESSION_ID: 'd', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' };
  const prompt = { session_id: 'd', hook_event_name: 'UserPromptSubmit', session_title: 'made by the app' };
  assert.equal(hook('claude', prompt, desktop), '');
  assert.match(run(script, ['set', '💻 PC-Bot', '--from', 'Fix PC'], { extra: desktop }).stdout, /^TOOL .*set_session_title/);
  assert.match(run(script, ['undo', '--from', '💻 PC-Bot'], { extra: desktop }).stdout, /^TOOL {2}Fix PC /);

  const codex = { CODEX_THREAD_ID: 'c' };
  const codexRun = (...args) => run(script, args, { extra: codex }).stdout;
  assert.match(codexRun('set', '📒 English Coach', '--from', 'Practise English'), /^TOOL .*set_thread_title/);
  assert.match(codexRun('set', '🎮 Game Assistant', '--from', 'my own name'), /^KEPT/);
  assert.match(codexRun('set', '🎮 Game Assistant', '--from', 'my own name', '--requested'), /^TOOL/);
  assert.match(codexRun('undo', '--from', '🎮 Game Assistant'), /^TOOL {2}my own name /);
});

test('Antigravity: replaces the first title, then respects the user\'s', async () => {
  const { home } = sandbox();
  process.env.CHAT_TITLER_HOME = path.join(home, 'data');
  let title = 'made by the app';
  let fail = false;
  const tokens = new Set();
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    body = JSON.parse(body);
    tokens.add(req.headers['x-antigravity-csrf-token']);
    assert.equal(body.conversationId, 'c1');
    if (req.url === '/product.v1.ConversationService/UpdateConversation') title = body.annotations.title;
    else assert.equal(req.url, '/product.v1.ConversationService/GetConversation');
    res.writeHead(fail ? 500 : 200).end(JSON.stringify({ conversation: { annotations: { title } } }));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const env = { ANTIGRAVITY_LS_ADDRESS: `127.0.0.1:${server.address().port}`, ANTIGRAVITY_CSRF_TOKEN: 't', ANTIGRAVITY_CONVERSATION_ID: 'c1' };
  try {
    assert.match(await applyTitle('💻 PC-Bot', {}, env), /^RENAMED/);
    assert.equal(title, '💻 PC-Bot');
    assert.match(await undo({}, env), /^RENAMED/);
    assert.equal(title, 'made by the app');
    title = 'my own name';
    assert.match(await applyTitle('🎮 Game Assistant', {}, env), /^KEPT/);
    assert.equal(title, 'my own name');
    assert.match(await applyTitle('🎮 Game Assistant', { requested: true }, env), /^RENAMED/);
    assert.match(await undo({}, env), /^RENAMED/);
    assert.equal(title, 'my own name');
    assert.deepEqual([...tokens], ['t']);
    fail = true;
    assert.match(await applyTitle('💻 PC-Bot', { requested: true }, env), /^MANUAL/);
  } finally {
    server.close();
    delete process.env.CHAT_TITLER_HOME;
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
  assert.match(fs.readFileSync(file('.codex/AGENTS.md'), 'utf8'), /set_thread_title[^]*SKILL\.md/);
  assert.ok(!fs.existsSync(file('.codex/hooks.json')));
  assert.ok(read('.gemini/config/hooks.json')['chat-titler']);
  for (const dir of ['.claude/skills', '.agents/skills', '.gemini/config/skills'])
    assert.ok(fs.existsSync(file(dir, 'chat-titler/scripts/chat-titler.mjs')));

  run(installer, ['--uninstall']);
  assert.deepEqual(read('.claude/settings.json'), mine);
  assert.deepEqual(read('.gemini/config/hooks.json'), { other: { enabled: false } });
  assert.ok(!fs.existsSync(file('.claude/skills/chat-titler')));
  assert.ok(!fs.existsSync(file('.codex/AGENTS.md')));
});

test('installer adds its note to the Codex instructions without touching the rest', () => {
  for (const [name, mine] of [['AGENTS.md', '# Mine\n\nBe brief.\n'], ['AGENTS.md', '# Mine\r\nBe brief.\r\n'], ['AGENTS.override.md', 'Only this.\n']]) {
    const { home, run } = sandbox();
    const codex = (file) => path.join(home, '.codex', file);
    const read = (file) => fs.readFileSync(codex(file), 'utf8');
    const install = (...args) => assert.equal(run(path.join(root, 'install.mjs'), ['codex', '--lang', 'en', ...args]).status, 0);
    fs.mkdirSync(codex(''), { recursive: true });
    fs.writeFileSync(codex(name), mine);
    const other = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo hi' }] }] } };
    const old = { type: 'command', command: 'node "x/chat-titler.mjs" hook codex' };
    fs.writeFileSync(codex('hooks.json'), JSON.stringify({ hooks: { ...other.hooks, SessionStart: [{ hooks: [old] }] } }));

    install();
    assert.deepEqual(JSON.parse(read('hooks.json')), other); // the old hook is gone
    const once = read(name);
    assert.ok(once.startsWith(mine) && once.includes('chat-titler:start'));
    assert.equal(/[^\r]\n/.test(once), !mine.includes('\r')); // keeps the file's line endings
    fs.writeFileSync(codex(name), once + 'Added later.\n');
    install();
    assert.equal(read(name), once + 'Added later.\n');
    fs.writeFileSync(codex(name), once);
    install('--uninstall');
    assert.equal(read(name), mine);
  }
});

test('titles still work where nothing can be saved', () => {
  const { home, run } = sandbox();
  fs.writeFileSync(path.join(home, 'file'), '');
  const extra = { CHAT_TITLER_HOME: path.join(home, 'file', 'x') };
  assert.match(run(script, ['set', '💻 PC-Bot'], { extra: { ...extra, CODEX_THREAD_ID: 'c' } }).stdout, /^TOOL/);
  assert.match(run(script, ['set', '💻 PC-Bot'], { extra: { ...extra, CLAUDE_CODE_SESSION_ID: 'c' } }).stdout, /^MANUAL/);
  assert.match(run(script, ['lang', 'en'], { extra }).stdout, /^FAILED/);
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

test('installer saves the language, or asks for it when none is chosen', () => {
  const { run } = sandbox();
  const installer = path.join(root, 'install.mjs');
  assert.match(run(installer, ['claude']).stdout, /Ask the user which one/);
  assert.equal(run(installer, ['claude', '--lang', 'not a language']).status, 2);
  assert.equal(run(installer, ['claude', '--lang', 'zh']).status, 0);
  assert.equal(run(script, ['lang']).stdout.trim(), 'zh');
  assert.doesNotMatch(run(installer, ['claude']).stdout, /Ask the user/);
});
