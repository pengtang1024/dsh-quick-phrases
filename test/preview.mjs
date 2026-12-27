// Static preview for dsh-quick-phrases — renders the real manager component and
// the real chip row to HTML, styles them with the host's own design tokens, and
// writes dark + light pages to /tmp so a headless browser can screenshot them.
//
//   node test/preview.mjs            # writes /tmp/dqp-{dark,light}.html
//   node test/preview.mjs --shot     # also screenshots with headless chromium
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PKG = path.resolve(HERE, '..')
const SOURCE = fs.readFileSync(path.join(PKG, 'client.js'), 'utf8')

// Host assets are only needed for the themed screenshots; HTML output works without them.
const ASAR = process.env.DQP_ASAR || '/opt/DSH NEXT/resources/app.asar/node_modules/@deepseek-ai'
const THEME_CSS = path.join(ASAR, 'dsh-client-ui-theme/src/styles/design-platform.css')
// Chromium: explicit env first, then the Playwright browser cache, else skip screenshots.
function findChrome() {
  const cache = path.join(process.env.HOME || '', '.cache', 'ms-playwright')
  try {
    for (const dir of fs.readdirSync(cache).sort().reverse()) {
      if (!dir.startsWith('chromium')) continue
      for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const candidate = path.join(cache, dir, sub)
        if (fs.existsSync(candidate)) return candidate
      }
    }
  } catch (error) {
    // No Playwright cache: screenshots stay skipped.
  }
  return ''
}
const CHROME = process.env.DQP_CHROME || process.env.CHROME_PATH || findChrome()

/* ---------------- loader + fake React (same shape as the smoke test) ---------------- */

const storage = new Map()
const localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
}

const stores = new Map()
let cells = []
let cursor = 0
function render(name, component, props) {
  cells = stores.get(name) ?? []
  stores.set(name, cells)
  cursor = 0
  return component(props)
}

const React = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children }
  },
  // Production rows are memoized; the sandbox only needs the component itself.
  memo: (component) => component,
  useState(init) {
    const index = cursor++
    if (!(index in cells)) cells[index] = typeof init === 'function' ? init() : init
    const set = (next) => {
      cells[index] = typeof next === 'function' ? next(cells[index]) : next
    }
    return [cells[index], set]
  },
  useEffect() {},
  useRef(value) {
    return { current: value ?? null }
  },
}

const loaded = []
const sandbox = {
  console,
  window: {
    localStorage,
    setTimeout: () => 1,
    clearTimeout: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  },
  require: (name) => {
    if (name === 'react') return React
    throw new Error('unexpected require: ' + name)
  },
}
sandbox.window.__ModuleLoader__ = { load: (spec) => loaded.push(spec) }
vm.createContext(sandbox)
vm.runInContext(SOURCE, sandbox, { filename: 'client.js' })

const plugin = loaded[0].factory(sandbox.require)

const registrations = []
const dicts = []
const t = (key) => dicts[0]?.zh?.[key] ?? key
const ctx = {
  effect: (fn) => fn(),
  locale: {
    register: (ns, dict) => (dicts.push({ ns, ...dict }), () => {}),
    bind: () => t,
  },
  slots: {
    entries: () => [],
    inject: (key, install) => install(),
    register: (options, component) => (registrations.push({ options, component }), () => {}),
  },
}
plugin.apply(ctx)

const manager = registrations.find((r) => r.options.name === 'settings.section').component
const dock = registrations.find((r) => r.options.id === 'quick-phrases-dock').component

/* ---------------- serializer ---------------- */

const VOID = new Set(['input', 'br', 'img', 'hr', 'meta', 'link'])
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const kebab = (k) => k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())
const styleText = (obj) =>
  Object.entries(obj)
    .filter(([, v]) => v != null && v !== false)
    .map(([k, v]) => kebab(k) + ':' + v)
    .join(';')

const SKIP = new Set(['key', 'onClick', 'onChange', 'onInput', 'onKeyDown', 'spellCheck', 'ref', 'dangerouslySetInnerHTML'])

function serialize(node) {
  if (node == null || node === false || node === true) return ''
  if (typeof node === 'string' || typeof node === 'number') return esc(node)
  if (Array.isArray(node)) return node.map(serialize).join('')
  const { type, props, children } = node
  // Hook-free function components (the memoized phrase row) render inline.
  if (typeof type === 'function') return serialize(type({ ...props, children }))
  const attrs = []
  let value = null
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false || SKIP.has(k)) continue
    if (k === 'value') { value = v; continue }
    if (k === 'className') { attrs.push('class="' + esc(v) + '"'); continue }
    if (k === 'style') { attrs.push('style="' + esc(styleText(v)) + '"'); continue }
    if (k === 'disabled') { if (v) attrs.push('disabled'); continue }
    attrs.push(k + '="' + esc(v) + '"')
  }
  if (type === 'input' && value != null) attrs.push('value="' + esc(value) + '"')
  const inner = type === 'textarea' ? esc(value ?? '')
    : type === 'input' ? ''
      // <style> is a raw-text element: quoted CSS selectors and content:"" must
      // reach the browser verbatim, not as &quot; entities.
      : type === 'style'
        ? children.map((child) => (typeof child === 'string' ? child : serialize(child))).join('')
        : children.map(serialize).join('')
  if (VOID.has(type)) return '<' + type + ' ' + attrs.join(' ') + '>'
  return '<' + type + ' ' + attrs.join(' ') + '>' + inner + '</' + type + '>'
}

/* ---------------- pages ---------------- */

const themeCss = fs.existsSync(THEME_CSS)
  ? fs.readFileSync(THEME_CSS, 'utf8')
  : '/* theme tokens not found — set DQP_ASAR to the host app.asar node_modules/@deepseek-ai */'

