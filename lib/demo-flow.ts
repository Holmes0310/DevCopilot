import type { DynamicToolUIPart, UIMessage } from 'ai';
import type { PlanStep, TouchedFile } from './types';
import { taskInputText, type TaskInput } from './task-input';
import { POMODORO_HTML, POMODORO_ORIGINAL_HTML, POMODORO_EDITS, POMODORO_README } from './demo-pomodoro';
import { ERROR_REPAIR_PROMPT, ORDER_INDEX, ORDER_CSS, ORDER_FIXED_CSS, ORDER_ORIGINAL_JS, ORDER_FIXED_JS, ORDER_DATA, orderDemoHtml } from './demo-error-repair';

export type DemoPhase = 'idle' | 'analyzing' | 'clarifying' | 'reviewing' | 'generating' | 'validating' | 'repair_review' | 'repairing' | 'previewing' | 'complete' | 'generation_error' | 'preview_error' | 'stopped';
export type DemoScenario = 'normal' | 'generation_error' | 'preview_error';
export const CONFIRM_GENERATION = '确认计划，开始生成';
export const CLARIFICATION_OPTIONS = ['先完成可交互的前端页面，使用示例数据', '加入表单校验、加载状态和提交结果反馈', '我来补充具体需求'];
export const POMODORO_OPTIONS = ['番茄钟 + 待办清单：专注计时、任务增删改、进度统计', '我来补充具体需求'];
export const ERROR_REPAIR_SCOPE = '订单看板：触发脏数据异常，人工确认后修复、重试并预览';
export const CONFIRM_REPAIR = '确认修复：容错格式化 + 数据校验降级 + 单行隔离，保留原始 mock 数据';
export const KEEP_ERROR = '暂不修复，保留错误态预览';

function isPomodoro(state: DemoState): boolean { return Boolean(state.requirement?.request.includes('番茄钟')); }
function isErrorRepair(state: DemoState): boolean { return state.requirement?.request === ERROR_REPAIR_PROMPT; }

function errorPlanAt(index: number): PlanStep[] {
  return ['确认异常演示范围', '生成订单看板与脏数据', '复现异常并定位原因', '等待人工确认修复', '容错修复与重试验证', '交付可交互预览'].map((title, position) => ({
    title, status: position < index ? 'done' : position === index ? 'in_progress' : 'pending',
  }));
}

export interface RequirementSummary {
  title: string;
  request: string;
  scope: string;
  attachments: TaskInput['attachments'];
  confirmed: boolean;
}

export interface DemoState {
  id: string;
  phase: DemoPhase;
  resumePhase?: DemoPhase;
  scenario: DemoScenario;
  messages: UIMessage[];
  requirement: RequirementSummary | null;
  plan: PlanStep[];
  files: TouchedFile[];
  html: string;
  generationAttempt: number;
  previewAttempt: number;
  updatedAt: number;
}

type DemoAction =
  | { type: 'start'; input: TaskInput; now: number }
  | { type: 'reply'; text: string; attachments?: TaskInput['attachments']; now: number }
  | { type: 'advance'; now: number }
  | { type: 'stop' | 'retry'; now: number }
  | { type: 'scenario'; scenario: DemoScenario }
  | { type: 'restore'; state: DemoState }
  | { type: 'reset'; id: string };

export function emptyDemo(id: string): DemoState {
  return { id, phase: 'idle', scenario: 'normal', messages: [], requirement: null, plan: [], files: [], html: '', generationAttempt: 0, previewAttempt: 0, updatedAt: 0 };
}

export function demoRunning(phase: DemoPhase): boolean {
  return ['analyzing', 'generating', 'validating', 'repairing', 'previewing'].includes(phase);
}

function message(state: DemoState, role: 'user' | 'assistant', text: string, now: number, parts: UIMessage['parts'] = []): UIMessage {
  return { id: `${state.id}-${state.messages.length}-${now}`, role, parts: [...(text ? [{ type: 'text' as const, text }] : []), ...parts],
    metadata: { createdAt: now, ...(role === 'assistant' ? { startedAt: state.updatedAt || now, finishedAt: now, durationMs: Math.max(0, now - (state.updatedAt || now)) } : {}) } };
}

function tool(name: string, input: Record<string, unknown>, now: number, output: Record<string, unknown> = { ok: true }): DynamicToolUIPart {
  return { type: 'dynamic-tool', toolName: name, toolCallId: `${name}-${now}`, state: 'output-available', input, output };
}

