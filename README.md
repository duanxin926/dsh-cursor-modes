# dsh-cursor-modes

Cursor-style **Ask / Plan / Agent** collaboration modes for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH).

The plugin adds a compact mode selector to the message composer toolbar, three slash commands (`/ask`, `/agent`, `/plan`), and a `cursor_mode` agent tool. Each mode is wired into DSH's existing plan mode, sandbox policy, and session projection machinery instead of faking a UI state.

![Mode selector and dropdown above the composer (illustration)](docs/preview.svg)

## Modes

| Mode | What it does | Sandbox | Extra model guidance |
|---|---|---|---|
| **Agent** (default) | Normal autonomous execution: edit files, run commands, use every tool. | `workspace-write` (restored if it was read-only) | — |
| **Plan** | Turns on DSH's native plan mode: explore, then submit a Markdown plan through `exit_plan_mode` for user review. | unchanged | Plan supplement section |
| **Ask** | Read-only Q&A and code exploration. File-mutation tools are denied and the model is told to answer in chat. | `read-only` (switched through the permission preset service) | Ask policy section |

## Usage

### Composer selector

The pill sits left of the permission selector in the composer toolbar and always shows the current mode. Click it (or use ↑/↓ + Enter, Esc to close) to switch.

### Slash commands

```text
/ask                      # switch to Ask (read-only Q&A)
/ask 解释一下 tools 管线    # switch and send the message in the same turn
/agent                    # switch to Agent (autonomous execution)
/plan                     # native DSH plan mode (optionally /plan <message>)
/plan-dir                 # show where plan markdown is archived
/plan-dir ~/notes/plans   # archive new plans there instead
/plan-dir off | on | reset
```

- `/ask` and `/agent` are provided by this plugin and accept an optional message plus composer attachments.
- `/plan` is **not** re-registered: the name already belongs to DSH's `dsh-plan-mode`, so the selector calls the native command and this plugin only observes the resulting `plan/mode` event.
- `/plan-dir` writes this plugin's own config row through DSH's config editor, so the new directory survives restarts without hand-editing YAML. The change applies when the plugin reloads; a profile where the config editor is unavailable returns an error telling you which key to set.

### Agent tool

```text
cursor_mode { action: "get" }                        # { mode, planActive, sandbox }
cursor_mode { action: "set", mode: "ask" }           # tighten only
```

`cursor_mode` exists so the model can inspect the mode and *request* a switch. Escalating from Ask (read-only) to Agent (workspace-write) loosens the file sandbox and stays **user-only** — the tool returns a refusal that tells the model to ask you to switch.

## How it works

Everything is derived from the session log, never from plugin-local state:

1. **`cursorMode` session projection** folds `command/run` + `command/done` (`ask`, `agent`), `plan/mode`, `permission/preset`, and `sandbox/mode` into one `{ mode, planActive, sandbox }` value. Reopening, forking, or switching tabs therefore restores the same mode, and the projection republishes only when its value actually changes.
2. **Prompt section** `cursor-mode:policy` (order 520) contributes the Ask or Plan guidance only while that mode is effective.
3. **Tool guard** `ctx.tools.guard()` synchronously denies `write`, `edit`, `str_replace_editor`, and `apply_patch` in Ask mode. A guard cannot be undone by later listeners, and the read-only sandbox blocks the underlying side effects anyway.
4. **One Host operation, three callers** — the selector, `/ask` + `/agent`, and the `cursor_mode` tool all call the same `switchCollaborationMode()` implementation.
5. **Plan archiving is a side effect on the log** — the same `session/event` stream that feeds the projection also carries each `tool/call` for `exit_plan_mode`, whose `plan` argument is the markdown written to [the archive](#plan-archive).

## Plan archive

Plans produced in Plan mode live only inside the session log, so this plugin mirrors every plan submitted through `exit_plan_mode` to a Markdown file on disk.

- **Location:** `~/Documents/plans` by default; set another one with `/plan-dir <path>` in chat or the `planArchive` config row (a leading `~/` is expanded).
- **File name:** the plan's first `#` heading, sanitized (`/ \ : * ? " < > |` become `-`, 80 characters max).
- **Newest wins:** re-submitting a revised plan with the same heading overwrites the same file instead of piling up revisions, so the folder always holds the current version.
- **Provenance:** each file ends with an HTML comment recording when the plugin archived it.
- **Failure is silent:** a write error is logged and never blocks plan review.
- **Off switch:** `/plan-dir off`, or `planArchive: false` in the config row.

## Requirements

- DSH **0.2.2-rc.5** Desktop or Web client (tested on macOS).
- A profile that composes the native packages this plugin coordinates with:
  - `@deepseek-ai/dsh-plan-mode` (Plan mode + `exit_plan_mode`)
  - `@deepseek-ai/dsh-permission-presets` + `@deepseek-ai/dsh-sandbox-policy` (read-only / workspace-write switch)
  - `@deepseek-ai/dsh-commands` (`/ask`, `/agent`; absent in headless bundles)
  - `@deepseek-ai/dsh-session-projection`

  Those last packages are looked up at runtime (`ctx.get('planMode')`, `ctx.get('permissionPresets')`), so the plugin still loads and the Ask guidance still applies in profiles that omit them; only the corresponding switching is skipped.

## Install

```bash
git clone https://github.com/duanxin926/dsh-cursor-modes.git
```

Then in DSH: **Plugins → Add plugin → local directory**, choose the cloned folder, and enable it. Or, with the plugin manager tool available:

```text
plugin_manager { action: "install_bundle", target: "/absolute/path/to/dsh-cursor-modes" }
```

Installing runs package linking and activates the bundle. A client bundle change needs a page refresh the first time.

## Configuration

Plugin row config is a plain object; every key is optional.

```yaml
- id: dsh-cursor-modes
  name: 'dsh-cursor-modes'
  config:
    defaultMode: agent   # agent | ask | plan — used until the session records a mode
    askSection: |        # replaces the built-in Ask guidance text
      You are in Ask mode. Answer from read-only exploration only.
    planArchiveDir: ~/Documents/plans   # where plan markdown is mirrored (default shown)
    planArchive:                         # or: false to disable archiving entirely
      enabled: true
      dir: ~/Documents/plans
```

## Notes and limitations

- **`/plan` cannot be re-registered.** DSH already owns that command name; re-registering it in the same scope throws and would fail this bundle's activation.
- **Plan does not change the sandbox.** If you go Ask → Plan, the session stays read-only, so after approving a plan switch to Agent to implement. The Plan guidance tells the model to remind you.
- **Escalation is user-only.** The agent cannot move a session from Ask to Agent.
- **`/plan-dir` restarts the plugin.** The archive directory is ordinary (non-volatile) config, so a saved change applies on the next plugin reload; with DSH's HMR enabled that is immediate, otherwise restart the app. The command reports the value it saved either way.
- **Verified scope.** Checked on DSH Desktop 0.2.2-rc.5 (dark theme) with the shipped Web client. Light theme and narrow (<390 px) layouts follow the same `--dsw-*` theme tokens but were not screenshot-verified.

## License

[MIT](LICENSE)
