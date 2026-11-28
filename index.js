import { randomUUID } from 'node:crypto';

const VALID_MODES = ['ask', 'plan', 'agent'];

const DEFAULT_ASK_SECTION = [
  'You are currently in **Ask mode** (read-only Q&A and code exploration mode, similar to Cursor Ask mode).',
  '- Focus on answering the user’s questions, explaining code, analyzing architecture, debugging logic, and providing clear code snippets in your response.',
  '- Use only read-only inspection and discovery tools (such as `read`, `glob`, `grep`, `lsp`, `web_search`, `web_fetch`, or read-only inspection commands).',
  '- Do NOT modify, create, or delete workspace files, and do NOT run mutating shell commands.',
  '- If the user asks you to make code changes directly to files, explain the proposed changes with code blocks and let them know they can switch to **Plan** or **Agent** mode in the composer toolbar (or via `/agent` / `/plan`) to apply them.'
].join('\n');

const DEFAULT_PLAN_SUPPLEMENT = [
  'You are currently in **Plan mode** (architecture and implementation planning mode, similar to Cursor Plan mode).',
  '- Explore the codebase using read-only tools first to gather accurate context.',
  '- Do NOT modify workspace files while still planning.',
  '- Present your complete, structured implementation plan in Markdown (starting with a `# Heading`) by calling `exit_plan_mode` for user review and approval.',
  '- After approval, if the session file policy is read-only, tell the user to switch to Agent mode (`/agent` or the composer selector) before implementation.'
].join('\n');

