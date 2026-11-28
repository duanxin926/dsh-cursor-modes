window.__ModuleLoader__.load({
  id: 'dsh-cursor-modes',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback } = React;

    const NS = 'cursorModes';
    const STYLE_ID = 'dsh-cursor-modes/styles';

    const CSS_TEXT = `
.dshCm_wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  position: relative;
}
.dshCm_trigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  cursor: pointer;
  outline: none;
  user-select: none;
  transition: background-color 0.12s, color 0.12s, border-color 0.12s;
}
@media (hover: hover) {
  .dshCm_trigger:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.dshCm_trigger:focus-visible {
  box-shadow: 0 0 0 2px var(--dsw-alias-state-business-primary);
}
.dshCm_trigger:disabled {
  color: var(--dsw-alias-label-dimmed);
  cursor: default;
  opacity: 0.6;
}
.dshCm_trigger_ask {
  background: var(--dsw-alias-bg-module-platform);
  color: var(--dsw-alias-label-primary);
  border-color: var(--dsw-alias-border-l2);
}
.dshCm_trigger_plan {
  background: var(--dsw-alias-state-business-tertiary);
  color: var(--dsw-alias-state-business-primary);
  border-color: transparent;
}
@media (hover: hover) {
  .dshCm_trigger_plan:hover:not(:disabled) {
    background: var(--dsw-alias-state-business-tertiary);
    color: var(--dsw-alias-state-business-primary);
  }
}
.dshCm_trigger_agent {
  background: transparent;
  color: var(--dsw-alias-label-secondary);
}
.dshCm_icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex: none;
}
.dshCm_label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dshCm_chevron {
  display: inline-flex;
  align-items: center;
  color: var(--dsw-alias-label-caption);
  flex: none;
  transition: transform 0.12s;
}
.dshCm_trigger_plan .dshCm_chevron {
  color: currentColor;
}
.dshCm_chevronOpen {
  transform: rotate(180deg);
}
.dshCm_menu {
  position: fixed;
  z-index: 9999;
  min-width: 240px;
  max-width: 300px;
  padding: 5px;
  box-sizing: border-box;
  border-radius: var(--dsw-radius-lg);
  border: 0.5px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 8px 24px var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.14));
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dshCm_menuHeader {
  padding: 4px 10px 4px;
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary);
  user-select: none;
}
.dshCm_item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  box-sizing: border-box;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
  outline: none;
  transition: background-color 0.1s;
}
@media (hover: hover) {
  .dshCm_item:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dshCm_item:focus-visible,
.dshCm_itemActive {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dshCm_itemIcon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  flex: none;
  color: var(--dsw-alias-label-secondary);
}
.dshCm_itemSelected .dshCm_itemIcon {
  color: var(--dsw-alias-state-business-primary);
}
.dshCm_itemBody {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  gap: 1px;
}
.dshCm_itemTitleRow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.dshCm_itemTitle {
  font-size: 13px;
  font-weight: 500;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
}
.dshCm_itemSelected .dshCm_itemTitle {
  color: var(--dsw-alias-state-business-primary);
}
.dshCm_itemDesc {
  font-size: 11px;
  font-weight: 400;
  line-height: 15px;
  color: var(--dsw-alias-label-tertiary);
}
.dshCm_check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex: none;
  color: var(--dsw-alias-state-business-primary);
}
.dshCm_error {
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
  line-height: 18px;
}
`;

    const zh = {
      'header': '协作模式 (Cursor 风格)',
      'trigger.aria': '当前协作模式：{mode}，点击切换 Ask / Plan / Agent',
      'mode.agent': 'Agent',
      'mode.agent.desc': '自主调用工具、读写工作区代码并执行任务',
      'mode.plan': 'Plan',
      'mode.plan.desc': '先探索代码并生成架构计划卡片，审批通过后再执行',
      'mode.ask': 'Ask',
      'mode.ask.desc': '只读问答与代码分析模式，不修改任何文件',
      'switch.failed': '切换模式失败'
    };

    const en = {
      'header': 'Collaboration mode',
      'trigger.aria': 'Collaboration mode: {mode}. Click to switch between Ask, Plan, and Agent',
      'mode.agent': 'Agent',
      'mode.agent.desc': 'Autonomously run tools and edit workspace files',
      'mode.plan': 'Plan',
      'mode.plan.desc': 'Explore and design a reviewed Markdown plan before acting',
      'mode.ask': 'Ask',
      'mode.ask.desc': 'Read-only Q&A and code exploration without file edits',
      'switch.failed': 'Failed to switch mode'
    };

    function renderModeGlyph(mode, size = 14) {
      if (mode === 'ask') {
        return h('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': 'true'
        },
        h('path', {
          d: 'M2.5 3.8C2.5 2.80589 3.30589 2 4.3 2H11.7C12.6941 2 13.5 2.80589 13.5 3.8V9.2C13.5 10.1941 12.6941 11 11.7 11H6.8L3.7 13.4C3.2 13.78 2.5 13.42 2.5 12.8V3.8Z',
          stroke: 'currentColor',
          strokeWidth: '1.35',
          strokeLinejoin: 'round'
        }),
        h('path', {
          d: 'M6.5 5.4C6.5 4.75 7.1 4.25 7.95 4.25C8.8 4.25 9.4 4.75 9.4 5.45C9.4 6.02 8.95 6.35 8.45 6.62C8.1 6.82 7.95 7.05 7.95 7.45M7.95 9.05H8.01',
          stroke: 'currentColor',
          strokeWidth: '1.35',
          strokeLinecap: 'round'
        }));
      }
      if (mode === 'plan') {
        return h('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': 'true'
        },
        h('rect', {
          x: '2.5',
          y: '2.2',
          width: '11',
          height: '11.6',
          rx: '2',
          stroke: 'currentColor',
          strokeWidth: '1.35'
        }),
        h('path', {
          d: 'M5.2 5.4H10.8M5.2 8H10.8M5.2 10.6H8.6',
          stroke: 'currentColor',
          strokeWidth: '1.35',
          strokeLinecap: 'round'
        }));
      }
      // agent
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': 'true'
      },
      h('path', {
        d: 'M8.8 1.8L3.4 8.7H7.7L7.1 14.2L12.6 7.3H8.3L8.8 1.8Z',
        stroke: 'currentColor',
        strokeWidth: '1.35',
        strokeLinejoin: 'round'
      }));
    }

    function renderChevron() {
      return h('svg', {
        width: 12,
        height: 12,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': 'true'
      }, h('path', {
        d: 'M4 6L8 10L12 6',
        stroke: 'currentColor',
        strokeWidth: '1.4',
        strokeLinecap: 'round',
        strokeLinejoin: 'round'
      }));
    }

    function renderCheck() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': 'true'
      }, h('path', {
        d: 'M3.5 8.3L6.6 11.4L12.6 4.8',
        stroke: 'currentColor',
        strokeWidth: '1.6',
        strokeLinecap: 'round',
        strokeLinejoin: 'round'
      }));
    }

    const MODE_ITEMS = ['agent', 'plan', 'ask'];

    function deriveEffectiveMode(cursorProj, planProj, permProj) {
      if (planProj !== undefined) {
        const planEffective = planProj.pending ? !planProj.active : planProj.active;
        if (planEffective) return 'plan';
      }
      if (cursorProj !== undefined && (cursorProj.mode === 'ask' || cursorProj.mode === 'plan' || cursorProj.mode === 'agent')) {
        if (cursorProj.mode === 'plan' && planProj !== undefined) {
          const planEffective = planProj.pending ? !planProj.active : planProj.active;
          if (!planEffective) {
            return permProj?.currentValue === 'read-only' ? 'ask' : 'agent';
          }
        }
        return cursorProj.mode;
      }
      if (permProj?.currentValue === 'read-only') {
        return 'ask';
      }
      return 'agent';
    }

    function CursorModeSelector(props) {
      const { useProjection, switchMode, t } = props;
      const cursorProj = useProjection ? useProjection('cursorMode') : undefined;
      const planProj = useProjection ? useProjection('plan') : undefined;
      const permProj = useProjection ? useProjection('permissions') : undefined;

      const effectiveMode = deriveEffectiveMode(cursorProj, planProj, permProj);

      const [open, setOpen] = useState(false);
      const [optimisticMode, setOptimisticMode] = useState(null);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState(null);
      const [menuPos, setMenuPos] = useState({ left: 16, bottom: 64 });
      const [focusIndex, setFocusIndex] = useState(0);

      const triggerRef = useRef(null);
      const menuRef = useRef(null);
      const aliveRef = useRef(true);

      useEffect(() => {
        aliveRef.current = true;
        return () => {
          aliveRef.current = false;
        };
      }, []);

      const currentMode = optimisticMode ?? effectiveMode;

      useEffect(() => {
        if (optimisticMode !== null && effectiveMode === optimisticMode) {
          setOptimisticMode(null);
        }
      }, [effectiveMode, optimisticMode]);

      const updatePosition = useCallback(() => {
        const el = triggerRef.current;
        if (!el || typeof window === 'undefined') return;
        const rect = el.getBoundingClientRect();
        const left = Math.max(8, Math.min(rect.left, window.innerWidth - 268));
        const bottom = Math.max(8, window.innerHeight - rect.top + 6);
        setMenuPos({ left, bottom });
      }, []);

      useEffect(() => {
        if (!open) return;
        updatePosition();
        const idx = MODE_ITEMS.indexOf(currentMode);
        setFocusIndex(idx >= 0 ? idx : 0);

        const onPointerDown = (ev) => {
          const target = ev.target;
          if (triggerRef.current && triggerRef.current.contains(target)) return;
          if (menuRef.current && menuRef.current.contains(target)) return;
          setOpen(false);
        };
        const onKeyDown = (ev) => {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            ev.stopPropagation();
            setOpen(false);
            triggerRef.current?.focus();
          } else if (ev.key === 'ArrowDown') {
            ev.preventDefault();
            setFocusIndex((i) => (i + 1) % MODE_ITEMS.length);
          } else if (ev.key === 'ArrowUp') {
            ev.preventDefault();
            setFocusIndex((i) => (i - 1 + MODE_ITEMS.length) % MODE_ITEMS.length);
          } else if (ev.key === 'Enter') {
            ev.preventDefault();
            const chosen = MODE_ITEMS[focusIndex];
            if (chosen) handleSelect(chosen);
          }
        };
        const onResize = () => updatePosition();

        window.addEventListener('mousedown', onPointerDown, true);
        window.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('resize', onResize);
        window.addEventListener('scroll', onResize, true);
        return () => {
          window.removeEventListener('mousedown', onPointerDown, true);
          window.removeEventListener('keydown', onKeyDown, true);
          window.removeEventListener('resize', onResize);
          window.removeEventListener('scroll', onResize, true);
        };
      }, [open, currentMode, focusIndex, updatePosition]);

      const handleSelect = (targetMode) => {
        setOpen(false);
        setError(null);
        if (targetMode === currentMode) return;
        setOptimisticMode(targetMode);
        setBusy(true);
        switchMode(targetMode).then(
          (failure) => {
            if (!aliveRef.current) return;
            setBusy(false);
            if (failure !== null) {
              setOptimisticMode(null);
              setError(failure);
            }
          },
          (err) => {
            if (!aliveRef.current) return;
            setBusy(false);
            setOptimisticMode(null);
            setError(err instanceof Error ? err.message : String(err));
          }
        );
      };

      const modeLabel = t(`mode.${currentMode}`);
      const modeDesc = t(`mode.${currentMode}.desc`);
      const triggerClass = [
        'dshCm_trigger',
        `dshCm_trigger_${currentMode}`
      ].join(' ');

      const menuPortal = open && typeof document !== 'undefined'
        ? ReactDOM.createPortal(
          h('div', {
            ref: menuRef,
            className: 'dshCm_menu',
            role: 'menu',
            'aria-label': t('header'),
            style: {
              left: `${menuPos.left}px`,
              bottom: `${menuPos.bottom}px`
            }
          },
          h('div', { className: 'dshCm_menuHeader' }, t('header')),
          MODE_ITEMS.map((itemMode, index) => {
            const selected = itemMode === currentMode;
            const focused = index === focusIndex;
            const itemClass = [
              'dshCm_item',
              selected ? 'dshCm_itemSelected' : '',
              focused ? 'dshCm_itemActive' : ''
            ].filter(Boolean).join(' ');

            return h('button', {
              key: itemMode,
              type: 'button',
              role: 'menuitemradio',
              'aria-checked': selected,
              className: itemClass,
              onMouseEnter: () => setFocusIndex(index),
              onClick: () => handleSelect(itemMode)
            },
            h('span', { className: 'dshCm_itemIcon' }, renderModeGlyph(itemMode, 15)),
            h('span', { className: 'dshCm_itemBody' },
              h('span', { className: 'dshCm_itemTitleRow' },
                h('span', { className: 'dshCm_itemTitle' }, t(`mode.${itemMode}`)),
                selected ? h('span', { className: 'dshCm_check' }, renderCheck()) : null
              ),
              h('span', { className: 'dshCm_itemDesc' }, t(`mode.${itemMode}.desc`))
            ));
          })),
          document.body
        )
        : null;

      return h('span', { className: 'dshCm_wrap', 'data-cursor-mode': currentMode },
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: triggerClass,
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-label': t('trigger.aria', { mode: modeLabel }),
          title: `${modeLabel}: ${modeDesc}`,
          disabled: busy,
          onClick: () => setOpen((v) => !v)
        },
        h('span', { className: 'dshCm_icon' }, renderModeGlyph(currentMode, 14)),
        h('span', { className: 'dshCm_label' }, modeLabel),
        h('span', {
          className: open ? 'dshCm_chevron dshCm_chevronOpen' : 'dshCm_chevron'
        }, renderChevron())),
        menuPortal,
        error !== null
          ? h('span', {
            className: 'dshCm_error',
            role: 'status',
            title: error
          }, t('switch.failed'))
          : null
      );
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.commands'],
      apply(ctx) {
        ctx.effect(() => {
          if (typeof document === 'undefined') return () => {};
          let tag = document.querySelector(`style[data-plugin-css=${JSON.stringify(STYLE_ID)}]`);
          if (tag === null) {
            tag = document.createElement('style');
            tag.dataset.plugin = 'dsh-cursor-modes';
            tag.dataset.pluginCss = STYLE_ID;
            tag.textContent = CSS_TEXT;
            document.head.appendChild(tag);
          }
          return () => {
            tag?.remove();
          };
        }, 'dsh-cursor-modes: styles');

        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-cursor-modes: locale');
        const t = ctx.locale.bind(NS);

        const SWITCH_COMMAND = { ask: '/ask', agent: '/agent', plan: '/plan' };

        const executeSwitch = async (sessionId, targetMode) => {
          const line = SWITCH_COMMAND[targetMode];
          if (line === undefined) return `unknown mode: ${targetMode}`;
          const result = await ctx.remote.commands.execute(sessionId, line, []);
          if (!result.ok) {
            return `${result.error.message} (${result.error.code})`;
          }
          if (result.value === undefined) {
            return `unknown command: ${line}`;
          }
          if (result.value.kind === 'error') {
            return result.value.text ?? 'mode switch failed';
          }
          return null;
        };

        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'cursor-modes',
          order: -10,
          locale: NS,
          inject: (sessionId) => ({
            switchMode: (targetMode) => executeSwitch(sessionId, targetMode)
          })
        }, CursorModeSelector));
      }
    };
  }
});