/* The completely hidden row must leave the page empty; the manager's row-mode
   control is the only way back, so render that state too instead of trusting
   it blind. */
function collectNodes(node, out = []) {
  if (node == null || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    node.forEach((child) => collectNodes(child, out))
    return out
  }
  // Hook-free function components (the memoized phrase row) render inline.
  if (typeof node.type === 'function') {
    collectNodes(node.type({ ...node.props, children: node.children }), out)
    return out
  }
  out.push(node)
  ;(node.children ?? []).forEach((child) => collectNodes(child, out))
  return out
}
const manageProps = { t }
// Settings are segmented buttons now; this adapter exposes value / onChange
// for the static preview's state setup (same shape as the old <select>).
const selectById = (id) => {
  const tree = render('preview-manager', manager, manageProps)
  const group = collectNodes(tree).find(
    (n) =>
      n.props?.id === id &&
      String(n.props?.className ?? '').split(/\s+/).includes('dqp-choices'),
  )
  if (!group) return undefined
  const buttons = collectNodes(group).filter(
    (n) => n.type === 'button' && String(n.props?.className ?? '').split(/\s+/).includes('dqp-choice'),
  )
  return {
    props: {
      id,
      get value() {
        const on = buttons.find((b) => b.props['aria-pressed'] === true)
        return on ? on.props['data-value'] : undefined
      },
      get disabled() {
        return buttons.length > 0 && buttons.every((b) => b.props.disabled === true)
      },
      onChange: (event) => {
        const target = buttons.find((b) => b.props['data-value'] === event.target.value)
        assert.ok(target, 'choice ' + event.target.value + ' exists in #' + id)
        if (target.props['aria-pressed'] !== true && target.props.disabled !== true) target.props.onClick()
      },
    },
  }
}
// Border, auto-hide, manage-entry and collapse-entry are now role=switch
// toggles (.dqp-switch). Read aria-checked and click the real button.
const switchById = (id) => {
  const tree = render('preview-manager', manager, manageProps)
  const button = collectNodes(tree).find(
    (n) =>
      n.type === 'button' &&
      n.props?.id === id &&
      String(n.props?.className ?? '').split(/\s+/).includes('dqp-switch'),
  )
  if (!button) return undefined
  return {
    props: {
      id,
      get checked() {
        return button.props['aria-checked'] === true
      },
      onClick() {
        button.props.onClick()
      },
    },
  }
}
const rowModeSelect = () => selectById('dqp-rowmode')
const manageSelect = () => switchById('dqp-manage')
assert.ok(rowModeSelect(), 'the manager offers a row-mode segmented control')
assert.ok(manageSelect(), 'the manager offers a manage-entry switch')
// The manager lands on phrases; settings previews click the settings tab.
const renderSettingsManager = (name) => {
  const tree = render(name, manager, manageProps)
  const tab = collectNodes(tree).find(
    (n) => n.type === 'button' && n.props?.id === 'dqp-tab-settings',
  )
  assert.ok(tab, 'the manager renders the settings tab button')
  if (tab.props['aria-selected'] !== true) tab.props.onClick()
  return render(name, manager, manageProps)
}
const dockStub = { t, inputActions: { setDraft() {} }, openManager: () => true }

rowModeSelect().props.onChange({ target: { value: 'hidden' } })
const hiddenManagerHtml = serialize(renderSettingsManager('preview-manager-hidden'))
const hiddenDockHtml = serialize(render('preview-dock-hidden', dock, dockStub))
assert.equal(hiddenDockHtml, '', 'a completely hidden row renders nothing at all')

// The row-mode and manage-entry states each get a render to look at.
const buttonsByClass = (tree, className) =>
  collectNodes(tree).filter(
    (n) => n.type === 'button' && String(n.props?.className ?? '').includes(className),
  )
rowModeSelect().props.onChange({ target: { value: 'pill' } })
const pillDockTree = render('preview-dock-pill', dock, dockStub)
const pillButtons = buttonsByClass(pillDockTree, 'dqp-chip')
assert.equal(pillButtons.length, 1, 'the folded row keeps one expand pill')
assert.ok(pillButtons[0].props.className.includes('dqp-chip-icon'), 'the pill is an icon pill')
assert.equal(pillButtons[0].props['aria-label'], t('dock.expandHint'), 'the pill keeps its accessible name')
assert.ok(collectNodes(pillDockTree).some((n) => n.type === 'svg'), 'the pill renders an svg')
const pillDockHtml = serialize(pillDockTree)
rowModeSelect().props.onChange({ target: { value: 'full' } })
const fullDockTree = render('preview-dock-full', dock, dockStub)
assert.equal(buttonsByClass(fullDockTree, 'dqp-chip-collapse').length, 1, 'the full row keeps the fold chip')
const collapseBtn = buttonsByClass(fullDockTree, 'dqp-chip-collapse')[0]
assert.equal(collapseBtn.props['aria-label'], t('dock.collapseHint'), 'the fold chip keeps its accessible name')
assert.ok(collectNodes(collapseBtn).some((n) => n.type === 'svg'), 'the fold chip renders an svg')
const fullDockHtml = serialize(fullDockTree)

assert.equal(manageSelect().props.checked, true, 'the manage entry defaults to shown (legacy text maps to icon)')
const manageIconTree = render('preview-dock-manage-icon', dock, dockStub)
assert.equal(buttonsByClass(manageIconTree, 'dqp-chip-manage').length, 1, 'the icon manage entry keeps one button')
assert.ok(collectNodes(manageIconTree).some((n) => n.type === 'svg'), 'the icon manage entry renders an svg')
assert.equal(
  buttonsByClass(manageIconTree, 'dqp-chip-manage')[0].props['aria-label'],
  t('dock.manage'),
  'the icon manage entry keeps its accessible name',
)
const manageIconDockHtml = serialize(manageIconTree)
manageSelect().props.onClick()
const manageHiddenTree = render('preview-dock-manage-hidden', dock, dockStub)
assert.equal(buttonsByClass(manageHiddenTree, 'dqp-chip-manage').length, 0, 'the hidden manage entry renders no manage chip')
assert.equal(buttonsByClass(manageHiddenTree, 'dqp-chip').length, 3, 'the two phrases and the fold chip still render')
const manageHiddenDockHtml = serialize(manageHiddenTree)
manageSelect().props.onClick() // back to the default for the pages below