function append(state: DemoState, phase: DemoPhase, text: string, now: number, parts: UIMessage['parts'] = []): DemoState {
  return { ...state, phase, updatedAt: now, messages: [...state.messages, message(state, 'assistant', text, now, parts)] };
}

function planAt(index: number, pomodoro = false): PlanStep[] {
  return ['确认需求与实现范围', pomodoro ? '生成番茄钟与待办清单' : '生成页面与交互代码', pomodoro ? '验证计时与任务交互' : '验证表单与页面状态', '准备预览并交付'].map((title, position) => ({ title,
    status: position < index ? 'done' : position === index ? 'in_progress' : 'pending' }));
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

export const DEMO_CSS = `
body { margin: 0; background: #f5f5f5; color: #171717; font: 14px/1.6 system-ui; }
main { max-width: 680px; margin: 40px auto; padding: 32px; background: white; border: 1px solid #7373731f; border-radius: 16px; }
h1 { font-size: 28px; line-height: 1.35; }
p { overflow-wrap: anywhere; }
label { display: block; margin: 16px 0; }
input, button { box-sizing: border-box; font: inherit; border: 1px solid #7373735c; border-radius: 8px; padding: 10px 14px; }
input { display: block; width: 100%; margin-top: 6px; }
button { background: #2f74ff; color: white; border-color: transparent; cursor: pointer; }
button:hover { background: #4c88ff; }
button:active { background: #1759dd; }
button:disabled { opacity: .45; cursor: default; }
.tag { color: #737373; font-size: 12px; }
.result { color: #404040; margin-top: 20px; }
@media (max-width: 600px) { main { margin: 16px; padding: 20px; } }
`;

export function demoHtml(requirement: RequirementSummary): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(requirement.title)}</title>
  <link rel="stylesheet" href="app.css">
</head>
<body>
  <main>
    <span class="tag">DevCopilot · 前端演示产物</span>
    <h1>${escapeHtml(requirement.title)}</h1>
    <p>${escapeHtml(requirement.request.slice(0, 600))}</p>
    <p>已确认范围 · ${escapeHtml(requirement.scope)}</p>
    <form>
      <label>你的姓名<input name="name" required maxlength="40" autocomplete="name" placeholder="输入姓名"></label>
      <label>电子邮箱<input name="email" type="email" required autocomplete="email" placeholder="name@example.com"></label>
      <button type="submit">提交体验</button>
      <p class="result" role="status"></p>
    </form>
    <p class="tag">示例模板使用本地模拟数据，提交结果仅在当前预览中展示。</p>
  </main>
  <script>
    document.querySelector('form').addEventListener('submit', function(event) {
      event.preventDefault();
      const form = this;
      const button = form.querySelector('button');
      button.disabled = true;
      button.textContent = '正在提交…';
      setTimeout(function() {
        form.querySelector('.result').textContent = '已收到 ' + form.elements.name.value + ' 的提交，演示流程已完成。';
        button.disabled = false;
        button.textContent = '再次提交';
      }, 600);
    });
  </script>