const WRITE_BLOCKED_TOOLS_IN_ASK = new Set([
  'write',
  'edit',
  'str_replace_editor',
  'apply_patch'
]);

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepFreeze(obj) {
  if (!isRecord(obj) && !Array.isArray(obj)) return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

function buildUserMessage(content) {
  return deepFreeze({
    id: randomUUID(),
    role: 'user',
    content: structuredClone(content),
    source: { kind: 'user' }
  });
}

const stateSchema = {
  parse(val) {
    if (!isRecord(val)) throw new Error('cursorMode state must be an object');
    const explicitMode = val.explicitMode === 'ask' || val.explicitMode === 'plan' || val.explicitMode === 'agent'
      ? val.explicitMode
      : null;
    const runningCommand = isRecord(val.runningCommand) &&
      typeof val.runningCommand.commandId === 'string' &&
      VALID_MODES.includes(val.runningCommand.mode)
      ? { commandId: val.runningCommand.commandId, mode: val.runningCommand.mode }
      : null;
    const planActive = Boolean(val.planActive);
    const runningPlan = isRecord(val.runningPlan) &&
      typeof val.runningPlan.commandId === 'string' &&
      typeof val.runningPlan.wanted === 'boolean'
      ? { commandId: val.runningPlan.commandId, wanted: val.runningPlan.wanted }
      : null;
    const planWanted = typeof val.planWanted === 'boolean' ? val.planWanted : null;
    const sandbox = typeof val.sandbox === 'string' ? val.sandbox : null;
    const preset = typeof val.preset === 'string' ? val.preset : null;
    return {
      explicitMode,
      runningCommand,
      planActive,
      runningPlan,
      planWanted,
      sandbox,
      preset
    };
  }
};

const viewCache = new Map();
function getCachedView(mode, planActive, sandbox) {
  const normalizedSandbox = sandbox ?? 'workspace-write';
  const key = `${mode}:${planActive ? '1' : '0'}:${normalizedSandbox}`;
  let cached = viewCache.get(key);
  if (cached === undefined) {
    cached = Object.freeze({
      mode,
      planActive: Boolean(planActive),
      sandbox: normalizedSandbox
    });
    viewCache.set(key, cached);
  }
  return cached;
}

const viewSchema = {
  parse(val) {
    if (!isRecord(val) || !VALID_MODES.includes(val.mode)) {
      throw new Error('Invalid cursorMode view');
    }
    return getCachedView(
      val.mode,
      Boolean(val.planActive),
      typeof val.sandbox === 'string' ? val.sandbox : 'workspace-write'
    );
  }
};

function createProjectionDefinition(defaultMode) {
  return {
    key: 'cursorMode',
    stateVersion: 1,
    stateSchema,
    init: () => ({
      explicitMode: null,
      runningCommand: null,
      planActive: false,
      runningPlan: null,
      planWanted: null,
      sandbox: null,
      preset: null
    }),
    apply: (state, event) => {
      if (event.type === 'command/run' && (event.data?.name === 'ask' || event.data?.name === 'agent')) {
        return {
          ...state,
          runningCommand: {
            commandId: event.data.commandId,
            mode: event.data.name
          }
        };
      }
      if (event.type === 'command/done' && state.runningCommand !== null && event.data?.commandId === state.runningCommand.commandId) {
        if (event.data.kind !== 'success') {
          return {
            ...state,
            runningCommand: null
          };
        }
        const chosen = state.runningCommand.mode;
        return {
          ...state,
          explicitMode: chosen,
          planWanted: false,
          runningCommand: null
        };
      }
      if (event.type === 'command/run' && event.data?.name === 'plan') {
        if (event.data.args === undefined) return state;
        const wanted = String(event.data.args).trim() !== 'off';
        return {
          ...state,
          runningPlan: {
            commandId: event.data.commandId,
            wanted
          }
        };
      }
      if (event.type === 'command/done' && state.runningPlan !== null && event.data?.commandId === state.runningPlan.commandId) {
        const ok = event.data.kind === 'success';
        const wanted = ok ? state.runningPlan.wanted : state.planWanted;
        let nextExplicit = state.explicitMode;
        if (ok) {
          if (state.runningPlan.wanted) {
            nextExplicit = 'plan';
          } else if (nextExplicit === 'plan') {
            nextExplicit = null;
          }
        }
        return {
          ...state,
          planWanted: wanted,
          explicitMode: nextExplicit,
          runningPlan: null
        };
      }
      if (event.type === 'plan/mode') {
        const active = Boolean(event.data?.active);
        let nextExplicit = state.explicitMode;
        if (active) {
          nextExplicit = 'plan';
        } else if (nextExplicit === 'plan') {
          nextExplicit = null;
        }
        return {
          ...state,
          planActive: active,
          planWanted: null,
          explicitMode: nextExplicit
        };
      }
      if (event.type === 'permission/preset') {
        const preset = typeof event.data?.preset === 'string' ? event.data.preset : state.preset;
        let nextExplicit = state.explicitMode;
        if (state.runningCommand === null) {
          if (preset === 'read-only' && nextExplicit !== 'plan') {
            nextExplicit = 'ask';
          } else if (preset !== 'read-only' && nextExplicit === 'ask') {
            nextExplicit = 'agent';
          }
        }
        return {
          ...state,
          preset,
          explicitMode: nextExplicit
        };
      }
      if (event.type === 'sandbox/mode') {
        const sandbox = typeof event.data?.mode === 'string' ? event.data.mode : state.sandbox;
        let nextExplicit = state.explicitMode;
        if (state.runningCommand === null) {
          if (sandbox === 'read-only' && nextExplicit !== 'plan') {
            nextExplicit = 'ask';
          } else if (sandbox !== 'read-only' && nextExplicit === 'ask') {
            nextExplicit = 'agent';
          }
        }
        return {
          ...state,
          sandbox,
          explicitMode: nextExplicit
        };
      }
      return state;
    },
    wire: {
      viewSchema,
      view: (state) => {
        const effectivePlan = state.runningPlan?.wanted ?? state.planWanted ?? state.planActive;
        let mode = defaultMode;
        if (state.runningCommand !== null) {
          mode = state.runningCommand.mode;
        } else if (effectivePlan) {
          mode = 'plan';
        } else if (state.explicitMode === 'ask' || state.explicitMode === 'agent') {
          mode = state.explicitMode;
        } else if (state.sandbox === 'read-only' || state.preset === 'read-only') {
          mode = 'ask';
        }
        const effectiveSandbox = mode === 'ask'
          ? 'read-only'
          : (state.sandbox ?? 'workspace-write');
        return getCachedView(mode, effectivePlan, effectiveSandbox);
      }
    }
  };
}

export const inject = ['tools', 'systemPrompt', 'sessionProjections', 'agents'];

export async function apply(ctx, rawConfig = {}) {
  const defaultMode = VALID_MODES.includes(rawConfig?.defaultMode) ? rawConfig.defaultMode : 'agent';
  const askSection = typeof rawConfig?.askSection === 'string' && rawConfig.askSection.trim() !== ''
    ? rawConfig.askSection
    : DEFAULT_ASK_SECTION;

  const projectionHandle = await ctx.sessionProjections.register(createProjectionDefinition(defaultMode));
  const sessionOverrides = new WeakMap();

  function resolveSessionMode(session) {
    if (!session) return { mode: defaultMode, planActive: false, sandbox: 'workspace-write' };
    const state = projectionHandle.stateOf(session);
    const planModeService = ctx.get('planMode');
    let livePlanActive = state.runningPlan?.wanted ?? state.planWanted ?? state.planActive;
    if (planModeService !== undefined) {
      const agent = ctx.agents.list().find((a) => a.session === session);
      if (agent !== undefined) {
        const pState = planModeService.get(agent);
        livePlanActive = pState.pending ?? pState.active;
      }
    }
    const override = sessionOverrides.get(session);
    let mode = defaultMode;
    if (state.runningCommand !== null) {
      mode = state.runningCommand.mode;
    } else if (livePlanActive) {
      mode = 'plan';
    } else if (override !== undefined) {
      mode = override;
    } else if (state.explicitMode === 'ask' || state.explicitMode === 'agent') {
      mode = state.explicitMode;
    } else if (state.sandbox === 'read-only' || state.preset === 'read-only') {
      mode = 'ask';
    }
    const sandbox = mode === 'ask' ? 'read-only' : (state.sandbox ?? 'workspace-write');
    return { mode, planActive: Boolean(livePlanActive), sandbox };
  }

  /**
   * Shared Host operation used by the `/ask` and `/agent` commands and the `cursor_mode` agent tool.
   */
  function switchCollaborationMode(agent, targetMode, options = {}) {
    const { fromUser = false } = options;
    if (!agent || !agent.session) {
      return { ok: false, reason: 'No active agent session is available.' };
    }
    if (!VALID_MODES.includes(targetMode)) {
      return {
        ok: false,
        reason: `Unknown mode "${String(targetMode)}". Available modes: ${VALID_MODES.join(', ')}.`
      };
    }

    const current = resolveSessionMode(agent.session);
    if (!fromUser && current.mode === 'ask' && targetMode === 'agent') {
      return {
        ok: false,
        reason: 'Switching from Ask (read-only) to Agent (workspace-write) loosens the file sandbox policy and is user-only. Please ask the user to switch to Agent mode in the composer selector or run `/agent`.'
      };
    }

    const planModeService = ctx.get('planMode');
    const permissionPresets = ctx.get('permissionPresets');
    const details = [];

    if (targetMode === 'ask') {
      sessionOverrides.set(agent.session, 'ask');
      if (planModeService !== undefined) {
        const planOutcome = planModeService.set(agent, false);
        if (planOutcome === 'committed' || planOutcome === 'queued' || planOutcome === 'cancelled') {
          details.push('plan mode off');
        }
      }
      if (permissionPresets !== undefined && permissionPresets.names.includes('read-only')) {
        try {
          permissionPresets.set(agent.session, 'read-only');
          details.push('sandbox set to read-only');
        } catch (_err) {
          // Ignore if preset is not configured
        }
      }
    } else if (targetMode === 'plan') {
      sessionOverrides.set(agent.session, 'plan');
      if (planModeService !== undefined) {
        const planOutcome = planModeService.set(agent, true);
        details.push(planOutcome === 'committed' ? 'plan mode on' : 'plan mode queued for next step');
      } else {
        details.push('plan guidance active');
      }
    } else if (targetMode === 'agent') {
      sessionOverrides.set(agent.session, 'agent');
      if (planModeService !== undefined) {
        const planOutcome = planModeService.set(agent, false);
        if (planOutcome === 'committed' || planOutcome === 'queued' || planOutcome === 'cancelled') {
          details.push('plan mode off');
        }
      }
      if (permissionPresets !== undefined) {
        try {
          const currentPreset = permissionPresets.current(agent.session);
          if (currentPreset === 'read-only' && permissionPresets.names.includes('workspace-write')) {
            permissionPresets.set(agent.session, 'workspace-write');
            details.push('sandbox restored to workspace-write');
          }
        } catch (_err) {
          // Ignore if preset is not configured
        }
      }
    }

    const updated = resolveSessionMode(agent.session);
    const suffix = details.length > 0 ? ` (${details.join(', ')})` : '';
    return {
      ok: true,
      mode: updated.mode,
      previousMode: current.mode,
      planActive: updated.planActive,
      sandbox: updated.sandbox,
      message: `Collaboration mode set to ${updated.mode.toUpperCase()}${suffix}.`
    };
  }

  // Clear local override when native plan/permission events update
  ctx.on('session/event', (session, event) => {
    if (event.type === 'plan/mode') {
      if (event.data?.active === true) {
        sessionOverrides.set(session, 'plan');
      } else if (sessionOverrides.get(session) === 'plan') {
        sessionOverrides.delete(session);
      }
    } else if (event.type === 'permission/preset' || event.type === 'sandbox/mode') {
      const state = projectionHandle.stateOf(session);
      if (state.runningCommand === null) {
        sessionOverrides.delete(session);
      }
    }
  });

  // 1. System prompt section for Ask and Plan modes
  ctx.systemPrompt.section({
    name: 'cursor-mode:policy',
    order: 520,
    interpolate: false,
    text: (context) => {
      if (context.agent === undefined) return '';
      const { mode } = resolveSessionMode(context.agent.session);
      if (mode === 'ask') {
        return askSection;
      }
      if (mode === 'plan') {
        return DEFAULT_PLAN_SUPPLEMENT;
      }
      return '';
    }
  });

  // 2. Monotonic tool guard to prevent file mutations in Ask mode
  ctx.tools.guard((exec) => {
    if (exec.agent === undefined) return undefined;
    const { mode } = resolveSessionMode(exec.agent.session);
    if (mode === 'ask' && WRITE_BLOCKED_TOOLS_IN_ASK.has(exec.name)) {
      return `Tool "${exec.name}" is disabled in Ask mode (read-only Q&A mode). Provide your answer or code changes directly in the chat response, or ask the user to switch to Plan or Agent mode.`;
    }
    return undefined;
  });

  // 3. Agent tool (`cursor_mode`) sharing the exact Host operation
  ctx.tools.register({
    name: 'cursor_mode',
    description: 'Inspect or switch the current session collaboration mode (ask, plan, or agent). The user switches modes with /ask, /plan, and /agent, or with the composer mode selector. Switching from ask (read-only) to agent (workspace-write) loosens sandbox policy and stays user-only.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['get', 'set'],
          description: 'Use "get" to inspect the current collaboration mode, or "set" to switch to ask or plan mode.'
        },
        mode: {
          type: 'string',
          enum: ['ask', 'plan', 'agent'],
          description: 'Target collaboration mode when action is "set".'
        }
      },
      required: ['action'],
      additionalProperties: false
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          mode: { type: 'string' },
          planActive: { type: 'boolean' },
          sandbox: { type: 'string' },
          message: { type: 'string' }
        },
        required: ['ok', 'mode', 'planActive', 'sandbox', 'message'],
        additionalProperties: false
      },
      render: (_args, value) => [{
        type: 'text',
        text: value.message
      }]
    },
    async execute(args, exec) {
      const agent = exec.agent;
      if (agent === undefined) {
        throw new Error('cursor_mode requires an active agent context.');
      }
      if (args.action === 'get') {
        const status = resolveSessionMode(agent.session);
        return {
          ok: true,
          mode: status.mode,
          planActive: status.planActive,
          sandbox: status.sandbox,
          message: `Current collaboration mode: ${status.mode.toUpperCase()} (planActive=${status.planActive}, sandbox=${status.sandbox}).`
        };
      }
      if (args.mode === undefined) {
        throw new Error('cursor_mode with action="set" requires a "mode" argument ("ask", "plan", or "agent").');
      }
      const outcome = switchCollaborationMode(agent, args.mode, { fromUser: false });
      if (!outcome.ok) {
        const current = resolveSessionMode(agent.session);
        return {
          ok: false,
          mode: current.mode,
          planActive: current.planActive,
          sandbox: current.sandbox,
          message: outcome.reason
        };
      }
      return {
        ok: true,
        mode: outcome.mode,
        planActive: outcome.planActive,
        sandbox: outcome.sandbox,
        message: outcome.message
      };
    }
  });

  // 4. Slash commands `/ask` and `/agent` (Plan uses the native `/plan` command)
  ctx.inject(['commands'], (commandCtx) => {
    for (const targetMode of ['ask', 'agent']) {
      commandCtx.commands.register({
        definitionId: `dsh-cursor-modes:${targetMode}`,
        name: targetMode,
        description: targetMode === 'ask'
          ? 'Ask 只读问答模式（不修改文件）'
          : 'Agent 自主执行模式（读写工作区）',
        input: {
          hint: '[message]',
          attachments: true
        },
        handler: ({ agent, rawInput, attachments = [] }) => {
          const message = (rawInput ?? '').trim();
          const outcome = switchCollaborationMode(agent, targetMode, { fromUser: true });
          if (!outcome.ok) {
            return {
              kind: 'error',
              text: outcome.reason
            };
          }
          if (message !== '' || attachments.length > 0) {
            agent.steer(buildUserMessage([
              ...attachments,
              ...(message === '' ? [] : [{ type: 'text', text: message }])
            ]));
          }
          return {
            kind: 'success',
            text: outcome.message
          };
        }
      });
    }
  });
}