// Settings screenshots render the real manager on its settings tab: the page
// defaults to phrases, and the live preview only mounts on the settings tab.
{
  const tree = render('manager', manager, manageProps)
  const settingsTab = collectNodes(tree).find(
    (n) => n.type === 'button' && n.props?.id === 'dqp-tab-settings',
  )
  assert.ok(settingsTab, 'the manager renders the settings tab button')
  assert.equal(settingsTab.props['aria-selected'], false, 'the manager defaults to the phrases tab')
  settingsTab.props.onClick()
}
const managerHtml = serialize(render('manager', manager, manageProps))
assert.ok(managerHtml.includes('dqp-panel-settings'), 'the settings screenshot keeps the settings panel')
assert.ok(managerHtml.includes('dqp-preview-card'), 'the settings screenshot renders the live preview')
assert.ok(managerHtml.includes('.dqp-switch[aria-checked="true"]'), 'the serialized manager style keeps raw quoted selectors')
assert.ok(managerHtml.includes('.dqp-tabs[data-tab="settings"]'), 'the serialized manager style keeps the tab selector')
assert.ok(!managerHtml.includes('[aria-checked=&quot;true&quot;]'), 'style text is not HTML-escaped')

const PAGE_CSS = `
  html, body { margin: 0; padding: 0; }
  body {
    background: var(--dsw-alias-bg-base, #1a1a1a);
    color: var(--dsw-alias-label-primary, #eee);
    font: 13px/20px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
    padding: 20px;
  }
  .stage { max-width: 720px; }
  .stage + .stage { margin-top: 18px; }
  .stage-label { font-size: 12px; color: var(--dsw-alias-label-caption, #7d7d7d); margin: 0 0 8px; }
`

for (const dark of [true, false]) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${themeCss}</style><style>${PAGE_CSS}</style></head>
<body${dark ? ' data-ds-dark-theme' : ''}>
<p class="stage-label">界面示意图 · 管理页（${dark ? '深色' : '浅色'}）</p>
<div class="stage">
${managerHtml}
</div></body></html>`
  const file = '/tmp/dqp-' + (dark ? 'dark' : 'light') + '.html'
  fs.writeFileSync(file, html)
  console.log('wrote', file, html.length + ' bytes')
}

/* Manager page in the hidden state: the status badge and the restore hint. */
for (const dark of [true, false]) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${themeCss}</style><style>${PAGE_CSS}</style></head>
<body${dark ? ' data-ds-dark-theme' : ''}>
<p class="stage-label">界面示意图 · 管理页（整排已隐藏，${dark ? '深色' : '浅色'}）</p>
<div class="stage">
${hiddenManagerHtml}
</div></body></html>`
  const file = '/tmp/dqp-hidden-' + (dark ? 'dark' : 'light') + '.html'
  fs.writeFileSync(file, html)
  console.log('wrote', file, html.length + ' bytes')
}

/* Row-mode / manage-entry showcase: the visibility states of the row and both
   manage entries, so the segmented options can be eyeballed. */