</body>
</html>`;
}

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  if (action.type === 'restore') return demoRunning(state.phase) ? state : action.state;
  if (action.type === 'reset') return { ...emptyDemo(action.id), scenario: state.scenario };
  if (action.type === 'scenario') return demoRunning(state.phase) ? state : { ...state, scenario: action.scenario };
  if (action.type === 'start') {
    if (demoRunning(state.phase) || !action.input.text.trim()) return state;
    const request = action.input.text.trim();
    const initial = { ...emptyDemo(state.id), scenario: state.scenario, updatedAt: action.now,
      requirement: { title: request.split('\n')[0].slice(0, 48), request, scope: '', attachments: action.input.attachments, confirmed: false } };
    if (isErrorRepair(initial)) initial.requirement.title = '异常状态处理与修复';
    return { ...initial, phase: 'analyzing', plan: isErrorRepair(initial) ? errorPlanAt(0) : planAt(0, isPomodoro(initial)), messages: [message(initial, 'user', taskInputText(action.input), action.now)] };
  }
  if (action.type === 'stop') {
    if (!demoRunning(state.phase)) return state;
    return { ...append(state, 'stopped', '演示任务已停止，已产生的记录和产物已保留。点击继续可从当前阶段恢复。', action.now), resumePhase: state.phase };
  }
  if (action.type === 'retry') {
    if (state.phase === 'stopped' && state.resumePhase) return { ...state, phase: state.resumePhase, updatedAt: action.now, resumePhase: undefined };
    if (state.phase === 'generation_error') return { ...append(state, 'generating', '正在重试模拟生成，本次沿用已确认的需求和计划。', action.now), plan: planAt(1), generationAttempt: state.generationAttempt + 1 };
    if (state.phase === 'preview_error') return { ...append(state, 'previewing', '正在重新准备演示预览，已生成文件保持可查看。', action.now), previewAttempt: state.previewAttempt + 1 };
    return state;
  }
  if (action.type === 'reply') {
    if (demoRunning(state.phase) || !action.text.trim() || !state.requirement) return state;
    const text = action.text.trim();
    const attachments = [...state.requirement.attachments, ...(action.attachments ?? [])];
    const requirement = { ...state.requirement, attachments };
    const replied = { ...state, requirement, updatedAt: action.now, messages: [...state.messages, message(state, 'user', taskInputText({ text, attachments: action.attachments ?? [] }), action.now)] };
    if (state.phase === 'repair_review') {
      if (text !== CONFIRM_REPAIR) return append(replied, 'repair_review', '已保留错误态。右侧可展开原始数据并重试请求；点击确认修复后才会继续。', action.now,
        [tool('request_approval', { summary: '是否按已说明的方案修复？原始 mock 数据将保持不变。', options: [CONFIRM_REPAIR, KEEP_ERROR] }, action.now)]);
      return { ...append(replied, 'repairing', '已收到修复确认，正在回放容错格式化、数据校验降级与单行隔离的代码修改。', action.now), plan: errorPlanAt(4) };
    }
    if (state.phase === 'reviewing' && text === CONFIRM_GENERATION) {
      return { ...append(replied, 'generating', '已收到人工确认，开始模拟生成。', action.now),
        requirement: { ...requirement, confirmed: true }, plan: isErrorRepair(state) ? errorPlanAt(1) : planAt(1, isPomodoro(state)), generationAttempt: 0, previewAttempt: 0 };
    }
    if (state.phase === 'clarifying' && text !== CLARIFICATION_OPTIONS[2]) {
      requirement.scope = text;
      requirement.confirmed = false;
      return { ...append(replied, 'reviewing', '需求摘要与执行计划已整理到右侧。请检查范围，确认后再开始生成。', action.now,
        [tool('update_plan', { steps: isErrorRepair(state) ? errorPlanAt(0) : planAt(0, isPomodoro(state)) }, action.now), tool('request_approval', {
          summary: isErrorRepair(state) ? '使用本地订单看板，先展示 ORD-1003 金额缺失、日期非法导致的渲染异常。\n出现异常后暂停，等你确认修复，再展示代码 Diff、重试与修复后预览。\n本次仅为前端模拟回放，不调用模型或后端。' : isPomodoro(state) ? `实现范围：${text}。\n提供 25/5/15 分钟三种计时模式、开始/暂停/重置、待办清单与统计。\n确认后快速回放本地产物的生成、代码修改和验证过程，不调用模型或后端。` : `拟使用前端示例模板展示“${requirement.title}”。\n实现范围为“${text}”。\n将生成页面、展示代码改动、验证交互并提供可操作的预览。复杂附件仅模拟解析。请确认是否执行。`,
          options: [CONFIRM_GENERATION, '返回澄清，调整需求'],
        }, action.now + 1)]), requirement };
    }
    if (state.phase === 'reviewing') {
      if (text === '返回澄清，调整需求') {
        return { ...append(replied, 'clarifying', '已返回需求澄清，请在下方说明需要调整的内容，再重新确认计划。', action.now), requirement: { ...state.requirement, confirmed: false } };
      }
      return demoReducer({ ...state, phase: 'clarifying' }, action);
    }
    if (state.phase === 'clarifying') return append(replied, 'clarifying', '请在下方输入页面内容、功能范围或验收要求，我会更新右侧需求摘要。', action.now);
    if (state.phase === 'stopped' || state.phase.endsWith('_error')) return state;
    const next = demoReducer(state, { type: 'start', input: { text, attachments: action.attachments ?? [] }, now: action.now });
    return { ...next, messages: [...state.messages, ...next.messages] };
  }
  if (action.type !== 'advance' || !state.requirement) return state;
  const now = action.now;
  switch (state.phase) {
    case 'analyzing':
      if (isErrorRepair(state)) return append(state, 'clarifying', '将使用本地订单看板回放异常处理过程，先确认展示范围。', now, [
        { type: 'data-analysis', data: { title: '分析摘要 · 模拟', items: ['订单列表包含 6 条记录，第 3 条 ORD-1003 的金额为空、日期非法。', '先复现异常并定位字段，暂停等待人工确认，再修复代码；脏数据保持原样。', '保留错误态、重试、原始数据展开、Diff 与修复后预览。'] } },
        tool('request_approval', { summary: '请确认本次演示范围。', options: [ERROR_REPAIR_SCOPE, '我来补充具体需求'] }, now),
      ]);
      return append(state, 'clarifying', '已完成演示分析。先确认实现范围，随后由你审批执行计划。', now, [
        { type: 'data-analysis', data: { title: '分析摘要 · 模拟', items: [
          isPomodoro(state) ? '制作番茄钟：专注、短休、长休三种模式，搭配待办清单与统计。' : `目标为“${state.requirement.title}”。`,
          state.requirement.attachments.length ? `已接收 ${state.requirement.attachments.length} 个附件。可读文本已作为上下文，其余文件仅展示模拟解析。` : '当前以你输入的文字作为需求来源。',
          '需要先确认交互范围和验收条件，确认之前暂停代码生成。',
        ] } },
        tool('request_approval', { summary: '请确认实现范围，确认后将整理执行计划。', options: isPomodoro(state) ? POMODORO_OPTIONS : CLARIFICATION_OPTIONS }, now),
      ]);
    case 'generating': {
      if (isErrorRepair(state)) {
        const files: TouchedFile[] = [
          { path: '/demo/public/index.html', op: 'write', content: ORDER_INDEX },
          { path: '/demo/public/styles.css', op: 'write', content: ORDER_CSS },
          { path: '/demo/public/app.js', op: 'write', content: ORDER_ORIGINAL_JS },
          { path: '/demo/mock/orders.json', op: 'write', content: ORDER_DATA },
        ];
        return { ...append(state, 'validating', '订单看板与 mock 数据已准备，正在模拟复现渲染异常。', now,
          files.map((file, index) => tool('write_file', { path: file.path, content: file.content }, now + index))),
          files, html: orderDemoHtml(false), plan: errorPlanAt(2) };
      }
      if (isPomodoro(state)) {
        const path = '/demo/index.html';
        return { ...append(state, 'validating', '番茄钟与待办清单代码已准备，正在回放代码修改和交互验证。', now, [
          { type: 'data-analysis', data: { title: '实现摘要 · 模拟', items: ['使用本地保存的完整页面，无外部依赖。', '保留计时状态、任务增删改和统计交互，使用同一页面生成预览。'] } },
          tool('write_file', { path, content: POMODORO_ORIGINAL_HTML }, now),
          ...POMODORO_EDITS.map((edit, index) => tool('apply_edit', { path, ...edit }, now + index + 1)),
          tool('write_file', { path: '/demo/README.md', content: POMODORO_README }, now + 3),
        ]), html: POMODORO_HTML, plan: planAt(2, true), files: [
          { path, op: 'edit', search: POMODORO_ORIGINAL_HTML, replace: POMODORO_HTML },
          { path: '/demo/README.md', op: 'write', content: POMODORO_README },
        ] };
      }
      const document = demoHtml(state.requirement);
      const html = document.replace('<link rel="stylesheet" href="app.css">', `<style>${DEMO_CSS}</style>`);
      const search = 'button { background: #171717; color: white; border-color: transparent; cursor: pointer; }';
      const replace = 'button { background: #2f74ff; color: white; border-color: transparent; cursor: pointer; }';
      return { ...append(state, 'validating', '页面代码已模拟生成，正在展示修改内容并验证页面交互。', now, [
        tool('write_file', { path: '/demo/index.html', content: document }, now),
        tool('write_file', { path: '/demo/app.css', content: DEMO_CSS.replace(replace, search) }, now + 1),
        tool('apply_edit', { path: '/demo/app.css', search, replace }, now + 2),
      ]), html, plan: planAt(2), files: [{ path: '/demo/index.html', op: 'write', content: document },
        { path: '/demo/app.css', op: 'edit', search, replace }] };
    }
    case 'validating':
      if (isErrorRepair(state)) return { ...append(state, 'repair_review', '### 发现异常，等待修复确认\n\n第 3 条订单 ORD-1003 的金额为 null，直接调用 toFixed 导致整表渲染中断；日期字段也不是合法时间。\n\n右侧已展示错误态，可以重试或展开原始数据。确认前不会自动修复。', now, [
        { type: 'data-analysis', data: { title: '异常定位 · 模拟', items: ['失败点：formatAmount 对 null 调用 toFixed；重试同一份数据仍会失败。', '潜在问题：非法日期调用 toISOString 还会触发 RangeError。', '建议保留数据，在格式化、数据校验、单行渲染三层修复。'] } },
        tool('run_command', { cmd: 'demo-orders --reproduce' }, now, { ok: false, exitCode: 1, stderr: "前端模拟回放：TypeError: Cannot read properties of null (reading 'toFixed') · ORD-1003" }),
        tool('request_approval', { summary: '拟修复金额与日期容错、增加 normalizeOrder 校验和单行隔离。保留原始脏数据，问题字段标黄，不影响其他订单。', options: [CONFIRM_REPAIR, KEEP_ERROR] }, now + 1),
      ]), plan: errorPlanAt(3) };
      if (state.scenario === 'generation_error' && state.generationAttempt === 0) {
        return append(state, 'generation_error', '模拟异常 · 生成验证失败。示例构建遇到依赖错误，已保留文件和计划。点击重试生成可继续。', now,
          [tool('run_command', { cmd: 'demo-build --verify' }, now, { exitCode: 1, stderr: '模拟错误：示例依赖加载失败', ok: false })]);
      }
      return { ...append(state, 'previewing', isPomodoro(state) ? '模拟验证完成，正在准备番茄钟预览。可体验开始/暂停、模式切换及待办清单。' : '模拟验证完成，正在准备前端预览。可在预览内体验必填校验、提交中和成功反馈。', now,
        [tool('run_command', { cmd: 'demo-build --verify' }, now, { exitCode: 0, stdout: isPomodoro(state) ? '前端模拟验证通过：计时控制、模式切换、任务增删改和响应式布局。' : '模拟验证通过：页面结构、表单校验、加载和结果状态。', ok: true })]), plan: planAt(3, isPomodoro(state)) };
    case 'repairing':
      return { ...append(state, 'previewing', '修复 Diff 已准备，正在回放重试验证并加载修复后的订单看板。', now, [
        tool('apply_edit', { path: '/demo/public/app.js', search: ORDER_ORIGINAL_JS, replace: ORDER_FIXED_JS }, now),
        tool('apply_edit', { path: '/demo/public/styles.css', search: ORDER_CSS, replace: ORDER_FIXED_CSS }, now + 1),
        tool('run_command', { cmd: 'demo-orders --retry --verify' }, now + 2, { ok: true, exitCode: 0, stdout: '前端模拟回放：6 条订单已渲染；ORD-1003 金额与日期标黄；原始 mock 数据未修改；重试后无渲染异常。' }),
      ]), html: orderDemoHtml(true), plan: errorPlanAt(5), files: state.files.map(file =>
        file.path.endsWith('/app.js') ? { path: file.path, op: 'edit', search: ORDER_ORIGINAL_JS, replace: ORDER_FIXED_JS }
          : file.path.endsWith('/styles.css') ? { path: file.path, op: 'edit', search: ORDER_CSS, replace: ORDER_FIXED_CSS } : file) };
    case 'previewing':
      if (isErrorRepair(state)) return { ...append(state, 'complete', '### 异常修复演示已完成\n\n6 条订单均可显示，ORD-1003 的异常字段标黄并保留原始值，其余订单正常展示。\n\n可在右侧重新加载验证，或切换“文件”查看修复 Diff。\n\n本次为前端模拟回放，未调用模型或执行后端任务。', now), plan: errorPlanAt(6) };
      if (state.scenario === 'preview_error' && state.previewAttempt === 0) return append(state, 'preview_error', '模拟异常 · 预览加载失败。生成文件可继续查看，点击重新加载预览可恢复。', now);
      return { ...append(state, 'complete', isPomodoro(state) ? '### 番茄钟已交付\n\n支持专注 / 短休 / 长休、开始与暂停、待办清单和专注统计。\n\n在右侧预览中直接体验，也可以切换查看需求、计划和代码改动。\n\n本次为前端演示回放，未调用模型或执行后端任务。' : '演示交付完成。右侧可查看需求摘要、已完成计划、代码改动和可交互预览。你也可以继续输入新的需求，开始下一次演示。', now), plan: planAt(4, isPomodoro(state)) };
    default: return state;
  }
}
