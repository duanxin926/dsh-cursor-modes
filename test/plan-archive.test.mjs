import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apply } from '../index.js';

const dir = mkdtempSync(join(tmpdir(), 'plan-archive-'));
let failures = 0;
function check(label, ok) {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
}

function makeCtx(extra = {}) {
  const listeners = [];
  const commands = [];
  let editorCalls = 0;
  let lastConfig = null;
  let row = { defaultMode: 'agent' };
  const ctx = {
    logger: { warn: (...a) => console.error('[warn]', ...a) },
    fiber: { entry: { id: 'dsh-cursor-modes-line' } },
    on(event, fn) {
      if (event === 'session/event') listeners.push(fn);
      return () => {};
    },
    get: (name) => (name === 'configEditor'
      ? {
          edit: async (entry, fn) => {
            editorCalls++;
            row = fn(structuredClone(row));
            lastConfig = row;
            return lastConfig;
          }
        }
      : undefined),
    agents: { list: () => [] },
    sessionProjections: { register: async () => ({ stateOf: () => ({}) }) },
    systemPrompt: { section: () => {} },
    tools: { guard: () => {}, register: () => {} },
    inject(deps, cb) {
      if (deps.includes('commands')) cb({ commands: { register: (d) => commands.push(d) } });
    },
    ...extra
  };
  return {
    ctx,
    listeners,
    commands,
    editor: () => ({ calls: editorCalls, config: lastConfig })
  };
}

function fire(listeners, type, data) {
  for (const fn of listeners) fn({}, { type, data });
}

const planV1 = '# 路由重构计划\n\n1. 拆出 router\n2. 补测试\n';
const planV2 = '# 路由重构计划\n\n1. 拆出 router（已修订）\n2. 补 e2e 测试\n';

// --- archiving -------------------------------------------------------------
const host = makeCtx();
await apply(host.ctx, { planArchiveDir: dir });

fire(host.listeners, 'tool/call', { callId: 'c1', name: 'exit_plan_mode', arguments: JSON.stringify({ plan: planV1 }) });
check('v1 writes one file', readdirSync(dir).length === 1);
check('file named after the heading', readdirSync(dir)[0] === '路由重构计划.md');

fire(host.listeners, 'tool/call', { callId: 'c2', name: 'exit_plan_mode', arguments: JSON.stringify({ plan: planV2 }) });
check('v2 overwrites instead of adding', readdirSync(dir).length === 1);
const written = readFileSync(join(dir, '路由重构计划.md'), 'utf8');
check('newest revision kept', written.includes('已修订') && !written.includes('2. 补测试'));
check('provenance comment present', /<!-- archived by dsh-cursor-modes: /.test(written));

fire(host.listeners, 'tool/call', { callId: 'c3', name: 'bash', arguments: '{"command":"ls"}' });
fire(host.listeners, 'tool/call', { callId: 'c4', name: 'exit_plan_mode', arguments: '{not json' });
fire(host.listeners, 'tool/call', { callId: 'c5', name: 'exit_plan_mode', arguments: '{}' });
check('unrelated/malformed calls ignored', readdirSync(dir).length === 1);

// --- /plan-dir command -----------------------------------------------------
const cmd = host.commands.find((c) => c.name === 'plan-dir');
check('plan-dir command registered', cmd !== undefined);

const bare = await cmd.handler({ rawInput: '' });
check('bare command reports the dir', bare.kind === 'success' && bare.text.includes(dir));

const relative = await cmd.handler({ rawInput: 'notes/plans' });
check('relative path rejected', relative.kind === 'error');

const set = await cmd.handler({ rawInput: '~/notes/plans' });
check('absolute/~ path accepted', set.kind === 'success' && set.text.includes('/notes/plans'));
check('config editor used once', host.editor().calls === 1);
check(
  'config keeps other keys and writes planArchive',
  host.editor().config.defaultMode === 'agent' &&
    host.editor().config.planArchive.enabled === true &&
    host.editor().config.planArchive.dir.endsWith('/notes/plans')
);

await cmd.handler({ rawInput: 'off' });
check('off disables without changing dir', host.editor().config.planArchive.enabled === false &&
  host.editor().config.planArchive.dir.endsWith('/notes/plans'));

await cmd.handler({ rawInput: 'reset' });
check('reset restores the default dir', host.editor().config.planArchive.dir === join(process.env.HOME, 'Documents', 'plans') &&
  host.editor().config.planArchive.enabled === true);

// --- disabled archive ------------------------------------------------------
const offDir = mkdtempSync(join(tmpdir(), 'plan-archive-off-'));
const off = makeCtx();
await apply(off.ctx, { planArchive: false, planArchiveDir: offDir });
fire(off.listeners, 'tool/call', { callId: 'c6', name: 'exit_plan_mode', arguments: JSON.stringify({ plan: planV1 }) });
check('disabled archive writes nothing', readdirSync(offDir).length === 0);

// --- profile without config editor ----------------------------------------
const bare2 = makeCtx({ fiber: undefined });
await apply(bare2.ctx, {});
const cmd2 = bare2.commands.find((c) => c.name === 'plan-dir');
const noEditor = await cmd2.handler({ rawInput: '/tmp/x' });
check('missing config editor reports an error', noEditor.kind === 'error');

rmSync(dir, { recursive: true, force: true });
rmSync(offDir, { recursive: true, force: true });
console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