for (const dark of [true, false]) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${themeCss}</style><style>${PAGE_CSS}
    body { padding: 16px; }
    .composer { max-width: 640px; border-radius: 22px; padding: 14px 16px 10px; background: var(--dsw-alias-bg-layer-1, #262626); box-shadow: inset 0 0 0 .5px var(--dsw-alias-border-l2, #444); }
    .line { height: 34px; color: var(--dsw-alias-label-caption, #7d7d7d); }
    .status { display: flex; align-items: center; gap: 10px; margin-top: 6px; font-size: 12px; color: var(--dsw-alias-label-caption, #7d7d7d); }
  </style></head>
<body${dark ? ' data-ds-dark-theme' : ''}>
<p class="stage-label">界面示意图 · 短语行显示：显示整排（${dark ? '深色' : '浅色'}）</p><div class="composer"><div class="line">发消息或创建任务，/ 调用指令，@ 文件或对话</div>
<div class="status"><span>3 轮 114 步 · 120 tok/s</span><span style="margin-left:auto"></span>${fullDockHtml}</div></div>
<p class="stage-label">界面示意图 · 短语行显示：收成胶囊</p><div class="composer"><div class="line">发消息或创建任务，/ 调用指令，@ 文件或对话</div>
<div class="status"><span>3 轮 114 步 · 120 tok/s</span><span style="margin-left:auto"></span>${pillDockHtml}</div></div>
<p class="stage-label">界面示意图 · 短语行显示：彻底隐藏（这里什么都不渲染，连胶囊都没有）</p><div class="composer"><div class="line">发消息或创建任务，/ 调用指令，@ 文件或对话</div>
<div class="status"><span>3 轮 114 步 · 120 tok/s</span><span style="margin-left:auto"></span>${hiddenDockHtml}</div></div>
<p class="stage-label">界面示意图 · 管理入口：齿轮图标</p><div class="composer"><div class="line">发消息或创建任务，/ 调用指令，@ 文件或对话</div>
<div class="status"><span>3 轮 114 步 · 120 tok/s</span><span style="margin-left:auto"></span>${manageIconDockHtml}</div></div>
<p class="stage-label">界面示意图 · 管理入口：隐藏（短语行仍然可用）</p><div class="composer"><div class="line">发消息或创建任务，/ 调用指令，@ 文件或对话</div>
<div class="status"><span>3 轮 114 步 · 120 tok/s</span><span style="margin-left:auto"></span>${manageHiddenDockHtml}</div></div>
</body></html>`
  const file = '/tmp/dqp-modes-' + (dark ? 'dark' : 'light') + '.html'
  fs.writeFileSync(file, html)
  console.log('wrote', file)
}

/* Chips-only page: same row, in both themes, for a close look at the composer surface. */
{
  const dockHtmlForChips = serialize(render('dock', dock, { t, inputActions: { setDraft() {} }, openManager: () => true }))
  const draftDockProps = {
    t,
    inputActions: { setDraft() {} },
    openManager: () => true,
    useInput: (sel) => sel({ draft: '帮我补一下这段说明', attachmentIds: [] }),
  }
  const dockHtmlFolded = serialize(render('dock-folded', dock, draftDockProps))
  const chips = `<!doctype html><html><head><meta charset="utf-8"><style>${themeCss}</style><style>${PAGE_CSS}
    body { padding: 16px; }
    .composer { max-width: 640px; border-radius: 22px; padding: 14px 16px 10px; background: var(--dsw-alias-bg-layer-1, #262626); box-shadow: inset 0 0 0 .5px var(--dsw-alias-border-l2, #444); }
    .composer + .stage-label { margin-top: 18px; }
    .line { height: 34px; color: var(--dsw-alias-label-caption, #7d7d7d); }
    .status { display: flex; align-items: center; gap: 10px; margin-top: 6px; font-size: 12px; color: var(--dsw-alias-label-caption, #7d7d7d); }
  </style></head>
<body><p class="stage-label">界面示意图 · 短语行（深色 / 浅色）</p><div class="composer"><div class="line">发消息或创建任务，/ 调用指令，@ 文件或对话</div>
<div class="status"><span>3 轮 114 步 · 120 tok/s</span><span style="margin-left:auto"></span>${dockHtmlForChips}</div></div>
<p class="stage-label">界面示意图 · 输入框有草稿时自动收起</p><div class="composer"><div class="line">帮我补一下这段说明</div>
<div class="status"><span>3 轮 114 步 · 120 tok/s</span><span style="margin-left:auto"></span>${dockHtmlFolded}</div></div>
<p class="stage-label">界面示意图 · 整排完全隐藏（这里什么都不渲染，连胶囊都没有）</p><div class="composer"><div class="line">发消息或创建任务，/ 调用指令，@ 文件或对话</div>
<div class="status"><span>3 轮 114 步 · 120 tok/s</span><span style="margin-left:auto"></span>${hiddenDockHtml}</div></div></body></html>`
  for (const dark of [true, false]) {
    const file = '/tmp/dqp-chips-' + (dark ? 'dark' : 'light') + '.html'
    fs.writeFileSync(file, chips.replace('<body>', '<body' + (dark ? ' data-ds-dark-theme' : '') + '>'))
    console.log('wrote', file)
  }
}

/* Narrow-screen degradation: the same row at four probe widths, so the
   collapse -> manage -> phrases-from-the-end order can be eyeballed. */
{
  const widthProbe = sandbox.window.__DQP_WIDTH_FIT__
  assert.ok(widthProbe && typeof widthProbe.fit === 'function', 'the width-fit probe is available')

  // Four phrases make every shedding step visible at once.
  const clickButton = (tree, className, index = 0) => {
    const btn = buttonsByClass(tree, className)[index]
    assert.ok(btn, 'button ' + className + '[' + index + '] exists')
    btn.props.onClick()
  }
  const managerRows = () =>
    collectNodes(render('preview-widthfit-manager', manager, { t })).filter(
      (n) => n.type === 'div' && String(n.props?.className ?? '').split(' ').includes('dqp-row'),
    )
  clickButton(render('preview-widthfit-manager', manager, { t }), 'dqp-btn-primary')
  clickButton(render('preview-widthfit-manager', manager, { t }), 'dqp-btn-primary')
  const extra = [['提交', '提交改动并推送'], ['推送', '推送到远端']]
  extra.forEach(([label, text], i) => {
    const row = managerRows()[2 + i]
    assert.ok(row, 'the added manager row exists')
    const input = collectNodes(row).find((n) => n.type === 'input')
    const textarea = collectNodes(row).find((n) => n.type === 'textarea')
    assert.ok(input && textarea, 'the added row has label and sent-text editors')
    input.props.onChange({ target: { value: label } })
    textarea.props.onChange({ target: { value: text } })
  })

  // Four 50px phrases + 24px collapse + 24px manage + gaps of 6px.
  widthProbe.setChipWidths([50, 50, 50, 50])
  widthProbe.setTrailingWidths(24, 24)
  const tiers = [
    { name: 'wide', px: 280, label: '宽（全部保留）', expect: ['继续', '发版', '提交', '推送', 'collapse', 'manage'] },
    { name: 'medium', px: 250, label: '中（先丢收起）', expect: ['继续', '发版', '提交', '推送', 'manage'] },
    { name: 'narrow', px: 150, label: '窄（再丢管理，短语从末尾丢）', expect: ['继续', '发版'] },
    { name: 'extreme', px: 40, label: '极窄（只剩第一条短语）', expect: ['继续'] },
  ]
  const tierHtml = []
  for (const tier of tiers) {
    widthProbe.setAvailableWidth(tier.px)
    const tree = render('preview-widthfit-' + tier.name, dock, dockStub)
    const textOf = (node) => {
      if (node == null || node === false) return ''
      if (typeof node === 'string' || typeof node === 'number') return String(node)
      if (Array.isArray(node)) return node.map(textOf).join('')
      return (node.children ?? []).map(textOf).join('')
    }
    const kinds = buttonsByClass(tree, 'dqp-chip').map((btn) => {
      const cn = String(btn.props?.className ?? '')
      if (cn.includes('dqp-chip-collapse')) return 'collapse'
      if (cn.includes('dqp-chip-manage')) return 'manage'
      return textOf(btn).trim()
    })
    assert.deepEqual(kinds, tier.expect, tier.name + ' tier sheds chips in priority order')
    tierHtml.push(
      `<p class="stage-label">界面示意图 · ${tier.label}（可用宽度 ${tier.px}px）</p>` +
      `<div class="composer"><div class="line">发消息或创建任务，/ 调用指令，@ 文件或对话</div>` +
      `<div class="status"><span>3 轮 114 步 · 120 tok/s</span><span style="margin-left:auto"></span>${serialize(tree)}</div></div>`,
    )
  }
  widthProbe.reset() // restore real DOM measurement after the probe-driven renders

  const widthCss = `
    body { padding: 16px; }
    .composer { width: 300px; box-sizing: border-box; border-radius: 22px; padding: 14px 16px 10px; background: var(--dsw-alias-bg-layer-1, #262626); box-shadow: inset 0 0 0 .5px var(--dsw-alias-border-l2, #444); }
    .composer + .stage-label { margin-top: 18px; }
    .line { height: 34px; color: var(--dsw-alias-label-caption, #7d7d7d); }
    .status { display: flex; align-items: center; gap: 10px; margin-top: 6px; font-size: 12px; color: var(--dsw-alias-label-caption, #7d7d7d); }
  `
  for (const dark of [true, false]) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>${themeCss}</style><style>${PAGE_CSS}${widthCss}</style></head>
<body${dark ? ' data-ds-dark-theme' : ''}>
<p class="stage-label">界面示意图 · 短语行按宽度逐级舍弃（${dark ? '深色' : '浅色'}）</p>
${tierHtml.join('\n')}
</body></html>`
    const file = '/tmp/dqp-widthfit-' + (dark ? 'dark' : 'light') + '.html'
    fs.writeFileSync(file, html)
    console.log('wrote', file)
  }
}

/* Stack page: below / above placements inside a composer stack. This is a
   hand-built approximation of the host InputBar geometry (`.hostRoot` +
   `.hostDock`), not the live host wrapper: the row keeps width:auto, and
   ContextMeter sits after it in the flex wrapper. Only the above input.dock row
   keeps the card-inset geometry. */
{
  const topReg = registrations.find((r) => r.options.id === 'quick-phrases-top')
  const dockReg = registrations.find((r) => r.options.id === 'quick-phrases-dock')
  const managerReg = registrations.find((r) => r.options.name === 'settings.section')
  const props = { t, inputActions: { setDraft() {} }, openManager: () => true }
  const hasDockClass = (tree, token) => collectNodes(tree).some(
    (n) => String(n.props?.className ?? '').split(/\s+/).includes(token),
  )
  const dockTree2 = render('dock', dockReg.component, props)
  const dockHtml2 = serialize(dockTree2)
  assert.ok(dockHtml2.includes('dqp-dock'), 'the default composer.dock row renders')
  assert.ok(!hasDockClass(dockTree2, 'dqp-dock-fill'), 'the default composer.dock row has no fill width override')
  assert.ok(!hasDockClass(dockTree2, 'dqp-dock-inset'), 'the default composer.dock row has no inset geometry')
  // Only the selected placement renders, so switch it through the manager's own
  // control instead of poking at module state.
  const managerTree = render('preview-manager', managerReg.component, { t })
  const placementChoices = collectNodes(managerTree).find(
    (n) =>
      n.props?.id === 'dqp-placement' &&
      String(n.props?.className ?? '').split(/\s+/).includes('dqp-choices'),
  )
  assert.ok(placementChoices, 'the manager offers a position segmented control')
  const inputDockChoice = collectNodes(placementChoices).find(
    (n) => n.type === 'button' && n.props['data-value'] === 'input-dock',
  )
  assert.ok(inputDockChoice, 'the position control offers the above-composer option')
  inputDockChoice.props.onClick()
  const topTree = render('top', topReg.component, props)
  const topHtml = serialize(topTree)
  assert.ok(hasDockClass(topTree, 'dqp-dock-inset'), 'the above-composer row keeps the card-inset geometry')
  assert.ok(!hasDockClass(topTree, 'dqp-dock-fill'), 'the above-composer row has no fill width override')
  // Approximate the InputBar card geometry: `width:100%; max-width: var(--dsh-composer-card-max-width)`.
  const CARD = `<div style="width:100%;max-width:var(--dsh-composer-card-max-width);
    margin:0 auto;box-sizing:border-box;padding:14px 16px 10px;border-radius:22px;
    background:var(--dsw-alias-bg-layer-1,#262626);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2,#444)">
    <div style="color:var(--dsw-alias-label-caption,#7d7d7d);font-size:13px">发消息或创建任务，/ 调用指令，@ 文件或对话</div>
    <div style="display:flex;gap:10px;margin-top:12px;color:var(--dsw-alias-label-caption,#7d7d7d);font-size:12px">＋ ⓘ 完全权限 · PUA<span style="margin-left:auto">DeepSeek V4.1 Flash Max</span></div>
  </div>`
  const METER = '<span class="meter" aria-hidden="true">6 轮</span>'
  const stackCss = `
    .col { width: 900px; box-sizing: border-box; display: flex; flex-direction: column; gap: 6px;
      --dsh-composer-card-max-width: 700px; --dsh-composer-side-clearance: 16px; --dsh-composer-dock-inset: 8px;
      padding: 10px 0; }
    .col-label { font-size: 11px; color: var(--dsw-alias-label-caption,#7d7d7d); }
    .hostRoot { display: flex; flex-direction: column; align-items: center; box-sizing: border-box;
      width: 100%; padding: 0 var(--dsh-composer-side-clearance); }
    .hostDock { display: flex; justify-content: center; align-items: center; gap: 12px;
      width: auto; max-width: 100%; }
    .meter { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center;
      box-sizing: border-box; width: 60px; height: 20px;
      border-radius: 999px; border: .5px solid var(--dsw-alias-border-l2, #494949);
      background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,.05));
      color: var(--dsw-alias-label-caption, #7d7d7d); font-size: 11px; white-space: nowrap; }
  `
  const page = (dark) => `<!doctype html><html><head><meta charset="utf-8"><style>${themeCss}</style><style>${PAGE_CSS}${stackCss}</style></head>
<body${dark ? ' data-ds-dark-theme' : ''}>
<p class="stage-label">界面示意图 · 输入框下方（hostRoot · 无 ContextMeter）</p>
<div class="col"><div class="hostRoot">${CARD}<div class="hostDock">${dockHtml2}</div></div></div>
<p class="stage-label">界面示意图 · 输入框下方（hostRoot · 有 ContextMeter 占位）</p>
<div class="col"><div class="hostRoot">${CARD}<div class="hostDock">${dockHtml2}${METER}</div></div></div>
<p class="stage-label">界面示意图 · 输入框上方（inset 对齐卡片）</p>
<div class="col">${topHtml}${CARD}</div>
</body></html>`
  for (const dark of [true, false]) {
    const file = '/tmp/dqp-stack-' + (dark ? 'dark' : 'light') + '.html'
    fs.writeFileSync(file, page(dark))
    console.log('wrote', file)
  }
}

/* Narrow-screen manager preview: the real manager HTML at phone widths (390px and
   320px), so the compact @media (max-width:560px) layout can be eyeballed —
   labels above full-width segmented choices, full explanation lines, 36px
   controls, wrapped previews, and no horizontal overflow. The --shot sizes
   below set the device width so the stylesheet's media query actually applies. */
for (const width of [390, 320]) {
  for (const dark of [true, false]) {
    const narrowCss = `
      html, body { width: 100%; max-width: 100%; box-sizing: border-box; }
      body { padding: 0; }
      .viewport { width: 100%; box-sizing: border-box; }
      .probe { margin: 0; padding: 6px 12px; font: 11px/16px monospace; color: var(--dsw-alias-label-secondary, #b9b9b9); }
      .overflow-pass { color: #4caf50; }
      .overflow-fail { color: #e35d5d; font-weight: bold; }
    `
    // The inline probe measures real layout width; the screenshot shows the
    // result next to the page, so a horizontal overflow cannot hide in a PNG.
    const overflowProbe = `<script>
      window.addEventListener('load', function () {
        var root = document.documentElement;
        var overflow = root.scrollWidth - root.clientWidth;
        var el = document.getElementById('overflow-result');
        el.textContent = overflow <= 0 ? '无横向溢出 (scrollWidth=' + root.scrollWidth + ')' :
          '横向溢出 ' + overflow + 'px (clientWidth=' + root.clientWidth + ', scrollWidth=' + root.scrollWidth + ')';
        el.className = overflow <= 0 ? 'overflow-pass' : 'overflow-fail';
      });
    </script>`
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=${width}, initial-scale=1"><style>${themeCss}</style><style>${PAGE_CSS}${narrowCss}</style>${overflowProbe}</head>
<body${dark ? ' data-ds-dark-theme' : ''}>
<p class="probe">窄屏预览 · 管理页 ${width}px（${dark ? '深色' : '浅色'}）· 横向检查：<span id="overflow-result">测量中…</span></p>
<div class="viewport">
${managerHtml}
</div></body></html>`
    const file = '/tmp/dqp-narrow-' + width + '-' + (dark ? 'dark' : 'light') + '.html'
    fs.writeFileSync(file, html)
    assert.ok(html.includes('class="dqp-help"'), 'the narrow ' + width + 'px page keeps its option explanations')
    assert.ok(html.includes('class="dqp-info'), 'the narrow ' + width + 'px page keeps its info toggles')
    assert.ok(html.includes('class="dqp-help" hidden="true"'), 'the explanations stay in the DOM hidden until toggled')
    assert.ok(html.includes('dqp-icon-danger'), 'the narrow ' + width + 'px page keeps the delete controls')
    assert.ok(html.includes('dqp-star-link'), 'the narrow ' + width + 'px page keeps the star link')
    console.log('wrote', file, html.length + ' bytes')
  }
}

/* Mobile-width composer preview: rowstyle=group + density=compact inside an
   approximate `.hostRoot` / centred `.hostDock` InputBar-geometry wrapper, with
   the ContextMeter placeholder after the row (host order). These static pages
   do not run React effects, so their probe only reports the unmeasured static
   layout numbers (clientWidth/scrollWidth/group children/only-child). */
{
  const dockReg = registrations.find((r) => r.options.id === 'quick-phrases-dock')
  const setSelect = (id, value) => {
    const select = selectById(id)
    assert.ok(select, 'the manager offers the ' + id + ' segmented control')
    select.props.onChange({ target: { value } })
  }
  setSelect('dqp-placement', 'composer-dock')
  setSelect('dqp-rowmode', 'group')
  setSelect('dqp-density', 'compact')

  const mobileManagerRows = () =>
    collectNodes(render('preview-mobile-manager', manager, { t })).filter(
      (n) => n.type === 'div' && String(n.props?.className ?? '').split(/\s+/).includes('dqp-row'),
    )
  const rowField = (row, match) => collectNodes(row).find(match)
  const labelInputOf = (row) =>
    rowField(row, (n) => n.type === 'input' && String(n.props?.className ?? '').split(/\s+/).includes('dqp-label-input'))
  const textareaOf = (row) =>
    rowField(row, (n) => n.type === 'textarea' && String(n.props?.className ?? '').split(/\s+/).includes('dqp-textarea'))
  const eyeOf = (row) =>
    rowField(row, (n) => n.type === 'button' && String(n.props?.className ?? '').split(/\s+/).includes('dqp-eye'))
  const slotOf = (row) =>
    rowField(row, (n) => n.type === 'button' && String(n.props?.className ?? '').split(/\s+/).includes('dqp-slot'))
  const mobileDockTree = (name) =>
    render(name, dockReg.component, { t, inputActions: { setDraft() {} }, openManager: () => true })
  const mobileDock = (tree) => serialize(tree)
  const hasDockClass = (tree, token) => collectNodes(tree).some(
    (n) => String(n.props?.className ?? '').split(/\s+/).includes(token),
  )

  const phraseRowCount = mobileManagerRows().length
  assert.ok(phraseRowCount >= 2, 'the mobile preview has phrases to render')
  // Default variant: keep only the first two (the default 继续 / 发版 pair).
  for (let i = 2; i < phraseRowCount; i += 1) eyeOf(mobileManagerRows()[i]).props.onClick()
  const defaultDockTree = mobileDockTree('preview-mobile-dock-default')
  const defaultDockHtml = mobileDock(defaultDockTree)
  assert.ok(defaultDockHtml.includes('dqp-group'), 'the mobile default preview renders the grouped row')
  assert.ok(defaultDockHtml.includes('dqp-density-compact'), 'the mobile default preview uses compact density')
  assert.ok(!hasDockClass(defaultDockTree, 'dqp-dock-fill'), 'the mobile composer-dock row has no fill width override')
  assert.ok(!hasDockClass(defaultDockTree, 'dqp-dock-inset'), 'the mobile composer-dock row has no inset geometry')
  assert.ok(defaultDockHtml.includes('继续') && defaultDockHtml.includes('发版'), 'the default two phrases render')

  // Unhide every row, then make them long phrases for the overflow case.
  for (let i = 2; i < phraseRowCount; i += 1) eyeOf(mobileManagerRows()[i]).props.onClick()
  const longVariants = [
    ['继续当前任务', '继续当前任务并说明下一步计划'],
    ['提交并推送', '提交并推送当前分支的全部改动'],
    ['运行完整测试', '运行完整测试套件并附上退出码'],
    ['整理改动说明', '整理本次改动说明并更新变更记录'],
  ]
  for (let i = 0; i < phraseRowCount; i += 1) {
    const spec = longVariants[i] || ['较长短语 ' + (i + 1), '第 ' + (i + 1) + ' 条较长的快捷短语内容']
    const row = mobileManagerRows()[i]
    const input = labelInputOf(row)
    const textarea = textareaOf(row)
    assert.ok(input && textarea, 'the mobile phrase row ' + i + ' has label and text editors')
    input.props.onChange({ target: { value: spec[0] } })
    textarea.props.onChange({ target: { value: spec[1] } })
  }
  const longDockHtml = mobileDock(mobileDockTree('preview-mobile-dock-long'))
  assert.ok(longDockHtml.includes('dqp-group'), 'the long-phrase preview renders the grouped row')
  assert.ok(longDockHtml.includes('继续当前任务'), 'the long-phrase preview renders the long labels')

  // Icon variant: give every row a built-in glyph, so compact group segments
  // collapse to icon-only squares.
  const iconIds = ['play', 'check', 'deploy', 'bug']
  for (let i = 0; i < phraseRowCount; i += 1) {
    const iconId = iconIds[i % iconIds.length]
    slotOf(mobileManagerRows()[i]).props.onClick()
    const tree = render('preview-mobile-manager', manager, { t })
    const pop = collectNodes(tree).find(
      (n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop'),
    )
    assert.ok(pop, 'the icon picker opens for mobile row ' + i)
    const choice = collectNodes(pop).find((n) => n.type === 'button' && n.props?.['data-icon'] === iconId)
    assert.ok(choice, 'the icon picker offers ' + iconId)
    choice.props.onClick()
  }
  const iconDockHtml = mobileDock(mobileDockTree('preview-mobile-dock-icons'))
  assert.ok(iconDockHtml.includes('dqp-group'), 'the icon preview renders the grouped row')
  assert.ok(iconDockHtml.includes('<svg'), 'the icon preview renders built-in svg glyphs')

  const METER = '<span class="meter" aria-hidden="true">6 轮</span>'
  const mobileCss = `
    html, body { width: 100%; max-width: 100%; box-sizing: border-box; }
    body { padding: 0; }
    .mobile-stage > .stage-label { margin: 8px 10px 6px; }
    .mobile-stage + .mobile-stage { margin-top: 14px; padding-top: 12px; border-top: .5px solid var(--dsw-alias-border-l1, #3a3a3a); }
    .hostRoot { display: flex; flex-direction: column; align-items: center; box-sizing: border-box;
      max-width: 100%; margin: 0 auto; padding: 8px var(--dsh-composer-side-clearance, 16px);
      --dsh-composer-side-clearance: 16px; --dsh-composer-dock-inset: 8px; --dsh-composer-card-max-width: 700px; }
    .hostDock { display: flex; justify-content: center; align-items: center; gap: 12px;
      width: auto; max-width: 100%; }
    .meter { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center;
      box-sizing: border-box; width: 60px; height: 20px;
      border-radius: 999px; border: .5px solid var(--dsw-alias-border-l2, #494949);
      background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,.05));
      color: var(--dsw-alias-label-caption, #7d7d7d); font-size: 11px; white-space: nowrap; }
    .mobile-metrics { margin: 5px 10px 0; font: 11px/16px monospace; color: var(--dsw-alias-label-secondary, #b9b9b9); }
  `
  const mobileProbe = `<script>
    (function () {
      function report() {
        var stages = document.querySelectorAll('[data-mobile-stage]');
        for (var i = 0; i < stages.length; i += 1) {
          var stage = stages[i];
          var dock = stage.querySelector('.dqp-dock');
          var group = stage.querySelector('.dqp-group');
          var only = stage.querySelector('.dqp-group .dqp-chip:only-child');
          var out = stage.querySelector('.mobile-metrics');
          if (!out) continue;
          out.textContent = 'dock clientWidth=' + (dock ? dock.clientWidth : 'n/a') +
            ' scrollWidth=' + (dock ? dock.scrollWidth : 'n/a') +
            ' · group children=' + (group ? group.children.length : 0) +
            ' · only-child=' + (only ? 'yes' : 'no');
        }
      }
      if (document.readyState === 'complete') report();
      else window.addEventListener('load', report);
    })();
  </script>`
  const variants = [
    { label: '默认两条（继续 / 发版）', html: defaultDockHtml },
    { label: '4 条长短语', html: longDockHtml },
    { label: '4 条图标短语', html: iconDockHtml },
  ]
  const stageHtml = (width, variant, withMeter) => `<div class="mobile-stage" data-mobile-stage>
  <p class="stage-label">${variant.label} · ${withMeter ? '含 ContextMeter 占位' : '无 ContextMeter'} · ${width}px</p>
  <div class="hostRoot" style="width:${width}px">
    <div class="hostDock">${variant.html}${withMeter ? METER : ''}</div>
  </div>
  <p class="mobile-metrics">测量中…</p>
</div>`
  for (const width of [320, 360, 390]) {
    const stages = []
    for (const variant of variants) {
      for (const withMeter of [false, true]) stages.push(stageHtml(width, variant, withMeter))
    }
    for (const dark of [true, false]) {
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=${width}, initial-scale=1">
<style>${themeCss}</style><style>${PAGE_CSS}${mobileCss}</style></head>
<body${dark ? ' data-ds-dark-theme' : ''}>
${stages.join('\n')}
${mobileProbe}
</body></html>`
      const file = '/tmp/dqp-mobile-' + width + '-' + (dark ? 'dark' : 'light') + '.html'
      fs.writeFileSync(file, html)
      assert.ok(html.includes('dqp-group'), 'the ' + width + 'px mobile preview contains a grouped row')
      assert.ok(html.includes('dqp-dock'), 'the ' + width + 'px mobile preview contains the dock row')
      assert.ok(html.includes('clientWidth') && html.includes('scrollWidth'), 'the ' + width + 'px mobile preview reports layout metrics')
      assert.ok(html.includes('data-mobile-stage'), 'the ' + width + 'px mobile preview marks its stages for the probe')
      console.log('wrote', file, html.length + ' bytes')
    }
  }
  setSelect('dqp-rowmode', 'full')
  setSelect('dqp-density', 'standard')
}

if (process.argv.includes('--shot')) {
  const shots = [
    ['/tmp/dqp-dark.html', '/tmp/dqp-dark.png', '760,1190'],
    ['/tmp/dqp-light.html', '/tmp/dqp-light.png', '760,1190'],
    ['/tmp/dqp-chips-dark.html', '/tmp/dqp-chips-dark.png', '700,300'],
    ['/tmp/dqp-chips-light.html', '/tmp/dqp-chips-light.png', '700,300'],
    ['/tmp/dqp-stack-dark.html', '/tmp/dqp-stack-dark.png', '980,460'],
    ['/tmp/dqp-stack-light.html', '/tmp/dqp-stack-light.png', '980,460'],
    ['/tmp/dqp-hidden-dark.html', '/tmp/dqp-hidden-dark.png', '760,700'],
    ['/tmp/dqp-hidden-light.html', '/tmp/dqp-hidden-light.png', '760,700'],
    ['/tmp/dqp-widthfit-dark.html', '/tmp/dqp-widthfit-dark.png', '420,1180'],
    ['/tmp/dqp-widthfit-light.html', '/tmp/dqp-widthfit-light.png', '420,1180'],
    ['/tmp/dqp-narrow-390-dark.html', '/tmp/dqp-narrow-390-dark.png', '390,1600'],
    ['/tmp/dqp-narrow-390-light.html', '/tmp/dqp-narrow-390-light.png', '390,1600'],
    ['/tmp/dqp-narrow-320-dark.html', '/tmp/dqp-narrow-320-dark.png', '320,1800'],
    ['/tmp/dqp-narrow-320-light.html', '/tmp/dqp-narrow-320-light.png', '320,1800'],
    ['/tmp/dqp-mobile-390-dark.html', '/tmp/dqp-mobile-390-dark.png', '390,1400'],
    ['/tmp/dqp-mobile-390-light.html', '/tmp/dqp-mobile-390-light.png', '390,1400'],
    ['/tmp/dqp-mobile-360-dark.html', '/tmp/dqp-mobile-360-dark.png', '360,1400'],
    ['/tmp/dqp-mobile-360-light.html', '/tmp/dqp-mobile-360-light.png', '360,1400'],
    ['/tmp/dqp-mobile-320-dark.html', '/tmp/dqp-mobile-320-dark.png', '320,1400'],
    ['/tmp/dqp-mobile-320-light.html', '/tmp/dqp-mobile-320-light.png', '320,1400'],
  ]
  const chromeMissing = !fs.existsSync(CHROME)
  if (chromeMissing) {
    console.log('skip screenshots: no chrome at ' + CHROME + ' (set DQP_CHROME to a chromium binary)')
  }
  for (const [html, out, size] of chromeMissing ? [] : shots) {
    execFileSync(CHROME, [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--force-device-scale-factor=2',
      '--window-size=' + size,
      '--virtual-time-budget=2000',
      '--screenshot=' + out,
      'file://' + html,
    ], { stdio: 'inherit' })
    console.log('shot', out)
  }
}
