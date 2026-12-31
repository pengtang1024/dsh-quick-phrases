// Smoke test for dsh-quick-phrases/client.js — runs the real file in a sandbox
// with a minimal React + module-loader stand-in, drives the components' own
// event handlers, and asserts on the state that would be persisted.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'

const SOURCE = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')

const storage = new Map()
const failSetItemKeys = new Set()
const localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => {
    if (failSetItemKeys.has(k)) throw new Error('storage write blocked: ' + k)
    storage.set(k, String(v))
  },
  removeItem: (k) => storage.delete(k),
}
function setStorageFailure(key, failing) {
  if (failing) failSetItemKeys.add(key)
  else failSetItemKeys.delete(key)
}

/* ------------------------------------------------------------------ *
 * Fidelity harness. The earlier sandbox ran effects synchronously and
 * handed out a fresh useRef object on every render, which silently
 * bypassed the real measurement useEffect (and its deferred rAF chain).
 * Here hook cells persist per component instance, effects run after the
 * element tree is committed (with cleanups), and the rAF / setTimeout /
 * ResizeObserver seams plus a measurable fake DOM are controllable.
 * ------------------------------------------------------------------ */

const storageListeners = new Set()
const focusListeners = new Set()
const frames = []
let frameSeq = 0
let rafScheduled = 0
let timeoutScheduled = 0
let useRaf = true
let useComputedStyle = true
const observers = []
class FakeResizeObserver {
  constructor(cb) {
    this.cb = cb
    this.targets = []
    observers.push(this)
  }
  observe(target) { this.targets.push(target) }
  disconnect() { this.targets = []; this.disconnected = true }
  fire() { this.cb() }
}
let ResizeObserverCtor = FakeResizeObserver

function scheduleFrame(cb, kind) {
  const id = ++frameSeq
  frames.push({ id, cb, kind })
  if (kind === 'raf') rafScheduled += 1
  else timeoutScheduled += 1
  return id
}
function cancelFrame(id) {
  const at = frames.findIndex((job) => job.id === id)
  if (at >= 0) frames.splice(at, 1)
}
function flushFrames(limit = 1000) {
  let ran = 0
  while (frames.length > 0 && ran < limit) {
    const job = frames.shift()
    ran += 1
    job.cb()
  }
  return ran
}
function resetFrames() {
  frames.length = 0
  rafScheduled = 0
  timeoutScheduled = 0
}

const dom = { rowWidth: 0, rowRectWidth: null, childWidths: {}, rowPaddingLeft: '0px', rowPaddingRight: '0px' }
function childWidth(el) {
  const props = el.props ?? {}
  const cacheId = props['data-dqp-cache-id']
  const id = props['data-dqp-phrase-id']
  if (id !== undefined && id !== null) {
    if (cacheId !== undefined && cacheId !== null && Object.prototype.hasOwnProperty.call(dom.childWidths, cacheId)) {
      return dom.childWidths[cacheId]
    }
    return dom.childWidths[id] ?? 0
  }
  const cn = String(props.className ?? '')
  if (cn.includes('dqp-chip-collapse')) return dom.childWidths.collapse ?? 0
  if (cn.includes('dqp-chip-manage')) return dom.childWidths.manage ?? 0
  if (cn.includes('dqp-pill')) return dom.childWidths.pill ?? 0
  return dom.childWidths.other ?? 0
}
function flattenChildren(items, out = []) {
  for (const item of items) {
    if (Array.isArray(item)) flattenChildren(item, out)
    else if (item !== null && item !== undefined && typeof item === 'object') out.push(item)
  }
  return out
}
function makeDomNode(el) {
  const props = el.props ?? {}
  const attrs = {}
  for (const [key, value] of Object.entries(props)) {
    if (['children', 'ref', 'key', 'style'].includes(key)) continue
    if (value == null || typeof value === 'function' || typeof value === 'object') continue
    attrs[key] = value
  }
  const node = {
    __el: el,
    tag: el.type,
    className: String(props.className ?? ''),
    attrs,
    children: [],
    get clientWidth() { return dom.rowWidth },
    get offsetWidth() { return childWidth(this.__el) },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null
    },
    getBoundingClientRect() {
      if (String(this.className).split(/\s+/).includes('dqp-dock')) {
        return { width: dom.rowRectWidth === null ? 0 : dom.rowRectWidth }
      }
      return { width: childWidth(this.__el) }
    },
  }
  node.children = flattenChildren(el.children ?? []).map((child) => makeDomNode(child))
  return node
}

/* One cell array per component name (render name), cursor reset per render. */
const stores = new Map()
const effectCellsByRender = new Map()
const refsByRender = new Map()
const domRefs = new Set()
const hookCounts = new Map()
let cells = []
let cursor = 0
let pendingEffects = []
let newRefs = []
let currentRenderName = null

function beginRender(name) {
  currentRenderName = name
  cells = stores.get(name) ?? []
  stores.set(name, cells)
  cursor = 0
  pendingEffects = []
  newRefs = []
  // A DOM ref is nulled when its element disappears from the tree (e.g. the
  // row becomes a folded pill with no measured node); it is re-attached below
  // when createElement sees the ref again. Plain value refs are left alone.
  for (const ref of refsByRender.get(name) ?? []) {
    if (domRefs.has(ref)) ref.current = null
  }
}

/* The measurement cache lives in a useRef whose .current holds `phrases`;
   exposing the harness's own ref cell lets the tests assert the cache directly. */
function metricsRefOf(name) {
  return (refsByRender.get(name) ?? []).find(
    (ref) => ref.current && typeof ref.current === 'object' && 'phrases' in ref.current,
  )
}

function render(name, component, props) {
  beginRender(name)
  const tree = component(props)
  hookCounts.set(name, cursor)
  const jobs = pendingEffects
  pendingEffects = []
  const due = jobs.filter((job) => effectDepsChanged(job.cell, job.deps))
  for (const job of due) {
    if (typeof job.cell.cleanup === 'function') job.cell.cleanup()
    job.cell.cleanup = null
  }
  for (const job of due) {
    const cleanup = job.fn()
    job.cell.cleanup = typeof cleanup === 'function' ? cleanup : null
    job.cell.initialized = true
    job.cell.deps = Array.isArray(job.deps) ? job.deps.slice() : undefined
  }
  refsByRender.set(name, newRefs)
  return tree
}

function effectDepsChanged(cell, next) {
  if (next === undefined) return true
  if (!cell.initialized) return true
  if (!Array.isArray(next) || !Array.isArray(cell.deps) || cell.deps.length !== next.length) return true
  for (let i = 0; i < next.length; i += 1) {
    if (!Object.is(cell.deps[i], next[i])) return true
  }
  return false
}

function unmount(name) {
  const effectCells = effectCellsByRender.get(name)
  if (effectCells) {
    for (const cell of effectCells) {
      if (typeof cell.cleanup === 'function') {
        try {
          cell.cleanup()
        } catch (error) {
          console.warn('[smoke] cleanup failed', error)
        }
      }
      cell.cleanup = null
      cell.initialized = false
      cell.deps = null
    }
    effectCellsByRender.delete(name)
  }
  for (const ref of refsByRender.get(name) ?? []) {
    if (domRefs.has(ref)) ref.current = null
  }
  stores.delete(name)
  refsByRender.delete(name)
  hookCounts.delete(name)
}

function unmountAll() {
  for (const name of [...stores.keys()]) unmount(name)
}

function dispatchFocus() {
  for (const fn of [...focusListeners]) fn({ type: 'focus' })
}

const React = {
  createElement(type, props, ...children) {
    const el = { type, props: props ?? {}, children }
    const ref = el.props.ref
    if (ref && typeof ref === 'object' && 'current' in ref) {
      domRefs.add(ref)
      ref.current = makeDomNode(el)
    }
    return el
  },
  // The production rows use React.memo; identity keeps the sandbox honest
  // about rendering the component while skipping the memo bookkeeping.
  memo: (component) => component,
  useState(init) {
    const store = cells
    const index = cursor++
    if (!(index in store)) store[index] = typeof init === 'function' ? init() : init
    const set = (next) => {
      store[index] = typeof next === 'function' ? next(store[index]) : next
    }
    return [store[index], set]
  },
  useEffect(fn, deps) {
    const index = cursor++
    let cell = cells[index]
    if (!cell || cell.__effect !== true) {
      cell = { __effect: true, initialized: false, deps: null, cleanup: null }
      cells[index] = cell
      let list = effectCellsByRender.get(currentRenderName)
      if (!list) {
        list = []
        effectCellsByRender.set(currentRenderName, list)
      }
      list.push(cell)
    }
    pendingEffects.push({ cell, fn, deps })
  },
  useRef(value) {
    const index = cursor++
    const store = cells
    if (!(index in store)) store[index] = { current: value ?? null }
    if (!newRefs.includes(store[index])) newRefs.push(store[index])
    return store[index]
  },
}

const loaded = []
const sandbox = {
  console,
  window: {
    localStorage,
    setTimeout: (cb) => scheduleFrame(cb, 'timeout'),
    clearTimeout: (id) => cancelFrame(id),
    addEventListener: (name, fn) => {
      if (name === 'storage') storageListeners.add(fn)
      else if (name === 'focus') focusListeners.add(fn)
    },
    removeEventListener: (name, fn) => {
      if (name === 'storage') storageListeners.delete(fn)
      else if (name === 'focus') focusListeners.delete(fn)
    },
    get requestAnimationFrame() { return useRaf ? (cb) => scheduleFrame(cb, 'raf') : undefined },
    cancelAnimationFrame: (id) => cancelFrame(id),
    get ResizeObserver() { return ResizeObserverCtor },
    get getComputedStyle() {
      if (!useComputedStyle) return undefined
      return () => ({
        paddingLeft: dom.rowPaddingLeft,
        paddingRight: dom.rowPaddingRight,
      })
    },
  },
  require: (name) => {
    if (name === 'react') return React
    throw new Error('unexpected require: ' + name)
  },
}
sandbox.window.__ModuleLoader__ = { load: (spec) => loaded.push(spec) }
vm.createContext(sandbox)
vm.runInContext(SOURCE, sandbox, { filename: 'client.js' })

assert.equal(loaded.length, 1, 'exactly one module factory is registered')
const spec = loaded[0]
assert.equal(spec.id, 'dsh-quick-phrases', 'factory id equals the package name')

const plugin = spec.factory(sandbox.require)
assert.deepEqual([...plugin.inject], ['slots', 'locale'], 'plugin injects slots + locale')

/* ---------------- apply(): registration surface ---------------- */

const registrations = []
const injectedKeys = []
const dictsSeen = []
const t = (key) => {
  const dict = dictsSeen[0]?.zh ?? {}
  return dict[key] ?? key
}

function makeCtx(entriesFn) {
  return {
    effect(fn) {
      const cleanup = fn()
      assert.equal(typeof cleanup, 'function', 'locale registration returns a disposer')
    },
    locale: {
      register(ns, dicts) {
        dictsSeen.push({ ns, ...dicts })
        return () => {}
      },
      bind() {
        return t
      },
    },
    slots: {
      entries: entriesFn ?? (() => []),
      inject(key, install) {
        injectedKeys.push(key)
        return install()
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
}

plugin.apply(makeCtx())

assert.equal(dictsSeen[0].ns, 'dsh-quick-phrases')
assert.equal(dictsSeen[0].zh['section.title'], '快捷短语', 'zh dictionary registered')
assert.equal(typeof dictsSeen[0].en['section.title'], 'string', 'en dictionary registered')
const LANGUAGES = ['zh', 'en', 'es', 'fr', 'de', 'ru', 'pt']
const BASE_KEYS = Object.keys(dictsSeen[0].zh).sort()
for (const lang of LANGUAGES) {
  assert.deepEqual(
    Object.keys(dictsSeen[0][lang]).sort(),
    BASE_KEYS,
    `${lang} dictionary carries exactly the same keys as zh`,
  )
}
// 图标名称是硬性契约：键集合对称还不够，七语都必须真的提供这 36 个 key。
const ICON_LABEL_KEYS = [
  'manager.iconGroupFlow', 'manager.iconGroupShip', 'manager.iconGroupVersion',
  'manager.iconGroupDevelop', 'manager.iconGroupCollaborate', 'manager.iconGroupOperate',
  'manager.iconPlay', 'manager.iconStop', 'manager.iconCheck', 'manager.iconHandoff', 'manager.iconRollback',
  'manager.iconTag', 'manager.iconDeploy', 'manager.iconSend', 'manager.iconFlame',
  'manager.iconBranch', 'manager.iconCommit', 'manager.iconPush', 'manager.iconPull', 'manager.iconMerge',
  'manager.iconBug', 'manager.iconFlask', 'manager.iconWrench', 'manager.iconPackage', 'manager.iconBook',
  'manager.iconTerminal', 'manager.iconCode', 'manager.iconConfig', 'manager.iconSearch',
  'manager.iconTodo', 'manager.iconEye', 'manager.iconDiscuss',
  'manager.iconServer', 'manager.iconDatabase', 'manager.iconShield', 'manager.iconAlert',
]
assert.equal(ICON_LABEL_KEYS.length, 36, 'the icon label contract covers 30 glyphs + 6 groups')
for (const lang of LANGUAGES) {
  for (const key of ICON_LABEL_KEYS) {
    const value = dictsSeen[0][lang][key]
    assert.equal(typeof value, 'string', `${lang} dictionary defines ${key}`)
    assert.ok(value.trim().length > 0, `${lang} ${key} is non-empty`)
  }
}
for (const [key, expected] of Object.entries({
  'manager.iconGroupFlow': '流程',
  'manager.iconGroupShip': '交付',
  'manager.iconPlay': '继续',
  'manager.iconStop': '结束',
  'manager.iconHandoff': '交接',
  'manager.iconTag': '发版',
  'manager.iconDeploy': '部署',
  'manager.iconSend': '发布',
  'manager.iconBranch': '分支',
  'manager.iconMerge': '合并',
})) {
  assert.equal(dictsSeen[0].zh[key], expected, `zh ${key} keeps its concrete label`)
}
assert.equal(dictsSeen[0].zh['default.release.label'], '发版', 'release label stays localized')
assert.equal(
  dictsSeen[0].zh['default.release.text'],
  '提交，推送，发布新版本，更新到本地',
  'zh release text is the four-step workflow',
)
assert.equal(
  dictsSeen[0].en['default.release.text'],
  'Commit, push, publish the new version, then update locally',
  'en release text is the four-step workflow',
)
assert.deepEqual(injectedKeys, [
  'conversation.composer.dock',
  'conversation.input.dock',
  'conversation.input.right',
  'settings.section',
  'settings.section.icon',
])

const dockReg = registrations.find((r) => r.options.name === 'conversation.composer.dock')
const topReg = registrations.find((r) => r.options.name === 'conversation.input.dock')
const toolReg = registrations.find((r) => r.options.name === 'conversation.input.right')
const sectionReg = registrations.find((r) => r.options.name === 'settings.section')
const iconReg = registrations.find((r) => r.options.name === 'settings.section.icon')
assert.ok(dockReg && topReg && toolReg && sectionReg && iconReg, 'all five slots registered')
assert.equal(dockReg.options.id, 'quick-phrases-dock')
assert.equal(dockReg.options.order, 5)
assert.equal(dockReg.options.locale, 'dsh-quick-phrases')
assert.equal(toolReg.options.order, -5, 'the tool-row row sits before the submit action')
assert.equal(sectionReg.options.order, 26)
assert.equal(sectionReg.options.label(), '快捷短语')

/* ---------------- helpers ---------------- */

function walk(node, out = []) {
  if (node === null || node === undefined || node === false) return out
  if (Array.isArray(node)) {
    node.forEach((child) => walk(child, out))
    return out
  }
  if (typeof node !== 'object') {
    out.push(node)
    return out
  }
  // Hook-free function components (the memoized phrase row) are expanded
  // inline so assertions keep seeing the real elements they render.
  if (typeof node.type === 'function') {
    return walk(node.type({ ...node.props, children: node.children }), out)
  }
  out.push(node)
  ;(node.children || []).forEach((child) => walk(child, out))
  return out
}

const textOf = (node) =>
  walk(node).filter((n) => typeof n === 'string' || typeof n === 'number').join('')

function byClass(tree, className) {
  return walk(tree).filter(
    (n) => n.type === 'button' && String(n?.props?.className ?? '').includes(className),
  )
}

// Settings render as segmented buttons, not native <select> elements. Keep a
// tiny select-shaped adapter so the existing state assertions can read the
// pressed value / disabled state and click an option by value; option nodes
// expose each choice's data-value and label for option-order assertions.
const selectById = (tree, id) => {
  const group = walk(tree).find(
    (n) =>
      n.props?.id === id &&
      String(n?.props?.className ?? '').split(/\s+/).includes('dqp-choices'),
  )
  if (!group) return undefined
  const choices = walk(group).filter(
    (n) =>
      n.type === 'button' &&
      String(n?.props?.className ?? '').split(/\s+/).includes('dqp-choice'),
  )
  return {
    type: 'select',
    props: {
      id,
      get value() {
        const on = choices.find((n) => n.props['aria-pressed'] === true)
        return on ? on.props['data-value'] : undefined
      },
      get disabled() {
        return choices.length > 0 && choices.every((n) => n.props.disabled === true)
      },
      onChange: (event) => {
        const target = choices.find((n) => n.props['data-value'] === event.target.value)
        assert.ok(target, `choice ${event.target.value} exists in #${id}`)
        assert.notEqual(target.props.disabled, true, `choice ${event.target.value} is enabled in #${id}`)
        if (target.props['aria-pressed'] !== true) target.props.onClick()
      },
    },
    children: choices.map((n) => ({
      type: 'option',
      props: { value: n.props['data-value'] },
      children: [textOf(n)],
    })),
  }
}

const buttonByText = (tree, text) => {
  const hit = walk(tree).find(
    (n) => n.type === 'button' && textOf(n).trim() === text,
  )
  assert.ok(hit, 'button labelled ' + text + ' exists')
  return hit
}

const rowsOf = (tree) =>
  walk(tree).filter(
    (n) => n.type === 'div' && String(n?.props?.className ?? '').split(' ').includes('dqp-row'),
  )

// Four settings (border, auto-hide, manage entry, collapse entry) are now
// role=switch toggles (.dqp-switch) instead of segmented controls. This
// adapter reads the rendered aria-checked state and clicks the real button;
// callers re-render before a second click because the handler closes over its
// render's checked value.
const switchById = (tree, id) => {
  const button = walk(tree).find(
    (n) =>
      n.type === 'button' &&
      n.props?.id === id &&
      String(n?.props?.className ?? '').split(/\s+/).includes('dqp-switch'),
  )
  if (!button) return undefined
  return {
    type: 'switch',
    props: {
      id,
      get checked() {
        return button.props['aria-checked'] === true
      },
      get value() {
        return button.props['aria-checked'] === true
      },
      get disabled() {
        return button.props.disabled === true
      },
      onClick: () => button.props.onClick(),
      click() {
        button.props.onClick()
      },
    },
    node: button,
  }
}

const tabButton = (tree, tab) =>
  walk(tree).find((n) => n.type === 'button' && n.props?.id === 'dqp-tab-' + tab)

const switchManagerTab = (tree, tab) => {
  const button = tabButton(tree, tab)
  assert.ok(button, 'the manager renders the ' + tab + ' tab button')
  if (button.props['aria-selected'] !== true) button.props.onClick()
}

// The default landing tab is phrases; settings assertions (and the live
// preview, which only mounts in the settings tab) explicitly open settings.
const renderManagerSettings = (name, extraProps = {}) => {
  const props = { t, ...extraProps }
  let tree = render(name, sectionReg.component, props)
  if (tabButton(tree, 'settings')?.props['aria-selected'] !== true) {
    switchManagerTab(tree, 'settings')
    tree = render(name, sectionReg.component, props)
  }
  return tree
}

/* ---------------- dock: chips write the draft ---------------- */

const written = []
const submitted = []
const inserted = []
let manageCalls = 0
const dockProps = {
  t,
  useInput: (sel) => sel({ draft: '', attachmentIds: [] }),
  inputActions: {
    setDraft: (text) => written.push(text),
    submit: () => submitted.push(true),
    captureInsertion: () => ({ draftRev: 0 }),
    insertText: (text) => {
      inserted.push(text)
      return true
    },
  },
  openManager: () => {
    manageCalls += 1
    return false
  },
}
const chips = byClass(render('dock', dockReg.component, dockProps), 'dqp-chip')
assert.equal(chips.length, 4, 'two phrase chips + hide + manage')
assert.deepEqual(
  chips.slice(0, 2).map((c) => textOf(c)),
  ['继续', '发版'],
)
assert.ok(chips[2].props.className.includes('dqp-chip-collapse'), 'the row ends with a hide chip')
assert.ok(chips[3].props.className.includes('dqp-chip-manage'), 'manage is the last chip')
// The trailing chips are icon-only pills: the visible label is an SVG glyph,
// the localised text lives only in title/aria-label for assistive tech.
for (const [chip, label] of [[chips[2], t('dock.collapseHint')], [chips[3], t('dock.manage')]]) {
  assert.equal(textOf(chip).trim(), '', 'the trailing chip has no visible text')
  assert.equal(chip.props.title, label, 'the chip title stays localised')
  assert.equal(chip.props['aria-label'], label, 'the chip keeps its accessible name')
  assert.ok(walk(chip).some((n) => n.type === 'svg'), 'the chip renders an inline icon')
  assert.ok(String(chip.props.className).includes('dqp-chip-icon'), 'the chip uses the icon-pill geometry')
}

chips[1].props.onClick()
assert.deepEqual(written, ['提交，推送，发布新版本，更新到本地'], 'release chip writes the four-step text, not its label')
assert.equal(submitted.length, 1, 'an empty composer sends the phrase instead of only writing it')
assert.deepEqual(inserted, [], 'the send path does not fall through to insertion')

chips[3].props.onClick()
assert.equal(manageCalls, 1, 'manage chip calls the settings opener')
const dockTree2 = render('dock', dockReg.component, dockProps)
assert.ok(
  walk(dockTree2).some((n) => String(n.props?.className ?? '').includes('dqp-hint')),
  'a failed settings jump shows the fallback hint',
)

/* ---------------- width fitting: shed collapse -> manage -> phrases from the end ---------------- */

const widthFit = sandbox.window.__DQP_WIDTH_FIT__
assert.equal(typeof widthFit.fit, 'function', 'the width fitter is exposed on the sandbox window')
assert.equal(typeof widthFit.setAvailableWidth, 'function', 'the available-width probe is exposed')
assert.equal(typeof widthFit.setChipWidths, 'function', 'the chip-width probe is exposed')
assert.equal(typeof widthFit.setTrailingWidths, 'function', 'the trailing-width probe is exposed')
assert.equal(typeof widthFit.reset, 'function', 'the width probe can be reset')
assert.equal(typeof widthFit.enable, 'function', 'the probe has an explicit enable switch')
assert.equal(typeof widthFit.disable, 'function', 'the probe has an explicit disable switch')
// fit() returns an object created inside the VM realm; spreading it into a
// host-realm object keeps assert.deepEqual's prototype check happy.
const fit = (available, options) => ({ ...widthFit.fit(available, options) })

// Four 40px phrases + 20px collapse + 20px manage + 5 gaps of 6px = 230px.
const fitBase = {
  phraseWidths: [40, 40, 40, 40],
  collapseWidth: 20,
  manageWidth: 20,
  manage: true,
  gap: 6,
}
assert.deepEqual(fit(230, fitBase), { phraseCount: 4, collapse: true, manage: true }, 'a wide row keeps every chip')
assert.deepEqual(fit(210, fitBase), { phraseCount: 4, collapse: false, manage: true }, 'the collapse chip is shed first')
assert.deepEqual(fit(190, fitBase), { phraseCount: 4, collapse: false, manage: false }, 'the manage chip is shed next')
assert.deepEqual(fit(150, fitBase), { phraseCount: 3, collapse: false, manage: false }, 'then phrases go from the end')
assert.deepEqual(fit(100, fitBase), { phraseCount: 2, collapse: false, manage: false }, 'phrase shedding continues one by one')
assert.deepEqual(fit(10, fitBase), { phraseCount: 1, collapse: false, manage: false }, 'an extremely narrow row keeps one phrase and nothing else')
// The hidden manage entry feeds `manage: false` in; that is already false in the
// plan before any width pressure, so shedding it must not be attributed to width.
assert.deepEqual(
  fit(300, { ...fitBase, manage: false }),
  { phraseCount: 4, collapse: true, manage: false },
  'manage:false stays false even at a wide width',
)
assert.deepEqual(
  fit(10, { ...fitBase, manage: false }),
  { phraseCount: 1, collapse: false, manage: false },
  'manage:false and a narrow width still keep the first phrase',
)
assert.deepEqual(
  fit(0, { ...fitBase, phraseWidths: [] }),
  { phraseCount: 0, collapse: true, manage: true },
  'with no phrase at all both trailing controls stay reachable',
)
assert.deepEqual(
  fit(120, {
    ...fitBase,
    phraseWidths: [40, 40],
    collapse: true,
    manage: true,
    gap: 6,
    joined: true,
  }),
  { phraseCount: 2, collapse: true, manage: true },
  'a joined row has no gap between phrases or trailing controls',
)
const joinedOverlapBase = {
  ...fitBase,
  phraseWidths: [40, 40],
  collapse: true,
  manage: true,
  gap: 6,
  joined: true,
}
assert.deepEqual(
  fit(119, joinedOverlapBase),
  { phraseCount: 2, collapse: true, manage: true },
  'joined overlap (1.5px across three boundaries) fits four segments in 119px',
)
assert.deepEqual(
  fit(118, joinedOverlapBase),
  { phraseCount: 2, collapse: false, manage: true },
  'below the overlapped width (with subpixel slack) the collapse chip is shed',
)

// Drive the real Chips render through the probe. Two 60px phrases + 20px
// collapse + 20px manage + 3 gaps of 6px = 178px.
widthFit.setChipWidths([60, 60])
widthFit.setTrailingWidths(20, 20)
const chipKinds = (tree) =>
  byClass(tree, 'dqp-chip').map((chip) => {
    const cn = String(chip.props.className ?? '')
    if (cn.includes('dqp-chip-collapse')) return 'collapse'
    if (cn.includes('dqp-chip-manage')) return 'manage'
    return textOf(chip).trim()
  })
const widthTiers = [
  { name: 'wf-wide', px: 178, expect: ['继续', '发版', 'collapse', 'manage'] },
  { name: 'wf-mid', px: 175, expect: ['继续', '发版', 'manage'] },
  { name: 'wf-no-manage', px: 150, expect: ['继续', '发版'] },
  { name: 'wf-narrow', px: 100, expect: ['继续'] },
  { name: 'wf-extreme', px: 20, expect: ['继续'] },
]
for (const tier of widthTiers) {
  widthFit.setAvailableWidth(tier.px)
  assert.deepEqual(chipKinds(render(tier.name, dockReg.component, dockProps)), tier.expect, tier.name + ' renders the fitted chip order')
}
widthFit.reset()
assert.deepEqual(
  chipKinds(render('wf-reset', dockReg.component, dockProps)),
  ['继续', '发版', 'collapse', 'manage'],
  'reset restores real DOM measurement and renders the full row without a DOM',
)

/* ---------------- probe gating: production must not read a stale probe ---------------- */
// Real bug: a width probe left enabled by one render must never narrow a later
// production render. reset() disables AND clears pins; each setter opts in.
widthFit.setAvailableWidth(20)
widthFit.setChipWidths([40, 40])
widthFit.setTrailingWidths(20, 20)
assert.deepEqual(
  chipKinds(render('probe-on', dockReg.component, dockProps)),
  ['继续'],
  'setters enable the probe without a separate enable() call',
)
widthFit.disable()
assert.deepEqual(
  chipKinds(render('probe-disabled', dockReg.component, dockProps)),
  ['继续', '发版', 'collapse', 'manage'],
  'disable() restores real DOM measurement while pins remain stored',
)
widthFit.enable()
assert.deepEqual(
  chipKinds(render('probe-re-enabled', dockReg.component, dockProps)),
  ['继续'],
  'enable() re-reads the pinned widths',
)
widthFit.reset()
assert.deepEqual(
  chipKinds(render('probe-reset', dockReg.component, dockProps)),
  ['继续', '发版', 'collapse', 'manage'],
  'reset() disables the probe and clears every pin',
)
// A stale probe must not change a fresh DOM measured render either.
widthFit.setAvailableWidth(178)
widthFit.setChipWidths([60, 60])
widthFit.setTrailingWidths(20, 20)
dom.rowWidth = 1000
dom.childWidths = { continue: 40, release: 40, collapse: 20, manage: 20 }
resetFrames()
const gateTree = render('probe-gate-dom', dockReg.component, dockProps)
assert.deepEqual(chipKinds(gateTree), ['继续', '发版', 'collapse', 'manage'], 'the probe wins while enabled')
widthFit.reset()
assert.deepEqual(
  chipKinds(render('probe-gate-production', dockReg.component, dockProps)),
  ['继续', '发版', 'collapse', 'manage'],
  'production render ignores the probe once reset',
)

/* ---------------- real measurement timing: zero-width first paint + bounded fallback ---------------- */
// The first paint reports clientWidth === 0 (layout not settled). The component
// keeps the complete row, then re-measures on rAF (or setTimeout) without ever
// looping forever. Simulate the callbacks through the harness's frame queue.
const measureName = 'measure-zero'
dom.rowWidth = 0
dom.childWidths = {}
resetFrames()
const rafBefore = rafScheduled
const firstTree = render(measureName, dockReg.component, dockProps)
assert.deepEqual(
  chipKinds(firstTree), ['继续', '发版', 'collapse', 'manage'],
  'a zero-width first paint keeps the full row instead of dropping every chip',
)
assert.ok(rafScheduled > rafBefore, 'a rAF re-measure is scheduled when clientWidth is 0')
// The fake DOM still reports 0: the fallback chain must stop after 3 deferred
// measures and never schedule an unbounded number of frames.
const framesBefore = flushFrames()
assert.equal(framesBefore, 3, 'exactly three deferred re-measures run, then the bounded chain stops')
assert.equal(rafScheduled - rafBefore, 3, 'the bound holds for the rAF path')
assert.equal(frames.length, 0, 'no pending frames remain after the bounded chain')
assert.equal(timeoutScheduled, 0, 'rAF is preferred when available')
assert.deepEqual(
  chipKinds(render(measureName, dockReg.component, dockProps)),
  ['继续', '发版', 'collapse', 'manage'],
  'the full row survives even after deferred measures at width 0',
)
// Now simulate layout settling between the zero-width paint and the deferred
// callback: the stale full row descends to the measured width on the fallback.
dom.rowWidth = 0
dom.childWidths = { continue: 60, release: 60, collapse: 20, manage: 20 }
resetFrames()
const settleTree = render('measure-settle', dockReg.component, dockProps)
assert.deepEqual(
  chipKinds(settleTree), ['继续', '发版', 'collapse', 'manage'],
  'the zero-width paint starts from the full row',
)
// 60 + 60 + 20 + 20 + 3 gaps of 6px = 178px; 160px sheds collapse but keeps manage.
dom.rowWidth = 160
flushFrames()
assert.deepEqual(
  chipKinds(render('measure-settle', dockReg.component, dockProps)),
  ['继续', '发版', 'manage'],
  'deferred re-measure picks up a settled width and sheds the collapse chip',
)
assert.equal(metricsRefOf('measure-settle').current.phrases.continue, 60, 'measured phrase width is cached by id')
assert.equal(metricsRefOf('measure-settle').current.phrases.release, 60, 'second measured phrase width is cached')
assert.equal(metricsRefOf('measure-settle').current.collapseWidth, 20, 'measured collapse width is cached')
assert.equal(metricsRefOf('measure-settle').current.manageWidth, 20, 'measured manage width is cached')
// setTimeout fallback when rAF is missing (older WebView / reduced motion).
useRaf = false
dom.rowWidth = 0
dom.childWidths = {}
resetFrames()
const rafNoRaf = rafScheduled
render('measure-no-raf', dockReg.component, dockProps)
assert.equal(timeoutScheduled, 1, 'the setTimeout(0) fallback is used when rAF is missing')
const timeoutRuns = flushFrames()
assert.equal(timeoutRuns, 3, 'the setTimeout fallback is bounded at three too')
assert.equal(timeoutScheduled, 3, 'the three fallback callbacks all came from setTimeout')
assert.equal(rafScheduled, rafNoRaf, 'no rAF is scheduled in the fallback path')
useRaf = true

/* ---------------- ResizeObserver missing: the row still re-measures at least twice ---------------- */
ResizeObserverCtor = undefined
dom.rowWidth = 0
dom.childWidths = {}
resetFrames()
const observersBefore = observers.length
render('measure-no-ro', dockReg.component, dockProps)
assert.equal(observers.length, observersBefore, 'no ResizeObserver is constructed when the API is missing')
const roRuns = flushFrames()
assert.ok(roRuns >= 2, 'at least two fallback measurements run without a ResizeObserver')
dom.rowWidth = 260
dom.childWidths = { continue: 50, release: 50, collapse: 24, manage: 24 }
flushFrames() // the last queued callback now sees a settled width
assert.deepEqual(
  chipKinds(render('measure-no-ro-after', dockReg.component, dockProps)),
  ['继续', '发版', 'collapse', 'manage'],
  'without a ResizeObserver the deferred pass still adopts the settled width',
)
// With a ResizeObserver present, observing + a manual fire must also re-measure.
ResizeObserverCtor = FakeResizeObserver
observers.length = 0
dom.rowWidth = 100
dom.childWidths = { continue: 40, release: 40, collapse: 20, manage: 20 }
resetFrames()
render('measure-ro', dockReg.component, dockProps)
const ro = observers[observers.length - 1]
assert.ok(ro && ro.targets.length === 1, 'the row is observed by a ResizeObserver when available')
flushFrames()
ro.fire()
const roChips = chipKinds(render('measure-ro', dockReg.component, dockProps))
assert.ok(roChips.length < 4, 'a ResizeObserver callback re-measures and sheds chips at the observed width')
assert.equal(roChips[0], '继续', 'the first phrase survives a ResizeObserver re-measure')

/* ---------------- measurement uses the content box (clientWidth minus padding) ---------------- */
widthFit.reset()
dom.rowPaddingLeft = '0px'
dom.rowPaddingRight = '0px'
dom.rowWidth = 166
// 50 + 50 + 20 + 20 + 3 gaps of 6px = 158px: fits at 166px, not at 150px content.
dom.childWidths = { continue: 50, release: 50, collapse: 20, manage: 20 }
resetFrames()
render('measure-padding-none', dockReg.component, dockProps)
assert.equal(
  metricsRefOf('measure-padding-none').current.available,
  166,
  'without padding the measured width stays clientWidth',
)
assert.equal(
  metricsRefOf('measure-padding-none').current.phrases.continue,
  50,
  'measured phrase width is written to the DOM cache',
)
assert.deepEqual(
  chipKinds(render('measure-padding-none', dockReg.component, dockProps)),
  ['继续', '发版', 'collapse', 'manage'],
  'a 166px padding box with no padding keeps the full row',
)
dom.rowPaddingLeft = '8px'
dom.rowPaddingRight = '8px'
resetFrames()
render('measure-padding', dockReg.component, dockProps)
assert.equal(
  metricsRefOf('measure-padding').current.available,
  150,
  'horizontal padding is subtracted from clientWidth',
)
assert.deepEqual(
  chipKinds(render('measure-padding', dockReg.component, dockProps)),
  ['继续', '发版', 'manage'],
  'a 166px padding box with 8px side padding fits to 150px and sheds the collapse chip',
)
useComputedStyle = false
resetFrames()
render('measure-padding-no-style', dockReg.component, dockProps)
assert.equal(
  metricsRefOf('measure-padding-no-style').current.available,
  166,
  'without getComputedStyle the padding box is the safe fallback',
)
useComputedStyle = true
dom.rowPaddingLeft = 'auto'
resetFrames()
render('measure-padding-invalid', dockReg.component, dockProps)
assert.equal(
  metricsRefOf('measure-padding-invalid').current.available,
  166,
  'unparseable padding falls back to clientWidth',
)
dom.rowPaddingLeft = '8px'
dom.rowPaddingRight = '8px'
dom.rowRectWidth = 166.5
resetFrames()
render('measure-rect-decimal', dockReg.component, dockProps)
assert.equal(
  metricsRefOf('measure-rect-decimal').current.available,
  150.5,
  'fractional getBoundingClientRect width is used and padding is subtracted',
)
dom.rowPaddingLeft = '0px'
dom.rowPaddingRight = '0px'
dom.rowRectWidth = null
dom.rowWidth = 1000
dom.childWidths = {}
resetFrames()

/* ---------------- folded pill must not pollute the per-id cache ---------------- */
const cacheFoldName = 'cache-fold'
dom.rowWidth = 300
dom.childWidths = { continue: 60, release: 60, collapse: 20, manage: 20, pill: 9999 }
resetFrames()
render(cacheFoldName, dockReg.component, dockProps)
flushFrames()
widthFit.reset()
const preFoldMetrics = metricsRefOf(cacheFoldName)
assert.equal(preFoldMetrics.current.phrases.continue, 60, 'DOM cache stores the first measured phrase width')
assert.equal(preFoldMetrics.current.phrases.release, 60, 'DOM cache stores the second measured phrase width')
assert.equal(preFoldMetrics.current.collapseWidth, 20, 'DOM cache stores the measured collapse width')
assert.equal(preFoldMetrics.current.manageWidth, 20, 'DOM cache stores the measured manage width')
// Fold the row through the real collapse chip, using the SAME render name so
// the hook cells / refs persist across the interaction.
byClass(render(cacheFoldName, dockReg.component, dockProps), 'dqp-chip-collapse')[0].props.onClick()
const foldedCacheTree = render(cacheFoldName, dockReg.component, dockProps)
const foldedCacheChips = byClass(foldedCacheTree, 'dqp-chip')
assert.equal(foldedCacheChips.length, 1, 'folded row renders one pill')
assert.ok(foldedCacheChips[0].props.className.includes('dqp-pill'), 'the single chip is the pill')
assert.equal(foldedCacheChips[0].props['data-dqp-phrase-id'], undefined, 'the pill carries no phrase id')
const foldMetrics = metricsRefOf(cacheFoldName)
assert.ok(foldMetrics, 'the measurement cache is a persistent useRef cell')
assert.ok(
  !Object.prototype.hasOwnProperty.call(foldMetrics.current.phrases, 'pill'),
  'the folded pill width is not cached under a phrase id',
)
assert.ok(
  !Object.values(foldMetrics.current.phrases).includes(9999),
  'no phrase is poisoned by the pill width',
)
// Re-expand via the pill's own handler; the persistent cache is exercised end-to-end.
foldedCacheChips[0].props.onClick()
dom.childWidths.continue = 60
dom.childWidths.release = 60
resetFrames()
const expandedTree = render(cacheFoldName, dockReg.component, dockProps)
flushFrames()
const expandedChips = byClass(expandedTree, 'dqp-chip')
assert.equal(expandedChips[0].props['data-dqp-phrase-id'], 'continue', 'the first chip is tagged with its phrase id')
assert.notEqual(expandedChips[0].props['data-dqp-phrase-id'], 'pill', 'the first chip is not tagged as the pill')
const expandedMetrics = metricsRefOf(cacheFoldName)
assert.ok(expandedMetrics, 'the measurement cache persists across folding / expanding')
assert.ok(
  !Object.values(expandedMetrics.current.phrases).includes(9999),
  'no phrase inherits the folded pill width after expanding',
)
// Behavioral check: at 130px the first phrase (60px) still fits while the
// trailing controls are shed. If the pill's 9999px had been cached under a
// phrase id, even the first chip would disappear.
dom.rowWidth = 130
resetFrames()
const narrowExpanded = render(cacheFoldName, dockReg.component, dockProps)
assert.equal(
  byClass(narrowExpanded, 'dqp-chip')[0]?.props['data-dqp-phrase-id'],
  'continue',
  'the first phrase still fits on its own width after expanding',
)

/* ---------------- cache is keyed by phrase.id across label/order/CRUD edits ---------------- */
const storageKey = 'dsh.quick-phrases.v1'
const originalList = JSON.parse(localStorage.getItem(storageKey))
const cacheName = 'cache-by-id'
dom.rowWidth = 400
dom.childWidths = { a: 30, b: 70, collapse: 20, manage: 20 }
resetFrames()
render(cacheName, dockReg.component, dockProps)
flushFrames()
widthFit.reset()
// The DOM tags every phrase chip with its stable id, so even after a label
// change / reorder / CRUD the chip must map to the correct id. The width
// probe is reset, so the rendered chip ids reflect the DOM-cache alignment.
let cacheChips = byClass(render(cacheName, dockReg.component, dockProps), 'dqp-chip')
assert.deepEqual(cacheChips.slice(0, 2).map((c) => c.props['data-dqp-phrase-id']), ['continue', 'release'], 'initial chips carry the seeded ids')

function setPhrases(list) {
  localStorage.setItem(storageKey, JSON.stringify(list))
  // The module caches the list; a storage event is the real-browser signal
  // that tells mounted rows to reload it (see usePhrases in client.js).
  for (const fn of storageListeners) fn({ key: storageKey })
}
// Change only a label: id stays, so the chip keeps the same id.
setPhrases([
  { id: 'continue', label: 'A', text: 'text-a', hidden: false },
  { id: 'release', label: 'B-NEW-LABEL', text: 'text-b', hidden: false },
])
resetFrames()
cacheChips = byClass(render(cacheName, dockReg.component, dockProps), 'dqp-chip')
assert.equal(cacheChips[1].props['data-dqp-phrase-id'], 'release', 'the chip follows the unchanged id after a label edit')
assert.equal(textOf(cacheChips[1]), 'B-NEW-LABEL', 'the new label shows on the same id')
// Swap order: chip ids must follow the reordered list, not DOM positions.
setPhrases([
  { id: 'release', label: 'B-NEW-LABEL', text: 'text-b', hidden: false },
  { id: 'continue', label: 'A', text: 'text-a', hidden: false },
])
resetFrames()
cacheChips = byClass(render(cacheName, dockReg.component, dockProps), 'dqp-chip')
assert.deepEqual(cacheChips.slice(0, 2).map((c) => c.props['data-dqp-phrase-id']), ['release', 'continue'], 'chip order follows the reordered list')
// Remove one and add a fresh id: no id reuse, no leaked width.
setPhrases([
  { id: 'release', label: 'B-NEW-LABEL', text: 'text-b', hidden: false },
  { id: 'new-id', label: 'C', text: 'text-c', hidden: false },
])
dom.childWidths['new-id'] = 45
resetFrames()
cacheChips = byClass(render(cacheName, dockReg.component, dockProps), 'dqp-chip')
assert.deepEqual(cacheChips.slice(0, 2).map((c) => c.props['data-dqp-phrase-id']), ['release', 'new-id'], 'chips follow the edited list with fresh ids')
// Restore the phrase list the original assertions expect.
localStorage.setItem(storageKey, JSON.stringify(originalList))
for (const fn of storageListeners) fn({ key: storageKey })
dom.rowWidth = 1000
dom.childWidths = {}
resetFrames()

/* ---------------- hiding: the whole row folds into one pill ---------------- */

// The measurement/fidelity sections above folded and expanded the shared row.
// Reset the serialized UI toggles so the original hiding assertions start clean.
localStorage.removeItem('dsh.quick-phrases.collapsed.v1')
widthFit.reset()

const collapseStored = () => localStorage.getItem('dsh.quick-phrases.collapsed.v1')
assert.equal(collapseStored(), null, 'nothing stored before the first hide')

byClass(render('dock', dockReg.component, dockProps), 'dqp-chip-collapse')[0].props.onClick()
assert.equal(collapseStored(), '1', 'hiding the row persists the folded state')
const foldedTree = render('dock', dockReg.component, dockProps)
const foldedChips = byClass(foldedTree, 'dqp-chip')
assert.equal(foldedChips.length, 1, 'a folded row renders a single pill')
assert.ok(foldedChips[0].props.className.includes('dqp-pill'), 'the pill is its own chip')
assert.ok(foldedChips[0].props.className.includes('dqp-chip-icon'), 'the pill is an icon pill')
assert.equal(textOf(foldedChips[0]).trim(), '', 'the expand pill shows no visible text')
assert.equal(foldedChips[0].props.title, t('dock.expandHint'), 'the pill title stays localised')
assert.equal(foldedChips[0].props['aria-label'], t('dock.expandHint'), 'the pill keeps its accessible name')
assert.ok(walk(foldedChips[0]).some((n) => n.type === 'svg'), 'the pill renders a chevron icon')
assert.equal(foldedChips[0].props['aria-expanded'], false)

foldedChips[0].props.onClick()
assert.equal(collapseStored(), '0', 'opening the pill clears the folded state')
assert.equal(byClass(render('dock', dockReg.component, dockProps), 'dqp-chip').length, 4, 'the row comes back')

/* ---------------- click behaviour: send right away vs fill only ---------------- */

const clickStored = () => localStorage.getItem('dsh.quick-phrases.click.v1')
assert.equal(clickStored(), null, 'no click mode stored before the first switch')

let clickTree = renderManagerSettings('manager')
let clickPicker = selectById(clickTree, 'dqp-click')
assert.ok(clickPicker, 'the click behaviour is a segmented control')
assert.equal(clickPicker.props.value, 'send', 'sending right away is the default')
assert.deepEqual(
  walk(clickPicker).filter((n) => n.type === 'option').map((n) => textOf(n)),
  [t('manager.clickSend'), t('manager.clickInsert')],
  'two click behaviours are offered',
)

// A non-empty draft must never be thrown away: the phrase goes to the caret.
const draftProps = {
  ...dockProps,
  useInput: (sel) => sel({ draft: '已经写了一半', attachmentIds: [] }),
}
submitted.length = 0
inserted.length = 0
written.length = 0
const autoHideStored = () => localStorage.getItem('dsh.quick-phrases.autohide.v1')
assert.equal(autoHideStored(), null, 'nothing stored before the first policy switch')
const draftFolded = byClass(render('draft', dockReg.component, draftProps), 'dqp-chip')
assert.equal(draftFolded.length, 1, 'a draft folds the row by default')
assert.equal(textOf(draftFolded[0]).trim(), '', 'the folded row keeps an icon-only expand pill')
assert.equal(draftFolded[0].props['aria-label'], t('dock.expandHint'), 'the expand pill keeps its accessible name')
assert.ok(walk(draftFolded[0]).some((n) => n.type === 'svg'), 'the folded row renders an expand svg')

// Opening the pill is a peek: the row comes back for this draft, the setting stays.
draftFolded[0].props.onClick()
assert.equal(collapseStored(), '0', 'peeking does not persist a collapsed row')
assert.equal(autoHideStored(), null, 'peeking does not change the auto-hide policy')
const draftChips = byClass(render('draft', dockReg.component, draftProps), 'dqp-chip')
assert.equal(draftChips.length, 4, 'the peeked row shows every chip again')
draftChips[1].props.onClick()
assert.equal(submitted.length, 0, 'a non-empty draft is not sent over')
assert.deepEqual(inserted, ['提交，推送，发布新版本，更新到本地'], 'the release phrase is inserted at the caret')
assert.deepEqual(written, [], 'the typed draft is not replaced')

// Keeping the row visible is the opt-out for anyone who wants it always there.
let policySwitch = switchById(renderManagerSettings('manager'), 'dqp-autohide')
assert.ok(policySwitch, 'the auto-hide policy is a switch')
assert.equal(policySwitch.props.checked, true, 'folding is the default policy')
policySwitch.props.onClick()
assert.equal(autoHideStored(), 'keep', 'choosing keep persists it')
assert.equal(
  byClass(render('draft-keep', dockReg.component, draftProps), 'dqp-chip').length,
  4,
  'keeping the row visible leaves it open while a draft exists',
)
policySwitch = switchById(renderManagerSettings('manager'), 'dqp-autohide')
assert.equal(policySwitch.props.checked, false, 'the switch reflects keep')
policySwitch.props.onClick()
assert.equal(autoHideStored(), 'fold', 'the policy can be switched back')

// Attachments count as content too.
const attachProps = {
  ...dockProps,
  useInput: (sel) => sel({ draft: '', attachmentIds: ['a1'] }),
}
assert.equal(byClass(render('attach', dockReg.component, attachProps), 'dqp-chip').length, 1, 'an attached file folds the row too')

// Fill-only mode: still no submit even with an empty composer.
clickPicker.props.onChange({ target: { value: 'fill' } })
assert.equal(clickStored(), 'fill', 'choosing fill-only persists it')
submitted.length = 0
inserted.length = 0
written.length = 0
const fillChips = byClass(render('fill', dockReg.component, dockProps), 'dqp-chip')
fillChips[0].props.onClick()
assert.equal(submitted.length, 0, 'fill-only never submits')
assert.deepEqual(inserted, [t('default.continue.text')], 'fill-only inserts the sent text')

// Back to the default for the sections below.
clickPicker = selectById(renderManagerSettings('manager'), 'dqp-click')
clickPicker.props.onChange({ target: { value: 'send' } })
assert.equal(clickStored(), 'send', 'the click behaviour can be switched back')

/* ---------------- placement: one row, moved between composer slots ---------------- */

const placementStored = () => localStorage.getItem('dsh.quick-phrases.placement.v1')

assert.equal(placementStored(), null, 'nothing stored before the first switch')
assert.ok(byClass(render('dock', dockReg.component, dockProps), 'dqp-chip').length === 4, 'default position is under the composer')
const defaultDockTree = render('dock-default', dockReg.component, dockProps)
const defaultDockRow = walk(defaultDockTree).find(
  (n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-dock'),
)
assert.ok(defaultDockRow, 'the default row renders inside the composer dock')
const defaultDockClasses = String(defaultDockRow.props?.className ?? '').split(/\s+/)
assert.ok(
  !defaultDockClasses.includes('dqp-dock-fill'),
  'the below-composer row keeps width:auto with no fill override',
)
assert.ok(
  !defaultDockClasses.includes('dqp-dock-inset'),
  'the below-composer row no longer uses the inset geometry',
)
const dockStyleNode = walk(defaultDockTree).find((n) => n.type === 'style')
assert.ok(dockStyleNode, 'the dock row embeds its stylesheet')
const dockCssText = String(dockStyleNode.children.join(''))
assert.ok(!dockCssText.includes('.dqp-dock-fill{'), 'the dock stylesheet no longer defines a fill width override')
const insetStart = dockCssText.indexOf('.dqp-dock-inset{')
assert.ok(insetStart >= 0, 'the dock stylesheet still defines .dqp-dock-inset for above-composer rows')
const insetRule = dockCssText.slice(insetStart, dockCssText.indexOf('}', insetStart) + 1)
assert.ok(
  insetRule.includes('width:calc(100% - var(--dsh-composer-side-clearance,16px)'),
  'the inset row keeps its original relative calc for the card geometry',
)
assert.ok(
  insetRule.includes('padding:0 var(--dsh-composer-dock-inset,8px)'),
  'the inset row keeps its padding',
)
assert.equal(render('top', topReg.component, dockProps), null, 'the above-composer row stays hidden by default')
assert.equal(render('tool', toolReg.component, dockProps), null, 'the tool-row row stays hidden by default')

let placementTree = render('manager', sectionReg.component, { t })
let placementPicker = selectById(placementTree, 'dqp-placement')
assert.ok(placementPicker, 'the position is a segmented control')
assert.equal(placementPicker.props.value, 'composer-dock', 'the first position is selected by default')
assert.deepEqual(
  walk(placementPicker).filter((n) => n.type === 'option').map((n) => textOf(n)),
  [t('manager.placementDock'), t('manager.placementTop'), t('manager.placementTool')],
  'three positions are offered',
)

placementPicker.props.onChange({ target: { value: 'input-dock' } })
assert.equal(placementStored(), 'input-dock', 'switching position persists it')
assert.equal(render('dock', dockReg.component, dockProps), null, 'the old row disappears')
const topTree = render('top', topReg.component, dockProps)
assert.equal(byClass(topTree, 'dqp-chip').length, 4, 'the new row renders above the composer')
const topDockRow = walk(topTree).find(
  (n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-dock'),
)
assert.ok(topDockRow, 'the above-composer row renders inside the composer selector')
const topDockClasses = String(topDockRow.props?.className ?? '').split(/\s+/)
assert.ok(
  topDockClasses.includes('dqp-dock-inset'),
  'the above-composer row copies the host dock geometry so it lines up with the card',
)
assert.ok(
  !topDockClasses.includes('dqp-dock-fill'),
  'the above-composer row does not use the composer-dock fill class',
)

placementTree = render('manager', sectionReg.component, { t })
placementPicker = selectById(placementTree, 'dqp-placement')
assert.equal(placementPicker.props.value, 'input-dock', 'the manager reflects the stored position')
placementPicker.props.onChange({ target: { value: 'tool-right' } })
assert.equal(placementStored(), 'tool-right', 'the tool-row position persists')
const toolTree = render('tool', toolReg.component, dockProps)
assert.ok(
  walk(toolTree).some((n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-dock-tool')),
  'the tool row uses the compact variant',
)
assert.equal(byClass(toolTree, 'dqp-chip').length, 4)

// Back to the default so the CRUD assertions below read the dock row.
placementPicker = selectById(render('manager', sectionReg.component, { t }), 'dqp-placement')
placementPicker.props.onChange({ target: { value: 'composer-dock' } })
assert.equal(placementStored(), 'composer-dock', 'the position can be switched back')
assert.equal(byClass(render('dock', dockReg.component, dockProps), 'dqp-chip').length, 4)

/* ---------------- manager: the four-state row mode and per-phrase hiding ---------------- */

const stored = () => JSON.parse(localStorage.getItem('dsh.quick-phrases.v1'))

let managerTree = render('manager', sectionReg.component, { t })
assert.equal(rowsOf(managerTree).length, 2, 'two default rows')

const hiddenStored = () => localStorage.getItem('dsh.quick-phrases.hidden.v1')
const rowstyleStored = () => localStorage.getItem('dsh.quick-phrases.rowstyle.v1')
assert.equal(hiddenStored(), null, 'the row is not hidden by default')
assert.equal(rowstyleStored(), null, 'rowstyle is not stored before the first mode change')

const rowModeSelect = () =>
  selectById(render('manager', sectionReg.component, { t }), 'dqp-rowmode')
assert.ok(rowModeSelect(), 'the manager offers a row-mode segmented control')
assert.equal(rowModeSelect().props.value, 'full', 'the row starts as the full row')
assert.deepEqual(
  walk(rowModeSelect()).filter((n) => n.type === 'option').map((n) => n.props.value),
  ['full', 'group', 'pill', 'hidden'],
  'four row modes are offered in order: full, group, pill, hidden',
)
assert.equal(
  byClass(render('dock-default-row', dockReg.component, dockProps), 'dqp-chip').length,
  4,
  'the default row mode renders all four chips',
)

// The 收起 chip keeps its old meaning: one pill, the row is still there.
byClass(render('dock', dockReg.component, dockProps), 'dqp-chip-collapse')[0].props.onClick()
assert.equal(collapseStored(), '1', 'the 收起 chip still folds the row into a pill')
assert.equal(hiddenStored(), null, 'folding does not write the hidden state')
assert.equal(rowstyleStored(), null, 'folding does not write rowstyle')
assert.equal(byClass(render('dock-pill-again', dockReg.component, dockProps), 'dqp-chip').length, 1)
assert.equal(rowModeSelect().props.value, 'pill', 'the control derives pill from the folded state')

// The control writes the underlying keys; full clears any leftover state. The
// row-style store elides its default, so choosing full from a merely folded row
// leaves no stored key at all — which still reads as the default row style.
rowModeSelect().props.onChange({ target: { value: 'full' } })
assert.equal(hiddenStored(), null, 'choosing full from a merely folded row leaves no hidden value')
assert.equal(collapseStored(), '0', 'choosing full clears the folded key')
assert.ok(
  rowstyleStored() === null || rowstyleStored() === 'row',
  'choosing full leaves the row style at its default, row',
)
assert.equal(rowModeSelect().props.value, 'full', 'the control reflects the stored state')
assert.equal(
  byClass(render('dock-full-again', dockReg.component, dockProps), 'dqp-chip').length,
  4,
  'choosing full brings the whole row back',
)

// Group: compact segmented row, phrases still clickable, no collapse chip.
rowModeSelect().props.onChange({ target: { value: 'group' } })
assert.equal(rowstyleStored(), 'group', 'choosing group persists rowstyle=group')
assert.equal(collapseStored(), '0', 'choosing group clears collapsed state')
assert.equal(hiddenStored(), null, 'choosing group does not write hidden')
assert.equal(rowModeSelect().props.value, 'group', 'the control reflects group mode')
const groupDock = render('dock-group', dockReg.component, dockProps)
const groupContainers = walk(groupDock).filter(
  (n) => n.type === 'div' && String(n.props?.className ?? '').split(/\s+/).includes('dqp-group'),
)
assert.equal(groupContainers.length, 1, 'group mode renders a dqp-group container')
const groupPhraseBtns = walk(groupContainers[0]).filter(
  (n) => n.type === 'button' && n.props?.['data-dqp-phrase-id'],
)
assert.ok(groupPhraseBtns.length >= 2, 'group container contains phrase buttons with data-dqp-phrase-id')
const groupCollapseBtns = byClass(groupDock, 'dqp-chip-collapse')
assert.equal(groupCollapseBtns.length, 1, 'group mode renders dqp-chip-collapse inside the group')
const groupManageBtns = byClass(groupDock, 'dqp-chip-manage')
assert.equal(groupManageBtns.length, 1, 'group mode renders dqp-chip-manage inside the group')
const groupChildren = (groupContainers[0].children || []).flat()
const groupChildKinds = groupChildren.map((child) => {
  const cn = String(child?.props?.className ?? '')
  if (child?.props?.['data-dqp-phrase-id']) return 'phrase'
  if (cn.includes('dqp-chip-collapse')) return 'collapse'
  if (cn.includes('dqp-chip-manage')) return 'manage'
  return 'other'
})
const firstCollapseIdx = groupChildKinds.indexOf('collapse')
const lastPhraseIdx = groupChildKinds.lastIndexOf('phrase')
const firstManageIdx = groupChildKinds.indexOf('manage')
assert.ok(lastPhraseIdx >= 0, 'group contains phrase segments')
assert.ok(firstCollapseIdx > lastPhraseIdx, 'group collapse comes after all phrase segments')
assert.ok(firstManageIdx > lastPhraseIdx, 'group manage comes after all phrase segments')
const groupWrittenBefore = written.length
groupPhraseBtns[0].props.onClick()
assert.ok(
  written.length > groupWrittenBefore,
  'clicking a phrase button in group mode writes draft text',
)
groupCollapseBtns[0].props.onClick()
assert.equal(collapseStored(), '1', 'clicking collapse inside group writes collapsed.v1=1')
assert.equal(
  byClass(render('dock-group-collapsed', dockReg.component, dockProps), 'dqp-pill').length,
  1,
  'clicking collapse inside group collapses the whole row into the pill',
)
rowModeSelect().props.onChange({ target: { value: 'group' } })
assert.equal(rowModeSelect().props.value, 'group', 'group mode restored after in-group collapse test')

// Switching away from group resets rowstyle/collapsed/hidden as specified.
rowModeSelect().props.onChange({ target: { value: 'full' } })
assert.equal(rowstyleStored(), 'row', 'switching from group to full resets rowstyle=row')
assert.equal(collapseStored(), '0', 'switching from group to full clears collapsed')
assert.notEqual(hiddenStored(), '1', 'switching from group to full does not hide row')

rowModeSelect().props.onChange({ target: { value: 'group' } })
assert.equal(rowstyleStored(), 'group', 're-entering group sets rowstyle=group')
rowModeSelect().props.onChange({ target: { value: 'pill' } })
assert.equal(collapseStored(), '1', 'switching from group to pill sets collapsed.v1=1')
assert.equal(rowstyleStored(), 'row', 'switching from group to pill resets rowstyle=row')
assert.notEqual(hiddenStored(), '1', 'switching from group to pill does not hide row')
const pillFromGroup = byClass(render('dock-pill-from-group', dockReg.component, dockProps), 'dqp-chip')
assert.equal(pillFromGroup.length, 1, 'pill from group renders a single chip')
assert.ok(pillFromGroup[0].props.className.includes('dqp-pill'), 'pill from group renders the pill chip')

rowModeSelect().props.onChange({ target: { value: 'group' } })
rowModeSelect().props.onChange({ target: { value: 'hidden' } })
assert.equal(hiddenStored(), '1', 'switching from group to hidden sets hidden.v1=1')
assert.equal(
  render('dock-hidden-from-group', dockReg.component, dockProps),
  null,
  'switching from group to hidden renders dock as null',
)

// Pill is the 收起 state, persisted in the existing collapsed key.
rowModeSelect().props.onChange({ target: { value: 'pill' } })
assert.equal(collapseStored(), '1', 'choosing pill folds the row')
assert.notEqual(hiddenStored(), '1', 'choosing pill never hides the row')
assert.equal(rowstyleStored(), 'row', 'choosing pill resets rowstyle=row')
const pillModeDock = byClass(render('dock-pill-mode', dockReg.component, dockProps), 'dqp-chip')
assert.equal(pillModeDock.length, 1, 'pill mode renders a single chip')
assert.ok(pillModeDock[0].props.className.includes('dqp-pill'), 'that chip is the pill')

// Hidden means gone: no chips, no pill, no placeholder at all.
rowModeSelect().props.onChange({ target: { value: 'hidden' } })
assert.equal(hiddenStored(), '1', 'choosing hidden persists the complete hide')
assert.equal(collapseStored(), '1', 'choosing hidden leaves the folded key exactly as it was')
assert.equal(
  render('dock-hidden-row', dockReg.component, dockProps),
  null,
  'a hidden row renders absolutely nothing — not even the pill',
)
assert.equal(rowModeSelect().props.value, 'hidden', 'the control reflects the hidden row')

const hiddenManager = render('manager', sectionReg.component, { t })
assert.ok(
  walk(hiddenManager).some((n) => typeof n === 'string' && n === t('manager.rowHiddenBadge')),
  'the manager marks the whole row as hidden',
)
assert.ok(
  walk(hiddenManager).some((n) => typeof n === 'string' && n === t('manager.rowModeHintOff')),
  'the manager explains where the row can be restored',
)

// Choosing pill while hidden clears the hidden flag instead of leaving it stuck.
rowModeSelect().props.onChange({ target: { value: 'pill' } })
assert.equal(hiddenStored(), '0', 'pill clears the hidden key')
assert.equal(collapseStored(), '1', 'pill folds the row even when it was hidden')
assert.equal(rowstyleStored(), 'row', 'pill from hidden resets rowstyle=row')
assert.equal(
  byClass(render('dock-pill-from-hidden', dockReg.component, dockProps), 'dqp-chip').length,
  1,
  'the hidden row can come back as a pill',
)

// Settings is the only way back; full also clears the leftover fold.
rowModeSelect().props.onChange({ target: { value: 'full' } })
assert.equal(hiddenStored(), '0', 'the control brings the row back')
assert.equal(collapseStored(), '0', 'bringing the row back clears a folded state')
assert.equal(rowstyleStored(), 'row', 'bringing the row back resets rowstyle=row')
assert.equal(
  byClass(render('dock-switch', dockReg.component, dockProps), 'dqp-chip').length,
  4,
  'the whole row is back',
)

/* ---------------- manager: the border option controls the chip outline ---------------- */

const borderStored = () => localStorage.getItem('dsh.quick-phrases.border.v1')
const borderSwitch = () =>
  switchById(renderManagerSettings('manager'), 'dqp-border')
assert.ok(borderSwitch(), 'the manager offers a border switch')
assert.equal(borderSwitch().props.checked, true, 'border defaults to line')
assert.equal(borderSwitch().node.props.role, 'switch', 'the border control exposes the switch role')
assert.equal(borderSwitch().node.props['aria-labelledby'], 'dqp-border-label', 'the border switch is labelled by its row label')
const borderRowDefault = render('dock-border-default', dockReg.component, dockProps)
const borderRowDefaultNodes = walk(borderRowDefault)
assert.ok(
  borderRowDefaultNodes.some((n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-dock') && !String(n.props?.className ?? '').split(/\s+/).includes('dqp-flat')),
  'default border keeps dock row without dqp-flat',
)
const borderManagerDefault = renderManagerSettings('manager-border-default')
const borderPreviewDefault = walk(borderManagerDefault).find(
  (n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-preview'),
)
assert.ok(borderPreviewDefault, 'settings preview exists with default border')
assert.ok(!String(borderPreviewDefault.props?.className ?? '').split(/\s+/).includes('dqp-flat'), 'default border keeps preview without dqp-flat')
assert.ok(borderStored() === null || borderStored() === 'line', 'default border read tolerates null or line')

// Switching to no border persists and adds dqp-flat on dock row and settings preview.
borderSwitch().props.onClick()
assert.equal(borderStored(), 'none', 'choosing no border persists border.v1=none')
assert.equal(borderSwitch().props.checked, false, 'border switch reflects none')
const borderRowNone = render('dock-border-none', dockReg.component, dockProps)
assert.ok(
  walk(borderRowNone).some((n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-dock') && String(n.props?.className ?? '').split(/\s+/).includes('dqp-flat')),
  'no border adds dqp-flat to the dock row container',
)
const borderManagerNone = renderManagerSettings('manager-border-none')
const borderPreviewNone = walk(borderManagerNone).find(
  (n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-preview'),
)
assert.ok(borderPreviewNone, 'settings preview exists with no border')
assert.ok(String(borderPreviewNone.props?.className ?? '').split(/\s+/).includes('dqp-flat'), 'no border adds dqp-flat to settings preview')

// Switching back to line removes dqp-flat.
borderSwitch().props.onClick()
assert.equal(borderStored(), 'line', 'choosing line persists border.v1=line')
assert.equal(borderSwitch().props.checked, true, 'border switch reflects line')
const borderRowLine = render('dock-border-line', dockReg.component, dockProps)
assert.ok(
  walk(borderRowLine).some((n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-dock') && !String(n.props?.className ?? '').split(/\s+/).includes('dqp-flat')),
  'line border removes dqp-flat from the dock row container',
)
const borderManagerLine = renderManagerSettings('manager-border-line')
const borderPreviewLine = walk(borderManagerLine).find(
  (n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-preview'),
)
assert.ok(borderPreviewLine, 'settings preview exists with line border')
assert.ok(!String(borderPreviewLine.props?.className ?? '').split(/\s+/).includes('dqp-flat'), 'line border removes dqp-flat from settings preview')

/* ---------------- manager: the manage entry is a gear or hidden ---------------- */

const manageStored = () => localStorage.getItem('dsh.quick-phrases.manage.v1')
assert.equal(manageStored(), null, 'the manage entry defaults to text without writing a key')

const manageSelect = () =>
  switchById(renderManagerSettings('manager'), 'dqp-manage')
assert.ok(manageSelect(), 'the manager offers a manage-entry switch')
assert.equal(manageSelect().props.checked, true, 'the manage entry shows by default (legacy text maps to icon)')
assert.equal(manageSelect().node.props.role, 'switch', 'the manage-entry control exposes the switch role')
assert.equal(manageSelect().node.props['aria-labelledby'], 'dqp-manage-label', 'the manage switch is labelled by its row label')
const textManage = byClass(render('dock-manage-text', dockReg.component, dockProps), 'dqp-chip-manage')
assert.equal(textManage.length, 1, 'the default (text) mode still renders the manage chip')
// The setting key stays `text` for backward compatibility, but the user wants
// an icon pill: no visible label, gear svg, localised name only in the a11y props.
assert.equal(textOf(textManage[0]).trim(), '', 'even the default mode shows no text label')
assert.ok(textManage[0].props.className.includes('dqp-chip-manage-icon'), 'legacy mode keeps its marker class')
assert.ok(walk(textManage[0]).some((n) => n.type === 'svg'), 'the default mode renders a gear svg')
assert.equal(textManage[0].props.title, t('dock.manage'), 'the default mode keeps the localised title')
assert.equal(textManage[0].props['aria-label'], t('dock.manage'), 'the default mode keeps the manage accessible name')

manageSelect().props.onClick()
assert.equal(manageStored(), 'hidden', 'the hidden entry persists to manage.v1')
const hiddenManageDock = render('dock-manage-hidden', dockReg.component, dockProps)
assert.equal(byClass(hiddenManageDock, 'dqp-chip-manage').length, 0, 'hidden mode renders no manage chip')
assert.equal(
  byClass(hiddenManageDock, 'dqp-chip').length,
  3,
  'the phrase chips and the fold chip still render without the manage chip',
)

assert.equal(manageSelect().props.checked, false, 'the manage switch reflects hidden')
manageSelect().props.onClick()
assert.equal(manageStored(), 'icon', 'the manage entry can be switched back to the gear')
const iconManage = byClass(render('dock-manage-icon', dockReg.component, dockProps), 'dqp-chip-manage')
assert.equal(iconManage.length, 1, 'the manage chip comes back')
assert.ok(walk(iconManage[0]).some((n) => n.type === 'svg'), 'icon mode renders an svg')
assert.equal(textOf(iconManage[0]).trim(), '', 'icon mode renders no text label')
assert.equal(iconManage[0].props['aria-label'], t('dock.manage'), 'icon mode keeps the manage accessible name')
assert.equal(
  byClass(render('dock-manage-icon-row', dockReg.component, dockProps), 'dqp-chip').length,
  4,
  'the phrase chips and the fold chip stay next to the icon',
)
assert.equal(manageSelect().props.checked, true, 'the manage switch reflects the gear again')

// One phrase can be hidden without leaving the list: the row stays, the chip goes.
managerTree = render('manager', sectionReg.component, { t })
click(managerTree, 'dqp-eye', 0)
assert.equal(stored()[0].hidden, true, 'the eye toggle persists the hidden flag')
assert.equal(byClass(render('dock-hidden', dockReg.component, dockProps), 'dqp-chip').length, 3, 'a hidden phrase loses its chip')
assert.equal(rowsOf(render('manager', sectionReg.component, { t })).length, 2, 'the hidden row stays in the manager')
assert.ok(
  walk(render('manager', sectionReg.component, { t })).some(
    (n) => n.type === 'div' && String(n?.props?.className ?? '').includes('dqp-row-muted'),
  ),
  'the hidden row is dimmed',
)
managerTree = render('manager', sectionReg.component, { t })
click(managerTree, 'dqp-eye', 0)
assert.equal(stored()[0].hidden, false, 'the eye toggle shows the phrase again')
assert.equal(byClass(render('dock-shown', dockReg.component, dockProps), 'dqp-chip').length, 4)

/* ---------------- manager: add / edit / reorder / delete / reset ---------------- */

assert.equal(rowsOf(managerTree).length, 2, 'two default rows')

function click(tree, className, index = 0) {
  const buttons = byClass(tree, className)
  assert.ok(buttons[index], 'button ' + className + '[' + index + '] exists')
  buttons[index].props.onClick()
}

click(managerTree, 'dqp-btn-primary') // add
assert.equal(stored().length, 3, 'add appends a row')
assert.equal(stored()[2].label, '')

managerTree = render('manager', sectionReg.component, { t })
const rows = rowsOf(managerTree)
assert.equal(rows.length, 3)
const labelsInput = walk(rows[0]).filter((n) => n.type === 'input')[0]
labelsInput.props.onChange({ target: { value: '继续吧' } })
assert.equal(stored()[0].label, '继续吧', 'label edits persist')

const textarea = walk(rows[0]).filter((n) => n.type === 'textarea')[0]
textarea.props.onChange({ target: { value: '继续，按原计划推进' } })
assert.equal(stored()[0].text, '继续，按原计划推进', 'text edits persist separately from the label')

click(rows[1], 'dqp-move-up') // ↑ on the second row
assert.deepEqual(
  stored().slice(0, 2).map((p) => p.label),
  ['发版', '继续吧'],
  'move up swaps order',
)

// The edited row shows a live chip preview and a character count.
managerTree = render('manager', sectionReg.component, { t })
const firstRow = rowsOf(managerTree)[0]
const preview = walk(firstRow).find((n) => String(n.props?.className ?? '').includes('dqp-preview'))
assert.ok(preview, 'each row previews its chip caption')
assert.equal(textOf(preview), '发版', 'the preview uses the stored label')
assert.ok(
  textOf(firstRow).includes(t('manager.chars').replace('{n}', String(stored()[0].text.length))),
  'the row reports the sent-text length',
)

// Drag-and-drop reorder: grab the last row's grip and drop it on the first row.
managerTree = render('manager', sectionReg.component, { t })
let dragRows = rowsOf(managerTree)
const grip = walk(dragRows[2]).find((n) => String(n.props?.className ?? '') === 'dqp-grip')
assert.ok(grip && grip.props.draggable === true, 'each row has a drag handle')
grip.props.onDragStart({ dataTransfer: { setData() {}, effectAllowed: '' } })
dragRows[0].props.onDrop({ preventDefault() {} })
assert.equal(stored().at(0).label, '', 'dropping a row on the first position moves it there')

// Delete is a two-step action, so a stray click cannot drop a phrase.
managerTree = render('manager', sectionReg.component, { t })
const lastRow = rowsOf(managerTree).at(-1)
lastRow.props.onDrop // keep the row shape stable across renders
const beforeDelete = stored().length
click(lastRow, 'dqp-icon-danger')
assert.equal(stored().length, beforeDelete, 'the first click only arms the delete')
const armed = render('manager', sectionReg.component, { t })
assert.ok(
  walk(armed).some((n) => n.type === 'button' && textOf(n).trim() === t('manager.deleteShort')),
  'the armed row asks for confirmation',
)
click(rowsOf(armed).at(-1), 'dqp-icon-danger')
assert.equal(stored().length, beforeDelete - 1, 'the second click removes the row')

/* ---------------- dock reflects the edited list ---------------- */

const dockTree3 = render('dock', dockReg.component, dockProps)
const labels = byClass(dockTree3, 'dqp-chip').slice(0, 2).map((c) => textOf(c))
assert.deepEqual(labels, ['发版', ''], 'dock order follows the list')

/* ---------------- restore defaults ---------------- */

managerTree = render('manager', sectionReg.component, { t })
assert.equal(stored().length, 2, 'list is two rows before reset')
buttonByText(managerTree, t('manager.reset')).props.onClick() // first click arms the confirm
managerTree = render('manager', sectionReg.component, { t })
assert.ok(
  walk(managerTree).some((n) => typeof n === 'string' && n === t('manager.resetConfirm')),
  'confirm label appears after the first click',
)
buttonByText(managerTree, t('manager.resetConfirm')).props.onClick() // second click resets
assert.equal(stored().length, 2, 'reset restores the two defaults')
assert.deepEqual(
  stored().map((p) => p.label),
  ['继续', '发版'],
  'reset restores default labels',
)
assert.equal(
  stored()[1].text,
  '提交，推送，发布新版本，更新到本地',
  'reset restores the release four-step text',
)

/* ---------------- phrase icons: built-in svg, emoji, and persistence ----------------
 * Per the contract the icon replaces the caption in the compact group/pill forms,
 * while the full row keeps the words. The rendering assertions therefore run in
 * group mode; the label-edit regression reads the manager's own name input. */

rowModeSelect().props.onChange({ target: { value: 'group' } })
assert.equal(rowstyleStored(), 'group', 'the icon assertions run with group mode active')

setPhrases([
  { id: 'continue', label: '继续', text: '继续，按原计划推进', icon: 'bolt', hidden: false },
  { id: 'release', label: '发版', text: '提交，推送，发布新版本，更新到本地', icon: '', hidden: false },
])
resetFrames()
const iconDock = render('dock-icon-bolt', dockReg.component, dockProps)
const iconButtons = walk(iconDock).filter(
  (n) => n.type === 'button' && n.props?.['data-dqp-phrase-id'],
)
const boltButton = iconButtons.find((n) => n.props['data-dqp-phrase-id'] === 'continue')
assert.ok(boltButton, 'the icon phrase still renders its button in group mode')
assert.ok(
  walk(boltButton).some((n) => n.type === 'svg'),
  'a phrase with icon=bolt renders an svg glyph',
)
assert.equal(
  boltButton.props.title,
  '继续，按原计划推进',
  'the icon button keeps the phrase text as its title',
)

// No icon: the button must not grow an svg child.
setPhrases([
  { id: 'continue', label: '继续', text: '继续，按原计划推进', icon: '', hidden: false },
  { id: 'release', label: '发版', text: '提交，推送，发布新版本，更新到本地', icon: '', hidden: false },
])
resetFrames()
const plainDock = render('dock-icon-none', dockReg.component, dockProps)
const plainButtons = walk(plainDock).filter(
  (n) => n.type === 'button' && n.props?.['data-dqp-phrase-id'],
)
const plainButton = plainButtons.find((n) => n.props['data-dqp-phrase-id'] === 'continue')
assert.ok(plainButton, 'the icon-less phrase still renders its button')
assert.equal(
  walk(plainButton).filter((n) => n.type === 'svg').length,
  0,
  'a phrase without an icon renders no svg glyph',
)

// An emoji icon is text, not an svg: it must surface in the button's text content.
setPhrases([
  { id: 'continue', label: '继续', text: '继续，按原计划推进', icon: '🚀', hidden: false },
])
resetFrames()
const emojiDock = render('dock-icon-emoji', dockReg.component, dockProps)
const emojiButtons = walk(emojiDock).filter(
  (n) => n.type === 'button' && n.props?.['data-dqp-phrase-id'],
)
const emojiButton = emojiButtons.find((n) => n.props['data-dqp-phrase-id'] === 'continue')
assert.ok(emojiButton, 'the emoji phrase renders its button')
assert.ok(
  textOf(emojiButton).includes('🚀'),
  'an emoji icon is rendered as the button text',
)

// Editing the label must keep the icon: updatePhrase rebuilds the record field by
// field, so this is the regression point for a silently dropped icon.
setPhrases([
  { id: 'continue', label: '继续', text: '继续，按原计划推进', icon: 'bolt', hidden: false },
])
resetFrames()
const iconManager = render('manager-icon', sectionReg.component, { t })
const iconRows = rowsOf(iconManager)
assert.equal(iconRows.length, 1, 'the manager shows the single seeded icon phrase')
const iconLabelInput = walk(iconRows[0]).filter(
  (n) => n.type === 'input' && String(n?.props?.className ?? '').includes('dqp-label-input'),
)[0]
assert.ok(iconLabelInput, 'the icon phrase row exposes its name input')
iconLabelInput.props.onChange({ target: { value: '继续推进' } })
assert.equal(stored()[0].label, '继续推进', 'the label edit is persisted')
assert.equal(stored()[0].icon, 'bolt', 'editing the label keeps the icon field')

// Hand the shared state back the way the reset left it.
setPhrases(originalList)
rowModeSelect().props.onChange({ target: { value: 'full' } })
resetFrames()

/* ---------------- manager icon picker: slot, popover, choices, emoji, clear, preview ---------------- */

const CURATED_ICON_IDS = [
  'play', 'stop', 'check', 'handoff', 'rollback',
  'tag', 'deploy', 'send', 'flame',
  'branch', 'commit', 'push', 'pull', 'merge',
  'bug', 'flask', 'wrench', 'package', 'book', 'terminal', 'code', 'config', 'search',
  'todo', 'eye', 'discuss',
  'server', 'database', 'shield', 'alert',
]
const LEGACY_ICON_IDS = [
  'bolt', 'rocket', 'git', 'sparkle', 'flag', 'braces', 'brackets',
  'cloud', 'chip', 'file-code', 'folder', 'key', 'lock', 'link',
]

{
  const iconPanelOriginal = stored().map((p) => ({ ...p }))
  setPhrases([
    { id: 'ip-a', label: 'A', text: 'alpha', icon: '', hidden: false },
    { id: 'ip-b', label: 'B', text: 'beta', icon: 'bolt', hidden: false },
  ])
  rowModeSelect().props.onChange({ target: { value: 'full' } })
  resetFrames()

  let _ipN = 0
  const renderIconManager = () => render('icon-panel', sectionReg.component, { t })
  let ipTree = renderIconManager()
  let ipRows = rowsOf(ipTree)
  assert.equal(ipRows.length, 2, 'icon panel setup renders two manager rows')

  // 1) 每张卡片有一个图标位按钮（class 含 dqp-slot）；没有图标时显示空态符号 +
  const slotButtons = (tree) => walk(tree).filter(
    (n) => n.type === 'button' && String(n?.props?.className ?? '').includes('dqp-slot'),
  )
  let slots = slotButtons(ipTree)
  assert.equal(slots.length, 2, 'each manager card renders one icon slot button')
  assert.ok(
    String(slots[0].props.className ?? '').includes('dqp-slot-empty'),
    'the slot for a phrase without icon has the empty class',
  )
  assert.equal(
    textOf(slots[0]).trim(),
    '+' + t('manager.iconShort'),
    'the empty icon slot shows the + placeholder with a visible icon label',
  )
  assert.ok(
    !String(slots[1].props.className ?? '').includes('dqp-slot-empty'),
    'the slot for a phrase with an icon does not have the empty class',
  )

  // 2) 点该按钮后展开面板（dqp-icon-pop），面板里恰好有 30 个 dqp-icon-choice，分 6 个流程分组
  slots[0].props.onClick()
  ipTree = renderIconManager()
  const pops = walk(ipTree).filter(
    (n) => n && n.props && String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop'),
  )
  assert.equal(pops.length, 1, 'clicking an icon slot expands exactly one icon popover')
  const choices = walk(pops[0]).filter(
    (n) => n.type === 'button' && String(n?.props?.className ?? '').includes('dqp-icon-choice'),
  )
  assert.equal(choices.length, 30, 'the icon popover contains exactly 30 built-in icon choices')
  const offeredIds = choices.map((n) => n.props['data-icon'])
  assert.deepEqual(
    [...offeredIds].sort(),
    [...CURATED_ICON_IDS].sort(),
    'the icon picker offers exactly the curated portfolio',
  )
  assert.equal(new Set(offeredIds).size, CURATED_ICON_IDS.length, 'the icon picker has no duplicate ids')
  // 选择器显示本地化名称，而不是英文 id；旧版已下架的图标不再出现在面板里。
  const playChoice = choices.find((n) => n.props['data-icon'] === 'play')
  assert.ok(playChoice, 'the icon popover includes the play choice')
  assert.equal(playChoice.props['aria-label'], '继续', 'the icon choice uses its localized name')
  assert.equal(playChoice.props.title, '继续', 'the icon tooltip uses its localized name')
  assert.equal(textOf(playChoice).trim(), '继续', 'the icon choice shows its localized name')
  assert.equal(playChoice.props['aria-label'], t('manager.iconPlay'), 'the icon choice uses its localized name')
  assert.equal(playChoice.props.title, t('manager.iconPlay'), 'the icon tooltip uses its localized name')
  assert.equal(textOf(playChoice).trim(), t('manager.iconPlay'), 'the icon choice shows its localized name')
  for (const id of LEGACY_ICON_IDS) {
    assert.ok(
      !offeredIds.includes(id),
      `the legacy icon "${id}" stays out of the curated picker`,
    )
  }
  const groupNodes = walk(pops[0]).filter(
    (n) => n.type === 'div' && String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-group'),
  )
  assert.equal(groupNodes.length, 6, 'the icon popover groups choices into six workflow stages')
  const groupLabels = walk(pops[0])
    .filter((n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-group-label'))
    .map((n) => textOf(n))
  assert.deepEqual(
    groupLabels,
    ['流程', '交付', '版本', '开发', '协作', '运行'],
    'the icon popover shows localized group captions in order',
  )

  // 3) 点其中一个 dqp-icon-choice 后：持久化的该条 icon 变成对应的内置 id，且不抛错 / activeElement 不炸
  assert.doesNotThrow(() => {
    playChoice.props.onClick()
  }, 'clicking an icon choice does not throw')
  assert.doesNotThrow(() => {
    void globalThis.document?.activeElement
  }, 'reading document.activeElement after icon choice click does not throw')
  ipTree = renderIconManager()
  assert.equal(stored()[0].icon, 'play', 'clicking the play icon choice persists icon "play"')

  // Re-open the popover for the first phrase (it may close on re-render depending on state; ensure open).
  let ipSlotsAfterBolt = slotButtons(ipTree)
  const firstSlotAfterBolt = ipSlotsAfterBolt[0]
  const popOpenAfterBolt = walk(ipTree).some(
    (n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop'),
  )
  if (!popOpenAfterBolt) {
    firstSlotAfterBolt.props.onClick()
    ipTree = renderIconManager()
  }

  // 4) dqp-icon-emoji 输入框只取第一个字形：输入 '🚀🚀' 时持久化的 icon 必须正好是 '🚀'
  const findEmojiInput = (tree) => walk(tree).find(
    (n) => n.type === 'input' && String(n?.props?.className ?? '').includes('dqp-icon-emoji'),
  )
  assert.ok(findEmojiInput(ipTree), 'the icon popover exposes the emoji input')
  findEmojiInput(ipTree).props.onChange({ target: { value: '🚀🚀' } })
  ipTree = renderIconManager()
  assert.equal(stored()[0].icon, '🚀', 'the emoji input persists only the first grapheme')

  // 4b) 多码点 emoji 不能被截成第一个码点：变体选择符、旗帜、肤色、
  // ZWJ 组合与 keycap 都必须整体保留为 icon。
  for (const [typed, expected] of [
    ['❤️', '❤️'],
    ['🇨🇳', '🇨🇳'],
    ['👍🏽', '👍🏽'],
    ['👨‍👩‍👧‍👦', '👨‍👩‍👧‍👦'],
    ['1️⃣', '1️⃣'],
    ['🚀🚀', '🚀'],
    ['A', 'A'],
  ]) {
    findEmojiInput(ipTree).props.onChange({ target: { value: typed } })
    ipTree = renderIconManager()
    assert.equal(
      stored()[0].icon,
      expected,
      `the emoji input keeps the full first grapheme of ${JSON.stringify(typed)}`,
    )
  }

  // Ensure popover is open for clear action.
  let popOpenForClear = walk(ipTree).some(
    (n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop'),
  )
  if (!popOpenForClear) {
    slotButtons(ipTree)[0].props.onClick()
    ipTree = renderIconManager()
  }

  // 5) dqp-icon-clear（「不显示图标」）点击后持久化的 icon 必须回到空字符串 ''
  const clearBtn = walk(ipTree).find(
    (n) => n.type === 'button' && String(n?.props?.className ?? '').includes('dqp-icon-clear'),
  )
  assert.ok(clearBtn, 'the icon popover exposes the clear icon button')
  assert.equal(textOf(clearBtn).trim(), t('manager.iconNone'), 'the clear icon button uses the localized label')
  clearBtn.props.onClick()
  ipTree = renderIconManager()
  assert.equal(stored()[0].icon, '', 'clicking the clear icon button persists an empty icon')

  // 6) 选了图标之后，管理页该卡的预览位（dqp-preview 前的 mark / dqp-preview-mark）出现图标；清掉之后消失
  // Re-open popover on first row, pick an icon, verify preview mark, then clear and verify gone.
  let popOpenForPreview = walk(ipTree).some(
    (n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop'),
  )
  if (!popOpenForPreview) {
    slotButtons(ipTree)[0].props.onClick()
    ipTree = renderIconManager()
  }
  const previewPop = walk(ipTree).find(
    (n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop'),
  )
  assert.ok(previewPop, 'icon popover is open before preview-mark assertion')
  const previewChoice = walk(previewPop).find(
    (n) => n.type === 'button' && n.props['data-icon'] === 'deploy',
  )
  assert.ok(previewChoice, 'the icon popover includes the deploy choice for preview assertion')
  previewChoice.props.onClick()
  ipTree = renderIconManager()
  const row0AfterPick = rowsOf(ipTree)[0]
  const previewWithIcon = walk(row0AfterPick).find(
    (n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-preview'),
  )
  assert.ok(previewWithIcon, 'the first row keeps its preview element after icon selection')
  assert.ok(
    String(previewWithIcon.props.className ?? '').split(/\s+/).includes('dqp-preview-mark'),
    'the preview element has dqp-preview-mark class when an icon is selected',
  )

  // Clear icon and verify preview mark disappears.
  let popOpenForPreviewClear = walk(ipTree).some(
    (n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop'),
  )
  if (!popOpenForPreviewClear) {
    slotButtons(ipTree)[0].props.onClick()
    ipTree = renderIconManager()
  }
  const clearBtn2 = walk(ipTree).find(
    (n) => n.type === 'button' && String(n?.props?.className ?? '').includes('dqp-icon-clear'),
  )
  assert.ok(clearBtn2, 'clear button is available for preview-mark removal assertion')
  clearBtn2.props.onClick()
  ipTree = renderIconManager()
  const row0AfterClear = rowsOf(ipTree)[0]
  const previewWithoutIcon = walk(row0AfterClear).find(
    (n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-preview'),
  )
  assert.ok(previewWithoutIcon, 'the first row keeps its preview element after clearing icon')
  assert.ok(
    !String(previewWithoutIcon.props.className ?? '').split(/\s+/).includes('dqp-preview-mark'),
    'the preview element loses dqp-preview-mark class after icon is cleared',
  )

  // Cleanup: close panel, restore phrases and row mode to full.
  let popStillOpen = walk(ipTree).some(
    (n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop'),
  )
  if (popStillOpen) {
    slotButtons(ipTree)[0].props.onClick()
    ipTree = renderIconManager()
  }
  assert.ok(
    !walk(ipTree).some((n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop')),
    'icon panel cleanup closes the icon popover',
  )
  setPhrases(originalList.length ? originalList : iconPanelOriginal)
  rowModeSelect().props.onChange({ target: { value: 'full' } })
  resetFrames()

  // 14 个下架的旧 id 不在选择器里，但已保存的短语仍须渲染成内置 svg。
  for (const id of LEGACY_ICON_IDS) {
    setPhrases([{ id: 'legacy-' + id, label: '旧图标', text: 'legacy ' + id, icon: id, hidden: false }])
    resetFrames()
    const legacyTree = render('manager-legacy-' + id, sectionReg.component, { t })
    const legacySlot = slotButtons(legacyTree)[0]
    assert.ok(legacySlot, `the legacy icon "${id}" keeps its manager slot`)
    assert.ok(
      walk(legacySlot).some((n) => n.type === 'svg'),
      `the legacy icon "${id}" still renders an svg glyph`,
    )
  }
  setPhrases(originalList.length ? originalList : iconPanelOriginal)
  resetFrames()
}

/* ---------------- language follows the host seat, with navigator fallback ---------------- */

const ALL_SEVEN = {
  zh: '提交，推送，发布新版本，更新到本地',
  en: 'Commit, push, publish the new version, then update locally',
  es: 'Haz commit, haz push, publica la nueva versión y actualiza tu copia local',
  fr: 'Fais un commit, pousse-le, publie la nouvelle version puis mets à jour en local',
  de: 'Committen, pushen, neue Version veröffentlichen und lokal aktualisieren',
  ru: 'Закоммитить, запушить, опубликовать новую версию и обновить локальную копию',
  pt: 'Commite, dê push, publique a nova versão e atualize localmente',
}
for (const [lang, text] of Object.entries(ALL_SEVEN)) {
  assert.equal(dictsSeen[0][lang]['default.release.text'], text, lang + ' four-step release text')
}

// Fresh VM per language: module-level phrase state starts empty, so seeding uses
// exactly the language source under test (host t first, navigator.language second).
async function freshSeed({ language, tKeys, hostConfig }) {
  const box = { console, navigator: { language }, window: {
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setTimeout: () => 1, clearTimeout() {}, addEventListener() {}, removeEventListener() {},
  }, require: (n) => n === 'react' ? React : (() => { throw new Error(n) })() }
  let requested = null
  if (hostConfig) {
    box.fetch = (path) => {
      requested = path
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ config: hostConfig }) })
    }
  }
  box.window.__ModuleLoader__ = { load(spec) { box._spec = spec } }
  vm.createContext(box); vm.runInContext(SOURCE, box, { filename: 'client.js' })
  const plug = box._spec.factory(box.require)
  const regs = []
  plug.apply({ effect(fn) { fn(); return () => {} }, locale: {
    register(ns, dicts) { box._dicts = dicts; return () => {} }, bind() { return () => '' },
  }, slots: { entries: () => [], inject(k, i) { i() }, register(o, c) { regs.push({ o, c }); return () => {} } } })
  // Let the Host Config promise (when stubbed) settle before rendering.
  if (hostConfig) await new Promise((resolve) => setTimeout(resolve, 0))
  const reg = regs.find((r) => r.o.name === 'conversation.composer.dock')
  const t = tKeys ? ((key) => box._dicts[tKeys][key] ?? key) : undefined
  const props = { inputActions: { setDraft() {} }, openManager: () => false }
  if (t) props.t = t
  const tree = render('fresh-' + language + '-' + tKeys, reg.c, props)
  const chips = byClass(tree, 'dqp-chip')
  return { labels: chips.slice(0, 2).map((c) => textOf(c)), dict: box._dicts[tKeys || language.split('-')[0]], tree, requested }
}
const deSeed = await freshSeed({ language: 'de-DE' })
assert.deepEqual(deSeed.labels, [deSeed.dict['default.continue.label'], deSeed.dict['default.release.label']], 'navigator de-DE seeds German defaults')
const frSeed = await freshSeed({ language: 'en-US', tKeys: 'fr' })
assert.deepEqual(frSeed.labels, [frSeed.dict['default.continue.label'], frSeed.dict['default.release.label']], 'host-bound French t wins over navigator en-US')
assert.equal(frSeed.dict['default.release.text'], ALL_SEVEN.fr, 'French four-step text matches')

// Host Config seeds only unset keys: density/content/overflow/row mode and the
// collapse switch all reach the dock through the client bridge.
const hostSeed = await freshSeed({
  language: 'en-US',
  tKeys: 'en',
  hostConfig: {
    density: 'compact',
    content: 'both',
    maxCount: '3',
    overflow: 'wrap',
    collapse: 'hide',
    rowMode: 'group',
  },
})
assert.equal(hostSeed.requested, '/plugins/dsh-quick-phrases/config', 'the client reads the Host Config route')
const hostDock = walk(hostSeed.tree).find((n) => String(n.props?.className ?? '').includes('dqp-dock'))
const hostDockClasses = String(hostDock.props?.className ?? '').split(/\s+/)
assert.ok(hostDockClasses.includes('dqp-density-compact'), 'Host density seeds the dock')
assert.ok(hostDockClasses.includes('dqp-overflow-scroll'), 'Host overflow=wrap seeds the group dock as scroll')
assert.ok(!hostDockClasses.includes('dqp-overflow-wrap'), 'button-group mode never applies wrap to the row')
assert.ok(
  walk(hostSeed.tree).some((n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-group')),
  'Host row mode seeds the button group',
)
assert.equal(byClass(hostSeed.tree, 'dqp-chip-collapse').length, 0, 'Host collapse=hide removes the collapse chip')

/* ---------------- openManager: settings jump ---------------- */

let openedSection = null
registrations.length = 0
injectedKeys.length = 0
plugin.apply(
  makeCtx(() => [
    { store: { create: () => ({ actions: { openSection: (id) => { openedSection = id } } }) } },
  ]),
)
const dockReg2 = registrations.find((r) => r.options.name === 'conversation.composer.dock')
const openManager = dockReg2.options.inject().openManager
assert.equal(openManager(), true)
assert.equal(openedSection, 'quick-phrases', 'manage chip opens the settings section')

/* ---------------- missing `t` seat must not throw ---------------- */

const dockWithoutT = render('dock-without-t', dockReg.component, {
  inputActions: { setDraft: () => {} },
  openManager: () => false,
})
assert.ok(byClass(dockWithoutT, 'dqp-chip').length >= 3, 'dock renders without a t prop')
const managerWithoutT = render('manager-without-t', sectionReg.component, {})
assert.ok(rowsOf(managerWithoutT).length >= 1, 'manager renders without a t prop')

/* ---------------- P0 display options: density, content, count, overflow, collapse ---------------- */

{
  const managerTree = () => renderManagerSettings('p0-manager')
  const dockTree = () => render('p0-dock', dockReg.component, dockProps)
  const managerSelect = (id) => selectById(managerTree(), id)
  const managerSwitch = (id) => switchById(managerTree(), id)
  const classes = (node) => String(node.props?.className ?? '').split(/\s+/)
  const has = (node, cls) => classes(node).includes(cls)

  // Start from the composer dock and the full row so the assertions below are
  // independent of the placement/row-mode tests above.
  managerSelect('dqp-placement').props.onChange({ target: { value: 'composer-dock' } })
  managerSelect('dqp-rowmode').props.onChange({ target: { value: 'full' } })
  resetFrames()

  const dockRow = () => walk(dockTree()).find((n) => has(n, 'dqp-dock'))
  // Count phrase chips only: the trailing collapse/manage controls also use .dqp-chip.
  const phraseChips = () => byClass(dockTree(), 'dqp-chip').filter((n) => n.props['data-dqp-phrase-id'])

  // Density persists and reaches the dock row as a container class.
  managerSelect('dqp-density').props.onChange({ target: { value: 'compact' } })
  assert.equal(localStorage.getItem('dsh.quick-phrases.density.v1'), 'compact', 'density is persisted')
  assert.ok(has(dockRow(), 'dqp-density-compact'), 'compact density reaches the dock row')

  // Content: text / icon / both, including a phrase without an icon.
  setPhrases([
    { id: 'p0-a', label: '甲', text: 'alpha', icon: 'bolt', hidden: false },
    { id: 'p0-b', label: '乙', text: 'beta', icon: '', hidden: false },
  ])
  managerSelect('dqp-content').props.onChange({ target: { value: 'both' } })
  let chips = byClass(dockTree(), 'dqp-chip')
  assert.ok(has(chips[0], 'dqp-chip-both'), 'both content renders icon + label')
  assert.ok(textOf(chips[0]).includes('甲'), 'both content keeps the label')
  assert.ok(!has(chips[1], 'dqp-chip-both'), 'a phrase without icon stays text-only in both mode')

  managerSelect('dqp-content').props.onChange({ target: { value: 'text' } })
  chips = byClass(dockTree(), 'dqp-chip')
  assert.ok(!has(chips[0], 'dqp-chip-both'), 'text mode drops the icon')
  assert.ok(textOf(chips[0]).includes('甲'), 'text mode shows the label')

  managerSelect('dqp-content').props.onChange({ target: { value: 'icon' } })
  chips = byClass(dockTree(), 'dqp-chip')
  assert.equal(textOf(chips[0]).trim(), '', 'icon mode renders the icon instead of the label')
  assert.ok(textOf(chips[1]).includes('乙'), 'icon mode falls back to the label without an icon')

  // Maximum visible phrases, independent of the overflow mode.
  setPhrases([
    { id: 'p0-1', label: '一', text: 'one', icon: '', hidden: false },
    { id: 'p0-2', label: '二', text: 'two', icon: '', hidden: false },
    { id: 'p0-3', label: '三', text: 'three', icon: '', hidden: false },
    { id: 'p0-4', label: '四', text: 'four', icon: '', hidden: false },
    { id: 'p0-5', label: '五', text: 'five', icon: '', hidden: false },
  ])
  managerSelect('dqp-maxcount').props.onChange({ target: { value: '3' } })
  assert.equal(localStorage.getItem('dsh.quick-phrases.maxcount.v1'), '3', 'the visible-count cap persists')
  assert.equal(phraseChips().length, 3, 'the visible-count cap limits the row')
  managerSelect('dqp-maxcount').props.onChange({ target: { value: 'all' } })
  assert.equal(phraseChips().length, 5, 'all restores every phrase')

  // Overflow: wrap and scroll bypass shedding and become container classes.
  managerSelect('dqp-overflow').props.onChange({ target: { value: 'wrap' } })
  assert.ok(has(dockRow(), 'dqp-overflow-wrap'), 'wrap reaches the dock row')
  assert.equal(phraseChips().length, 5, 'wrap keeps every allowed phrase')
  managerSelect('dqp-overflow').props.onChange({ target: { value: 'scroll' } })
  assert.ok(has(dockRow(), 'dqp-overflow-scroll'), 'scroll reaches the dock row')
  assert.equal(phraseChips().length, 5, 'scroll keeps every allowed phrase')

  // Collapse entry switch removes the trailing collapse chip in the open row.
  assert.equal(managerSwitch('dqp-collapseentry').props.checked, true, 'the collapse entry defaults to shown')
  managerSwitch('dqp-collapseentry').props.onClick()
  assert.equal(byClass(dockTree(), 'dqp-chip-collapse').length, 0, 'hiding the collapse entry removes the chip')
  assert.equal(managerSwitch('dqp-collapseentry').props.checked, false, 'the collapse-entry switch reflects hidden')
  managerSwitch('dqp-collapseentry').props.onClick()
  assert.equal(byClass(dockTree(), 'dqp-chip-collapse').length, 1, 'showing it brings the chip back')
  assert.equal(managerSwitch('dqp-collapseentry').props.checked, true, 'the collapse-entry switch reflects shown again')

  // Reset all settings: two-step, clears stored keys, returns to defaults.
  managerSelect('dqp-density').props.onChange({ target: { value: 'comfortable' } })
  const resetSettings = walk(managerTree()).find(
    (n) => n.type === 'button' && textOf(n).trim() === t('manager.resetSettings'),
  )
  assert.ok(resetSettings, 'the manager offers “reset all settings”')
  resetSettings.props.onClick()
  const confirmReset = walk(managerTree()).find(
    (n) => n.type === 'button' && textOf(n).trim() === t('manager.resetSettingsConfirm'),
  )
  assert.ok(confirmReset, 'the first click arms the reset')
  confirmReset.props.onClick()
  assert.equal(localStorage.getItem('dsh.quick-phrases.density.v1'), null, 'reset drops the stored density')
  assert.equal(managerSelect('dqp-density').props.value, 'standard', 'reset returns density to its default')
  assert.equal(localStorage.getItem('dsh.quick-phrases.content.v1'), null, 'reset drops the stored content mode')
  assert.equal(localStorage.getItem('dsh.quick-phrases.maxcount.v1'), null, 'reset drops the stored count cap')
  assert.equal(localStorage.getItem('dsh.quick-phrases.overflow.v1'), null, 'reset drops the stored overflow mode')
  assert.equal(localStorage.getItem('dsh.quick-phrases.collapseentry.v1'), null, 'reset drops the stored collapse entry')

  // Clear phrases: two-step, empties the store, leaves settings untouched.
  const clearButton = walk(managerTree()).find(
    (n) => n.type === 'button' && textOf(n).trim() === t('manager.clear'),
  )
  assert.ok(clearButton, 'the manager offers “clear phrases”')
  clearButton.props.onClick()
  const confirmClear = walk(managerTree()).find(
    (n) => n.type === 'button' && textOf(n).trim() === t('manager.clearConfirm'),
  )
  assert.ok(confirmClear, 'the first click arms the clear action')
  confirmClear.props.onClick()
  assert.deepEqual(stored(), [], 'clearing removes every phrase')
  assert.equal(phraseChips().length, 0, 'the dock renders no chips after clearing')

  // ---- settings page: live preview, disclosure, notice, maintenance ----
  managerSelect('dqp-content').props.onChange({ target: { value: 'text' } })
  setPhrases([
    { id: 'p0-preview-a', label: '继续', text: 'continue', icon: '', hidden: false },
    { id: 'p0-preview-b', label: '发布', text: 'release', icon: '', hidden: false },
  ])
  const previewOf = (tree) => walk(tree).find((n) => has(n, 'dqp-preview-row'))
  let pvTree = managerTree()
  assert.ok(previewOf(pvTree), 'the manager renders a live row preview')
  assert.ok(
    textOf(previewOf(pvTree)).includes('继续') && textOf(previewOf(pvTree)).includes('发布'),
    'the preview mirrors the phrase captions',
  )
  assert.equal(byClass(pvTree, 'dqp-btn-primary').length, 1, 'the list keeps one primary add action')
  managerSelect('dqp-placement').props.onChange({ target: { value: 'tool-right' } })
  assert.ok(
    has(previewOf(managerTree()), 'dqp-dock-tool'),
    'the tool-row placement previews the compact row',
  )
  managerSelect('dqp-placement').props.onChange({ target: { value: 'composer-dock' } })

  managerSwitch('dqp-border').props.onClick()
  pvTree = managerTree()
  assert.ok(has(previewOf(pvTree), 'dqp-flat'), 'no border reaches the preview row')
  managerSwitch('dqp-border').props.onClick()

  managerSwitch('dqp-manage').props.onClick()
  assert.ok(
    !walk(previewOf(managerTree())).some((n) => has(n, 'dqp-chip-manage')),
    'the hidden manage entry leaves the preview',
  )
  managerSwitch('dqp-manage').props.onClick()

  managerSelect('dqp-rowmode').props.onChange({ target: { value: 'pill' } })
  const pillTree = managerTree()
  assert.ok(walk(previewOf(pillTree)).some((n) => has(n, 'dqp-pill')), 'the pill mode previews the pill')
  assert.ok(walk(pillTree).some((n) => has(n, 'dqp-notice')), 'the pill mode explains the inactive options')
  assert.ok(
    walk(walk(pillTree).find((n) => n.props?.id === 'dqp-panel-settings')).some((n) => has(n, 'dqp-notice')),
    'the inactive-options notice sits with the settings it explains',
  )
  buttonByText(pillTree, t('manager.inactiveAction')).props.onClick()
  assert.equal(managerSelect('dqp-rowmode').props.value, 'full', 'the notice action restores the full row')
  managerSelect('dqp-rowmode').props.onChange({ target: { value: 'hidden' } })
  assert.equal(managerSwitch('dqp-border').props.disabled, true, 'the border is inactive while the row is hidden')
  managerSelect('dqp-rowmode').props.onChange({ target: { value: 'full' } })

  let moreTree = managerTree()
  const moreToggle = () => walk(moreTree).find((n) => n.type === 'button' && has(n, 'dqp-more-toggle'))
  const moreBody = () => walk(moreTree).find((n) => n.props?.id === 'dqp-more-body')
  assert.equal(moreToggle().props['aria-expanded'], false, 'the more group starts collapsed')
  assert.equal(moreBody().props.hidden, true, 'the collapsed more body is mounted with hidden')
  assert.deepEqual(
    walk(moreBody()).filter((n) => has(n, 'dqp-field')).map((n) => n.props['data-setting']),
    ['manage', 'collapse', 'maxCount', 'overflow'],
    'the more body holds its four fields',
  )
  moreToggle().props.onClick()
  moreTree = managerTree()
  assert.equal(moreToggle().props['aria-expanded'], true, 'the more toggle opens on click')
  assert.equal(moreBody().props.hidden, false, 'the open more body drops hidden')

  // Segmented controls expose every option at once and move the pressed state.
  const choiceGroupOf = (tree, id) => walk(tree).find((n) => has(n, 'dqp-choices') && n.props.id === id)
  const rowModeGroup = choiceGroupOf(managerTree(), 'dqp-rowmode')
  assert.ok(rowModeGroup, 'the row-mode setting is rendered as a segmented control')
  assert.equal(rowModeGroup.props.role, 'group', 'the segmented control exposes a group role')
  const rowModeButtons = walk(rowModeGroup).filter((n) => n.type === 'button' && has(n, 'dqp-choice'))
  assert.deepEqual(
    rowModeButtons.map((n) => n.props['data-value']),
    ['full', 'group', 'pill', 'hidden'],
    'the row-mode segmented control shows all four choices',
  )
  assert.equal(
    rowModeButtons.find((n) => n.props['data-value'] === 'full').props['aria-pressed'],
    true,
    'the active option is pressed',
  )
  rowModeButtons.find((n) => n.props['data-value'] === 'pill').props.onClick()
  const rowModeAfterPill = walk(choiceGroupOf(managerTree(), 'dqp-rowmode'))
    .filter((n) => n.type === 'button' && has(n, 'dqp-choice'))
  assert.equal(
    rowModeAfterPill.find((n) => n.props['data-value'] === 'pill').props['aria-pressed'],
    true,
    'one click on a visible option selects it',
  )
  assert.equal(
    rowModeAfterPill.find((n) => n.props['data-value'] === 'full').props['aria-pressed'],
    false,
    'the previous option drops its pressed state',
  )
  rowModeAfterPill.find((n) => n.props['data-value'] === 'full').props.onClick()
  assert.equal(managerSelect('dqp-rowmode').props.value, 'full', 'the row mode returns to the full row')

  assert.ok(walk(managerTree()).some((n) => has(n, 'dqp-list-foot')), 'the phrases panel has a maintenance strip')
  walk(managerTree()).find((n) => n.type === 'button' && textOf(n).trim() === t('manager.clear')).props.onClick()
  walk(managerTree()).find((n) => n.type === 'button' && textOf(n).trim() === t('manager.clearConfirm')).props.onClick()
  const emptyTree = managerTree()
  assert.ok(walk(emptyTree).some((n) => has(n, 'dqp-empty')), 'an empty list shows the empty state')
  assert.equal(byClass(emptyTree, 'dqp-btn-primary').length, 1, 'the empty state keeps one primary add action')
  assert.ok(
    walk(emptyTree).some((n) => has(n, 'dqp-empty') &&
      walk(n).some((child) => child.type === 'button' && textOf(child).includes(t('manager.add')))),
    'the empty state offers to add the first phrase',
  )
  setPhrases([{ id: 'p0-emoji', label: '表情', text: '🙂', icon: '', hidden: false }])
  const emojiRow = rowsOf(managerTree())[0]
  assert.ok(
    textOf(emojiRow).includes(t('manager.chars').replace('{n}', '1')),
    'the character count uses code points, so one emoji counts as one',
  )

  // Hand the shared state back for the sections that follow.
  setPhrases([
    { id: 'p0-restore-a', label: '继续', text: 'continue', icon: '', hidden: false },
    { id: 'p0-restore-b', label: '发布', text: 'release', icon: '', hidden: false },
  ])
  managerSelect('dqp-rowmode').props.onChange({ target: { value: 'full' } })
  resetFrames()
}

/* ---------------- narrow screens: nothing is shed from the manager ----------------
 * The fake React sandbox cannot apply CSS media queries, so completeness is
 * checked on the render tree (which is what the narrow CSS styles) and the
 * @media (max-width:560px) block is checked to keep every class rule that
 * lays those elements out. Key selectors only — no brittle whole-block string. */

const cssStyleNodes = (tree) => walk(tree).filter((n) => n.type === 'style')
// The page now embeds the dock styles too (live preview); pick the manager one.
const style = cssStyleNodes(render('manager-css', sectionReg.component, { t }))
  .find((n) => n.props?.['data-dqp-style'] === 'manager')
assert.ok(style, 'the manager embeds its own stylesheet')
const managerCss = String(style.children.join(''))
assert.ok(managerCss.includes('.dqp-settings-card{'), 'the manager styles its settings card with .dqp-settings-card')
assert.ok(managerCss.includes('.dqp-field{'), 'the manager styles each setting row with .dqp-field')
for (const selector of [
  '.dqp-sticky{', '.dqp-tabs{', '.dqp-tab{', '.dqp-tab-thumb{', '.dqp-preview-sim{',
  '.dqp-mock-', '.dqp-mock-card{', '.dqp-mock-row{', '.dqp-mock-tools{', '.dqp-preview-stage{',
  '.dqp-settings-bar{', '.dqp-settings-changed{', '.dqp-block{', '.dqp-block-title{',
  '.dqp-field-head{', '.dqp-field-label{', '.dqp-field-control{', '.dqp-info{',
  '.dqp-reset{', '.dqp-help{', '.dqp-help[hidden]{display:none}', '.dqp-help-static{',
  '.dqp-switch{', '.dqp-switch:disabled{cursor:default}', '.dqp-switch-thumb{',
  '.dqp-switch-sm{', '.dqp-more-toggle{', '.dqp-more-title{',
  '.dqp-more-summary{', '.dqp-more-body{', '.dqp-more-body[hidden]{display:none}',
  '.dqp-error{',
]) {
  assert.ok(managerCss.includes(selector), 'the manager CSS defines ' + selector)
}
for (const obsolete of [
  '.dqp-card{', '.dqp-card-', '.dqp-groups{', '.dqp-group-', '.dqp-advanced-',
  '.dqp-field-hint', '.dqp-field-group', '.dqp-settings ',
  '.dqp-switch:disabled{cursor:default;opacity:.45}',
]) {
  assert.ok(!managerCss.includes(obsolete), 'the manager CSS dropped the obsolete ' + obsolete + ' selector')
}
assert.ok(!managerCss.includes('.dqp-group{'), 'the manager stylesheet no longer defines the dock .dqp-group selector')
assert.ok(!managerCss.includes('.dqp-group-'), 'the manager stylesheet no longer defines .dqp-group-* selectors')
const mediaStart = managerCss.indexOf('@media (max-width:560px)')
assert.ok(mediaStart >= 0, 'the manager CSS has a 560px narrow-screen media query')
// Take the text from @media to the stylesheet end: the narrow block is last.
const narrowCss = managerCss.slice(mediaStart)
const cssHas = (fragment, why) =>
  assert.ok(narrowCss.includes(fragment), 'narrow CSS keeps ' + why)
for (const [fragment, why] of [
  ['.dqp-page{padding:8px 0 14px}', 'the tightened page padding'],
  ['.dqp-head{flex-wrap:wrap', 'the wrapping masthead'],
  ['.dqp-desc{overflow-wrap:anywhere}', 'the wrapping description'],
  ['.dqp-tab{height:auto;min-height:36px;padding:4px 8px;font-size:13px;line-height:1.2;white-space:normal;text-align:center;overflow-wrap:anywhere}', 'the wrapping 36px-min tabs'],
  ['.dqp-preview-head{flex-wrap:wrap;gap:6px 8px}', 'the wrapping preview head'],
  ['.dqp-preview-mode{flex:1 1 100%;order:3;text-align:left;white-space:normal;overflow:visible}', 'the readable preview mode summary'],
  ['.dqp-preview-sim{order:2;min-height:32px;margin-left:auto}', 'the 32px simulate-typing switch'],
  ['.dqp-settings-card{border-radius:10px}', 'the rounded narrow settings card'],
  ['.dqp-settings-bar{flex-wrap:wrap;padding:0}', 'the wrapping reset-all bar'],
  ['.dqp-settings-bar .dqp-linkbtn{min-height:36px;padding:0 10px;font-size:12px}', 'the 36px reset-all action'],
  ['.dqp-block-title{padding:10px 12px 3px}', 'the block titles'],
  ['.dqp-field{padding:0 12px}', 'the narrow field padding'],
  ['.dqp-field-head{flex-wrap:wrap;gap:6px 8px;min-height:0;padding:7px 0}', 'the wrapping field head'],
  ['.dqp-field-control{order:3;flex:1 1 100%;justify-content:flex-start}', 'the full-width control line'],
  ['.dqp-reset{order:2;min-height:32px;padding:0 6px;font-size:12px}', 'the 32px per-row reset'],
  ['.dqp-info{width:32px;height:32px}', 'the 32px info toggle'],
  ['.dqp-choices{display:flex;flex:1 1 100%;width:100%;min-width:0}', 'the full-width segmented options'],
  ['.dqp-choice{flex:1 1 auto;height:36px;padding:0 8px;font-size:12px}', 'the 36px choice targets'],
  ['.dqp-field-control .dqp-switch{width:44px;height:26px;padding:3px}', 'the 44px narrow switches'],
  ['.dqp-field-control .dqp-switch-thumb{width:20px;height:20px}', 'the 20px switch thumbs'],
  ['.dqp-more-toggle{min-height:44px;padding:9px 12px;flex-wrap:wrap;gap:4px 8px}', 'the 44px more-group toggle'],
  ['.dqp-more-summary{flex:1 1 100%;text-align:left;white-space:normal;overflow:visible}', 'the readable more-group summary'],
  ['.dqp-btn{height:auto;min-height:36px', 'the 36px section buttons'],
  ['.dqp-section-label{flex:1 1 100%', 'the full-width section label'],
  ['.dqp-section-head .dqp-btn{flex:1 1 auto', 'the two buttons sharing a row'],
  ['.dqp-row-head{flex-wrap:wrap', 'the wrapping phrase card head'],
  ['.dqp-name-wrap{flex:1 1 200px', 'the icon-anchored name row'],
  ['.dqp-field-caption{font-size:11px;line-height:16px}', 'the readable field captions'],
  ['.dqp-label-input{flex:1 1 auto;min-width:0;height:32px;font-size:14px}', 'the name input'],
  ['.dqp-slot{min-width:64px;height:36px;padding:0 10px}', 'the labeled 36px icon slot'],
  ['.dqp-row-actions{margin-left:auto', 'the action row'],
  ['.dqp-icon{width:36px;height:36px}', 'the 36px touch targets'],
  ['.dqp-icon-confirm{width:auto;min-width:36px', 'the 36px confirm target'],
  ['.dqp-textarea{min-height:44px', 'the taller-than-controls textarea'],
  ['.dqp-preview{display:block', 'the wrapping preview'],
  ['white-space:normal;overflow-wrap:anywhere}', 'the unwrapped preview text'],
  ['.dqp-foot,.dqp-star{line-height:17px;overflow-wrap:anywhere}', 'the wrapping footer and star line'],
  ['.dqp-star-link{min-height:36px', 'the 36px star link'],
]) {
  cssHas(fragment, why)
}
assert.ok(!/\bdisplay\s*:\s*none\b/.test(narrowCss), 'no element is hidden by the narrow CSS')
assert.ok(!narrowCss.includes('.dqp-group{'), 'narrow CSS no longer targets the dock .dqp-group class')
assert.ok(managerCss.includes('@media (max-height:560px){.dqp-sticky{position:static}}'), 'short viewports release the sticky head')
assert.ok(managerCss.includes('@media (prefers-reduced-motion:reduce)'), 'reduced motion disables manager transitions')

// Render tree: every field keeps label + info + help + its control, every row
// keeps its name input, actions, textarea, preview and character count.
// Render through a fresh store so this assertion does not depend on prior state.
const narrowTree = renderManagerSettings('narrow-manager')
const nodes = walk(narrowTree)
const classesOf = (node) => String(node.props?.className ?? '').split(/\s+/)
const hasClass = (node, cls) => classesOf(node).includes(cls)
// The live preview intentionally borrows the dock vocabulary, so the
// naming-collision check is scoped to the settings cards themselves.
const settingsCard = nodes.find((node) => hasClass(node, 'dqp-settings-card'))
assert.ok(settingsCard, 'the manager renders one settings card')
const legacyManagerGroupClasses = walk(settingsCard)
  .filter((node) => classesOf(node).some((cls) => cls === 'dqp-group' || cls.indexOf('dqp-group-') === 0))
assert.equal(legacyManagerGroupClasses.length, 0, 'the settings card does not use the dock .dqp-group* classes')
for (const obsolete of ['dqp-card', 'dqp-card-head', 'dqp-card-title', 'dqp-card-body',
  'dqp-groups', 'dqp-advanced-toggle', 'dqp-advanced-body', 'dqp-field-hint']) {
  assert.ok(!nodes.some((node) => hasClass(node, obsolete)), 'the manager tree dropped ' + obsolete)
}

const optionBlocks = nodes.filter((n) => hasClass(n, 'dqp-field'))
assert.equal(optionBlocks.length, 11, 'all eleven setting fields render on a narrow screen')
// Display block, interaction block, then the more group:
// placement, rowMode, density, content, border,
// click, autoHide, manage, collapse, maxCount, overflow.
const settingOrder = ['placement', 'rowMode', 'density', 'content', 'border',
  'click', 'autoHide', 'manage', 'collapse', 'maxCount', 'overflow']
assert.deepEqual(
  optionBlocks.map((block) => block.props['data-setting']),
  settingOrder,
  'setting fields render in display, interaction, then more-group order',
)
const settingsFieldById = Object.fromEntries(optionBlocks.map((block) => [block.props['data-setting'], block]))
const segmentedSettings = [
  ['placement', 'dqp-placement'],
  ['rowMode', 'dqp-rowmode'],
  ['density', 'dqp-density'],
  ['content', 'dqp-content'],
  ['click', 'dqp-click'],
  ['maxCount', 'dqp-maxcount'],
  ['overflow', 'dqp-overflow'],
]
const switchSettings = [
  ['border', 'dqp-border'],
  ['autoHide', 'dqp-autohide'],
  ['manage', 'dqp-manage'],
  ['collapse', 'dqp-collapseentry'],
]
for (const [setting, id] of segmentedSettings) {
  const block = settingsFieldById[setting]
  const group = walk(block).find((n) => hasClass(n, 'dqp-choices') && n.props.id === id)
  assert.ok(group, 'segmented #' + id + ' sits inside its ' + setting + ' field')
  assert.equal(group.props.role, 'group', 'choices #' + id + ' expose a group role')
  assert.equal(group.props['aria-labelledby'], id + '-label', 'choices #' + id + ' point at their label')
  assert.equal(group.props.id, id, 'the segmented control keeps the old id ' + id)
  assert.ok(
    walk(block).some((n) => hasClass(n, 'dqp-field-label') && n.props.id === id + '-label'),
    'choices #' + id + ' keep their label',
  )
  const buttons = walk(group).filter((n) => n.type === 'button' && hasClass(n, 'dqp-choice'))
  assert.ok(buttons.length >= 2, 'choices #' + id + ' offer at least two one-click options')
  assert.equal(
    buttons.filter((n) => n.props['aria-pressed'] === true).length,
    1,
    'choices #' + id + ' mark exactly one option as pressed',
  )
}
for (const [setting, id] of switchSettings) {
  const block = settingsFieldById[setting]
  const sw = switchById(block, id)
  assert.ok(sw, 'switch #' + id + ' sits inside its ' + setting + ' field')
  assert.equal(sw.node.props.role, 'switch', '#' + id + ' exposes the switch role')
  assert.equal(typeof sw.node.props['aria-checked'], 'boolean', '#' + id + ' publishes aria-checked')
  assert.equal(sw.node.props['aria-labelledby'], id + '-label', '#' + id + ' points at its row label')
  assert.ok(
    walk(block).some((n) => hasClass(n, 'dqp-field-label') && n.props.id === id + '-label'),
    'switch #' + id + ' keeps its label',
  )
  assert.ok(
    walk(block).some((n) => n.type === 'span' && hasClass(n, 'dqp-switch-thumb')),
    'switch #' + id + ' keeps its decorative thumb',
  )
}
// Label / info / help wiring is identical across all eleven fields: the help
// text stays in the DOM, hidden until its info button opens it.
const controlIdBySetting = {
  placement: 'dqp-placement',
  rowMode: 'dqp-rowmode',
  density: 'dqp-density',
  content: 'dqp-content',
  border: 'dqp-border',
  click: 'dqp-click',
  autoHide: 'dqp-autohide',
  manage: 'dqp-manage',
  collapse: 'dqp-collapseentry',
  maxCount: 'dqp-maxcount',
  overflow: 'dqp-overflow',
}
for (const setting of settingOrder) {
  const block = settingsFieldById[setting]
  const controlId = controlIdBySetting[setting]
  const label = walk(block).find((n) => hasClass(n, 'dqp-field-label'))
  assert.equal(label?.props.id, controlId + '-label', setting + ' label exposes the expected id')
  assert.ok(textOf(label).trim().length > 0, setting + ' label is non-empty')
  const info = walk(block).find((n) => n.type === 'button' && hasClass(n, 'dqp-info'))
  assert.ok(info, setting + ' has an info toggle')
  assert.equal(info.props['aria-expanded'], false, setting + ' help starts collapsed')
  assert.equal(info.props['aria-controls'], controlId + '-help', setting + ' info button controls its help region')
  assert.equal(
    info.props['aria-label'],
    t('manager.helpShow') + ': ' + textOf(label).trim(),
    setting + ' info button carries the localized label with its setting row name',
  )
  assert.equal(info.props.title, t('manager.helpShow'), setting + ' info button carries the localized tooltip')
  assert.ok(walk(info).some((n) => n.type === 'svg'), setting + ' info button renders the glyph')
  const help = walk(block).find((n) => hasClass(n, 'dqp-help'))
  assert.ok(help, setting + ' keeps its help region mounted')
  assert.equal(help.props.id, controlId + '-help', setting + ' help region id matches aria-controls')
  assert.equal(help.props.hidden, true, setting + ' help region starts hidden')
  assert.ok(textOf(help).trim().length > 0, setting + ' help region carries explanation text')
}

// Three blocks in DOM order: display, interaction, more. The more group is
// collapsed by default and owns exactly its four fields.
const blocks = walk(settingsCard).filter((n) => n.type === 'section' && hasClass(n, 'dqp-block'))
assert.equal(blocks.length, 3, 'the settings card is split into three blocks')
assert.deepEqual(
  blocks.map((block) => {
    const heading = walk(block).find((n) => n.type === 'h3' && hasClass(n, 'dqp-block-title'))
    if (heading) return textOf(heading)
    const moreTitle = walk(block).find((n) => hasClass(n, 'dqp-more-title'))
    return moreTitle ? textOf(moreTitle) : ''
  }),
  [t('manager.groupDisplay'), t('manager.groupCapacity'), t('manager.more')],
  'the three block titles are display, interaction and more',
)
const moreBlock = blocks[2]
assert.deepEqual(
  walk(moreBlock).filter((n) => n.type === 'div' && hasClass(n, 'dqp-field')).map((n) => n.props['data-setting']),
  ['manage', 'collapse', 'maxCount', 'overflow'],
  'the more block keeps the four extra settings',
)
const moreToggleInTree = walk(moreBlock).find((n) => n.type === 'button' && hasClass(n, 'dqp-more-toggle'))
assert.ok(moreToggleInTree, 'the more block has its toggle button')
assert.equal(moreToggleInTree.props['aria-expanded'], false, 'the more toggle starts collapsed')
assert.equal(moreToggleInTree.props['aria-controls'], 'dqp-more-body', 'the more toggle controls its body')
assert.ok(
  textOf(moreToggleInTree).includes(t('manager.more')),
  'the more toggle shows its localized title',
)
const moreSummaryInTree = walk(moreBlock).find((n) => hasClass(n, 'dqp-more-summary'))
assert.ok(moreSummaryInTree, 'the more toggle always shows its summary')
assert.deepEqual(
  textOf(moreSummaryInTree),
  [
    t('manager.moreEntry') + ' ' + t('manager.collapseEntryShow'),
    t('manager.moreFold') + ' ' + t('manager.collapseEntryShow'),
    t('manager.moreMax') + ' ' + t('manager.maxCountAll'),
    t('manager.moreOverflow') + ' ' + t('manager.overflowShed'),
  ].join(' · '),
  'the summary reports the current four values',
)
const moreBodyInTree = walk(settingsCard).find((n) => n.props?.id === 'dqp-more-body')
assert.ok(moreBodyInTree, 'the more body stays mounted')
assert.equal(moreBodyInTree.props.hidden, true, 'the collapsed more body is hidden')
assert.ok(hasClass(moreBodyInTree, 'dqp-more-body'), 'the more body keeps its class')

// Information architecture: tabs and the live preview come before the panels;
// the preview only mounts while settings is the active tab.
const tabsIndex = nodes.findIndex((n) => hasClass(n, 'dqp-tabs'))
const previewIndex = nodes.findIndex((n) => hasClass(n, 'dqp-preview-card'))
const phrasesIndex = nodes.findIndex((n) => n.type === 'h3' && textOf(n) === t('manager.phrases'))
const addIndex = nodes.findIndex((n) => n.type === 'button' && textOf(n).trim() === '+ ' + t('manager.add'))
const settingsIndex = nodes.findIndex((n) => hasClass(n, 'dqp-settings-card'))
assert.ok(tabsIndex >= 0 && tabsIndex < previewIndex, 'the tabs sit above the live preview')
assert.ok(previewIndex >= 0 && previewIndex < phrasesIndex, 'the preview sits in the sticky head above the panels')
assert.ok(phrasesIndex < addIndex, 'the phrase section title stays above its add button')
assert.ok(addIndex < settingsIndex, 'the phrase panel precedes the settings card')

const narrowRows = rowsOf(narrowTree)
assert.ok(narrowRows.length >= 2, 'phrase cards render on a narrow screen')
for (const [i, row] of narrowRows.entries()) {
  const rowNodes = walk(row)
  assert.ok(
    rowNodes.some((n) => n.type === 'input' && hasClass(n, 'dqp-label-input')),
    'narrow phrase card ' + i + ' keeps its name input',
  )
  assert.deepEqual(
    rowNodes.filter((n) => hasClass(n, 'dqp-field-caption')).map((n) => textOf(n)),
    [t('manager.label'), t('manager.text')],
    'narrow phrase card ' + i + ' labels the name and sent-text fields',
  )
  const slotButton = rowNodes.find((n) => n.type === 'button' && hasClass(n, 'dqp-slot'))
  assert.ok(slotButton, 'narrow phrase card ' + i + ' keeps its icon slot button')
  assert.ok(textOf(slotButton).includes(t('manager.iconShort')), 'the icon slot names its purpose')
  for (const cls of ['dqp-eye', 'dqp-icon']) {
    assert.ok(
      rowNodes.filter((n) => n.type === 'button' && hasClass(n, cls)).length >= 1,
      'narrow phrase card ' + i + ' keeps its visibility toggle / move / delete buttons (' + cls + ')',
    )
  }
  // Seven actions: eye, pin, up, down, copy, transfer, delete (the danger
  // class marks delete).
  assert.equal(
    rowNodes.filter((n) => n.type === 'button' && hasClass(n, 'dqp-icon')).length,
    7,
    'narrow phrase card ' + i + ' keeps all seven action buttons',
  )
  assert.equal(
    rowNodes.filter((n) => n.type === 'button' && hasClass(n, 'dqp-icon-danger')).length,
    1,
    'narrow phrase card ' + i + ' keeps the delete button',
  )
  assert.ok(
    rowNodes.some((n) => n.type === 'textarea' && hasClass(n, 'dqp-textarea')),
    'narrow phrase card ' + i + ' keeps its textarea',
  )
  assert.ok(
    rowNodes.some((n) => hasClass(n, 'dqp-preview')),
    'narrow phrase card ' + i + ' keeps its preview',
  )
  assert.ok(
    textOf(row).includes(t('manager.chars').replace('{n}', String(stored()[i].text.length))),
    'narrow phrase card ' + i + ' keeps its character count',
  )
}

assert.ok(
  nodes.some((n) => hasClass(n, 'dqp-badge') && textOf(n).includes(String(narrowRows.length))),
  'the header count badge is present on a narrow screen',
)
assert.ok(
  nodes.some((n) => hasClass(n, 'dqp-section-title') && textOf(n) === t('manager.phrases')),
  'the section title is present on a narrow screen',
)
assert.ok(
  nodes.some((n) => n.type === 'button' && textOf(n).trim() === t('manager.reset')),
  'the restore-defaults button is present on a narrow screen',
)
assert.ok(
  nodes.some((n) => n.type === 'button' && textOf(n).trim() === '+ ' + t('manager.add')),
  'the add-phrase button is present on a narrow screen',
)
assert.ok(
  nodes.some((n) => hasClass(n, 'dqp-foot') && textOf(n).includes(t('manager.savedHint'))),
  'the saved-hint footer is present on a narrow screen',
)
assert.ok(
  !nodes.some((n) => hasClass(n, 'dqp-foot') && textOf(n).includes(t('manager.tip'))),
  'the footer no longer renders manager.tip',
)
assert.ok(
  nodes.some((n) => hasClass(n, 'dqp-star') && textOf(n).includes(t('manager.starHint'))),
  'the star hint is present on a narrow screen',
)
assert.ok(
  nodes.some((n) => n.type === 'a' && hasClass(n, 'dqp-star-link') && textOf(n).includes(t('manager.starLink'))),
  'the star link is present on a narrow screen',
)

/* realtime regression: hook count must stay constant across hide/show + placement moves. */
widthFit.reset()
dom.rowWidth = 1000
placementPicker = selectById(render('manager', sectionReg.component, { t }), 'dqp-placement')
placementPicker.props.onChange({ target: { value: 'composer-dock' } })
rowModeSelect().props.onChange({ target: { value: 'full' } })

render('dock-live', dockReg.component, dockProps)
const visibleHooks = hookCounts.get('dock-live')
assert.ok(visibleHooks > 0, 'the visible row consumes hooks')

rowModeSelect().props.onChange({ target: { value: 'hidden' } })
assert.equal(render('dock-live', dockReg.component, dockProps), null, 'hidden row renders nothing')
assert.equal(hookCounts.get('dock-live'), visibleHooks, 'hiding the row keeps the hook count unchanged')

rowModeSelect().props.onChange({ target: { value: 'full' } })
render('dock-live', dockReg.component, dockProps)
assert.equal(hookCounts.get('dock-live'), visibleHooks, 'unhiding restores the same hook count')

placementPicker = selectById(render('manager', sectionReg.component, { t }), 'dqp-placement')
placementPicker.props.onChange({ target: { value: 'input-dock' } })
assert.equal(render('dock-live', dockReg.component, dockProps), null, 'the old slot renders nothing after a move')
assert.equal(hookCounts.get('dock-live'), visibleHooks, 'moving slots keeps the hook count unchanged')

placementPicker = selectById(render('manager', sectionReg.component, { t }), 'dqp-placement')
placementPicker.props.onChange({ target: { value: 'composer-dock' } })

/* adding one phrase must show up on the very next render of the mounted row */
const beforeAdd = byClass(render('dock-live', dockReg.component, dockProps), 'dqp-chip').length
const growList = stored().concat([{ id: 'live-new', label: '新短语', text: 'live-text', icon: '', hidden: false }])
setPhrases(growList)
const afterAdd = byClass(render('dock-live', dockReg.component, dockProps), 'dqp-chip')
assert.equal(afterAdd.length, beforeAdd + 1, 'a newly added phrase appears on the next render')
assert.ok(afterAdd.some((c) => c.props['data-dqp-phrase-id'] === 'live-new'), 'the new phrase has its own chip')
setPhrases(originalList)

/* ---------------- global / project phrase scopes ---------------- */

{
  const PROJECTS_KEY = 'dsh.quick-phrases.projects.v1'
  const projectsRaw = () => localStorage.getItem(PROJECTS_KEY)
  const projectsStored = () => {
    const raw = projectsRaw()
    return raw === null ? {} : JSON.parse(raw)
  }
  const setProjectsRaw = (raw) => {
    if (raw === null) localStorage.removeItem(PROJECTS_KEY)
    else localStorage.setItem(PROJECTS_KEY, raw)
    for (const fn of storageListeners) fn({ key: PROJECTS_KEY })
  }
  const setProjects = (value) => setProjectsRaw(JSON.stringify(value))

  const globalRows = [
    { id: 'sg1', label: '全局一', text: 'global-one', icon: '', hidden: false, pinned: false },
    { id: 'sg2', label: '全局二', text: 'global-two', icon: '', hidden: false, pinned: false },
  ]
  const projectFixtures = {
    '/repo/alpha': [
      { id: 'sa1', label: 'Alpha 一', text: 'alpha-one', icon: '', hidden: false, pinned: false },
      { id: 'sa2', label: 'Alpha 二', text: 'alpha-two', icon: '', hidden: false, pinned: false },
    ],
    '/repo/beta': [
      { id: 'sb1', label: 'Beta 一', text: 'beta-one', icon: '', hidden: false, pinned: false },
    ],
    '/repo/from-workspace': [
      { id: 'sw1', label: 'Workspace 一', text: 'workspace-one', icon: '', hidden: false, pinned: false },
    ],
    '/': [
      { id: 'sr1', label: 'Root 一', text: 'root-one', icon: '', hidden: false, pinned: false },
    ],
    'C:\\': [
      { id: 'sd1', label: 'Drive 一', text: 'drive-one', icon: '', hidden: false, pinned: false },
    ],
  }
  const sessionsFixture = {
    byId: {
      's-alpha': { id: 's-alpha', cwd: '/repo/alpha/' },
      's-beta': { id: 's-beta', cwd: '/repo/beta' },
      's-ws': { id: 's-ws', cwd: '   ' },
      's-ws2': { id: 's-ws2' },
      's-root': { id: 's-root', cwd: '/' },
      's-drive': { id: 's-drive', cwd: 'C:\\' },
    },
  }
  const workspacesFixture = {
    items: [
      { id: 'w-alpha', title: ' Alpha Workspace ', path: '/ignored/path', sessionIds: ['s-alpha'] },
      { id: 'w-beta', title: '', path: '/repo/beta/', sessionIds: ['s-beta'] },
      { id: 'w-fallback', title: ' Fallback Title ', path: '/repo/from-workspace/', sessionIds: ['s-ws'] },
      { id: 'w-fallback-empty', title: '   ', path: '/repo/from-workspace/', sessionIds: ['s-ws2'] },
      { id: 'w-root', title: '', path: '/', sessionIds: ['s-root'] },
      { id: 'w-drive', title: '', path: 'C:\\', sessionIds: ['s-drive'] },
    ],
  }

  const phraseIds = (tree) => byClass(tree, 'dqp-chip')
    .filter((node) => node.props && node.props['data-dqp-phrase-id'] !== undefined)
    .map((node) => node.props['data-dqp-phrase-id'])
  const chipLabels = (tree) => byClass(tree, 'dqp-chip')
    .filter((node) => node.props && node.props['data-dqp-phrase-id'] !== undefined)
    .map((node) => textOf(node))
  const rowLabels = (tree) => rowsOf(tree).map((row) => {
    const input = walk(row).find((node) => node.type === 'input' && String(node.props?.className ?? '').split(/\s+/).includes('dqp-label-input'))
    return input ? input.props.value : null
  })
  const scopeButton = (tree, id) => walk(tree).find((node) => node.type === 'button' && node.props?.id === id)
  const scopeLabelOf = (tree) => walk(tree).find((node) => node.type === 'label' && node.props?.id === 'dqp-scope-label')
  const sectionCountOf = (tree) => {
    const head = walk(tree).find((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-section-label'))
    const badge = walk(head).find((node) => node.type === 'span' && String(node.props?.className ?? '').split(/\s+/).includes('dqp-badge'))
    return textOf(badge)
  }
  const chipsPropsFor = (sessionId, extra = {}) => {
    const writes = []
    const submitted = []
    const props = {
      t,
      sessionId,
      useSessions: (sel) => sel(extra.sessionsState ?? sessionsFixture),
      useWorkspaces: (sel) => sel(extra.workspacesState ?? workspacesFixture),
      useProjection: (key, selector) => {
        const value = typeof extra.projection === 'function' ? extra.projection(key) : extra.projection
        return typeof selector === 'function' ? selector(value) : value
      },
      inputActions: {
        setDraft: (text) => writes.push(text),
        submit: () => submitted.push(true),
        captureInsertion: () => ({ rev: 0 }),
        insertText: () => false,
      },
      openManager: extra.openManager ?? (() => false),
    }
    return { props, writes, submitted }
  }

  widthFit.reset()
  dom.rowWidth = 1000
  dom.childWidths = {}
  resetFrames()
  setPhrases(globalRows)
  setProjects(projectFixtures)
  unmountAll()
  assert.equal(storageListeners.size, 0, 'all earlier mounted storage listeners are cleaned')

  const setupManager = render('scope-setup-manager', sectionReg.component, { t })
  selectById(setupManager, 'dqp-placement').props.onChange({ target: { value: 'composer-dock' } })
  selectById(setupManager, 'dqp-rowmode').props.onChange({ target: { value: 'full' } })
  selectById(setupManager, 'dqp-content').props.onChange({ target: { value: 'text' } })

  // (a) no project: only global phrases, and clicking still writes their text.
  const globalOnlyTree = render('scope-global-only', dockReg.component, dockProps)
  assert.deepEqual(phraseIds(globalOnlyTree), ['sg1', 'sg2'], 'no project session renders only global phrases')
  assert.deepEqual(chipLabels(globalOnlyTree), ['全局一', '全局二'], 'global labels stay in their stored order')
  const globalWrites = []
  const globalSubmits = []
  const globalClickProps = {
    ...dockProps,
    inputActions: {
      ...dockProps.inputActions,
      setDraft: (text) => globalWrites.push(text),
      submit: () => globalSubmits.push(true),
    },
  }
  const globalClickTree = render('scope-global-click', dockReg.component, globalClickProps)
  byClass(globalClickTree, 'dqp-chip').filter((c) => c.props['data-dqp-phrase-id'] === 'sg1')[0].props.onClick()
  assert.deepEqual(globalWrites, ['global-one'], 'global chip click still writes the sent text')
  assert.equal(globalSubmits.length, 1, 'global chip click still sends when the composer is empty')

  // (b) project session: project phrases first, then global; other projects absent.
  const alpha = chipsPropsFor('s-alpha')
  const alphaTree = render('scope-alpha-render', dockReg.component, alpha.props)
  assert.deepEqual(phraseIds(alphaTree), ['sa1', 'sa2', 'sg1', 'sg2'], 'project phrases precede global phrases')
  assert.deepEqual(chipLabels(alphaTree), ['Alpha 一', 'Alpha 二', '全局一', '全局二'], 'merged labels keep project-then-global order')
  assert.ok(!phraseIds(alphaTree).includes('sb1'), 'another project phrase does not appear')
  byClass(alphaTree, 'dqp-chip').filter((c) => c.props['data-dqp-phrase-id'] === 'sa1')[0].props.onClick()
  assert.deepEqual(alpha.writes, ['alpha-one'], 'project chip click uses its own sent text')
  assert.equal(alpha.submitted.length, 1, 'project chip click sends when the composer is empty')
  const slashProps = chipsPropsFor('s-alpha', {
    sessionsState: { byId: { 's-alpha': { id: 's-alpha', cwd: '  /repo/alpha///  ' } } },
  })
  assert.deepEqual(
    phraseIds(render('scope-alpha-trailing', dockReg.component, slashProps.props)),
    ['sa1', 'sa2', 'sg1', 'sg2'],
    'trimmed path and trailing separators resolve to the same project key',
  )
  const projectedProps = chipsPropsFor('s-alpha', { projection: '/repo/beta/' })
  assert.deepEqual(
    phraseIds(render('scope-alpha-projected', dockReg.component, projectedProps.props)),
    ['sb1', 'sg1', 'sg2'],
    'the session working-directory projection overrides the original cwd',
  )
  const listedProjectionProps = chipsPropsFor('s-alpha', {
    sessionsState: {
      byId: {
        's-alpha': {
          id: 's-alpha',
          cwd: '/repo/alpha',
          projectionValues: { workingDirectory: '/repo/beta' },
        },
      },
    },
  })
  assert.deepEqual(
    phraseIds(render('scope-alpha-listed-projection', dockReg.component, listedProjectionProps.props)),
    ['sb1', 'sg1', 'sg2'],
    'a listed working-directory projection wins when no useProjection hook is present',
  )
  const moved = { dir: '/repo/alpha' }
  const movedProps = chipsPropsFor('s-alpha', { projection: (key) => (key === 'workingDirectory' ? moved.dir : undefined) })
  assert.deepEqual(
    phraseIds(render('scope-alpha-project-switch', dockReg.component, movedProps.props)),
    ['sa1', 'sa2', 'sg1', 'sg2'],
    'the row starts on the session original project',
  )
  moved.dir = '/repo/beta'
  assert.deepEqual(
    phraseIds(render('scope-alpha-project-switch', dockReg.component, movedProps.props)),
    ['sb1', 'sg1', 'sg2'],
    'moving the same session to another project updates the phrase row',
  )

  // Merged list still applies the existing hidden + empty-text filters.
  setProjects({
    '/repo/alpha': [
      { id: 'sh1', label: '隐藏', text: 'hidden-one', icon: '', hidden: true },
      { id: 'se1', label: '空文本', text: '   ', icon: '', hidden: false },
      { id: 'sa1', label: 'Alpha 一', text: 'alpha-one', icon: '', hidden: false },
    ],
  })
  assert.deepEqual(
    phraseIds(render('scope-filter-alpha', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sa1', 'sg1', 'sg2'],
    'hidden and empty-text phrases are filtered after merging scopes',
  )
  setProjects(projectFixtures)

  // Identical options across scopes collapse into one chip on display:
  // same label, sent text and icon is the same option even though copying
  // minted a new id. The project chip survives (its id stays) and the global
  // copy is not rendered as a second choice.
  setPhrases([
    { id: 'sg-dup', label: 'Alpha 一', text: 'alpha-one', icon: '', hidden: false, pinned: false },
    globalRows[1],
  ])
  const dedupeTree = render('scope-dedupe-identical', dockReg.component, chipsPropsFor('s-alpha').props)
  assert.deepEqual(
    phraseIds(dedupeTree),
    ['sa1', 'sa2', 'sg2'],
    'a global phrase identical to a project phrase collapses into the project chip',
  )
  assert.deepEqual(
    chipLabels(dedupeTree),
    ['Alpha 一', 'Alpha 二', '全局二'],
    'the collapsed row keeps one caption per option',
  )

  // Any content difference keeps both: caption, sent text and icon all
  // identify the option, while pin state is not part of the identity.
  setPhrases([
    { id: 'sg-label', label: 'Alpha 一改', text: 'alpha-one', icon: '', hidden: false, pinned: false },
    { id: 'sg-text', label: 'Alpha 一', text: 'alpha-other', icon: '', hidden: false, pinned: false },
    { id: 'sg-icon', label: 'Alpha 一', text: 'alpha-one', icon: 'rocket', hidden: false, pinned: false },
    globalRows[1],
  ])
  assert.deepEqual(
    phraseIds(render('scope-dedupe-different', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sa1', 'sa2', 'sg-label', 'sg-text', 'sg-icon', 'sg2'],
    'phrases differing in label, text or icon are not merged',
  )

  // Visibility filtering happens before duplicate merging: a hidden project
  // copy must not suppress the visible global one, and a visible project copy
  // keeps showing when the global twin is hidden.
  setProjects({
    '/repo/alpha': [
      { id: 'sa-hidden', label: '同', text: 'same', icon: '', hidden: true },
      { id: 'sa-empty', label: '空', text: '   ', icon: '', hidden: false },
    ],
  })
  setPhrases([
    { id: 'sg-same', label: '同', text: 'same', icon: '', hidden: false, pinned: false },
  ])
  assert.deepEqual(
    phraseIds(render('scope-dedupe-hidden-project', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sg-same'],
    'a hidden or empty project duplicate never suppresses the visible global phrase',
  )
  setProjects({
    '/repo/alpha': [
      { id: 'sa-same', label: '同', text: 'same', icon: '', hidden: false },
    ],
  })
  setPhrases([
    { id: 'sg-hidden', label: '同', text: 'same', icon: '', hidden: true, pinned: false },
  ])
  assert.deepEqual(
    phraseIds(render('scope-dedupe-hidden-global', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sa-same'],
    'a hidden global duplicate does not hide the visible project phrase',
  )

  // Project-first mode still decides fallback on the raw project list: a
  // project whose phrases are all hidden/empty shows nothing instead of
  // falling back to global. The canonical duplicate filter relaxes nothing here.
  localStorage.setItem('dsh.quick-phrases.project-modes.v1', JSON.stringify({ '/repo/alpha': 'project' }))
  for (const fn of storageListeners) fn({ key: 'dsh.quick-phrases.project-modes.v1' })
  setProjects({
    '/repo/alpha': [
      { id: 'sa-hidden', label: '隐藏', text: 'hidden-one', icon: '', hidden: true },
      { id: 'sa-empty', label: '空', text: '   ', icon: '', hidden: false },
    ],
  })
  setPhrases([
    { id: 'sg-visible', label: '全局', text: 'global-one', icon: '', hidden: false, pinned: false },
  ])
  assert.deepEqual(
    phraseIds(render('scope-project-hidden-only', dockReg.component, chipsPropsFor('s-alpha').props)),
    [],
    'project-first mode with only hidden/empty project phrases does not fall back to global',
  )
  localStorage.removeItem('dsh.quick-phrases.project-modes.v1')
  for (const fn of storageListeners) fn({ key: 'dsh.quick-phrases.project-modes.v1' })

  // A duplicate global phrase that is pinned keeps the merged chip pinned, so
  // the cap does not drop it (and the preview applies the same rule later).
  setProjects({
    '/repo/alpha': [
      { id: 'sp2', label: '占位二', text: 'p2', icon: '', hidden: false, pinned: false },
      { id: 'sp3', label: '占位三', text: 'p3', icon: '', hidden: false, pinned: false },
      { id: 'sp4', label: '占位四', text: 'p4', icon: '', hidden: false, pinned: false },
      { id: 'sa1', label: 'Alpha 一', text: 'alpha-one', icon: '', hidden: false, pinned: false },
    ],
  })
  setPhrases([
    { id: 'sg-dup-pinned', label: 'Alpha 一', text: 'alpha-one', icon: '', hidden: false, pinned: true },
    { id: 'sg-tail', label: '全局尾', text: 'global-tail', icon: '', hidden: false, pinned: false },
  ])
  selectById(render('scope-dedupe-maxcount', sectionReg.component, { t }), 'dqp-maxcount')
    .props.onChange({ target: { value: '3' } })
  const pinnedDedupeTree = render('scope-dedupe-pinned', dockReg.component, chipsPropsFor('s-alpha').props)
  assert.deepEqual(
    phraseIds(pinnedDedupeTree),
    ['sp2', 'sp3', 'sa1'],
    'the merged project chip inherits pinned from the duplicate global copy',
  )
  selectById(render('scope-dedupe-maxcount-reset', sectionReg.component, { t }), 'dqp-maxcount')
    .props.onChange({ target: { value: 'all' } })
  setPhrases(globalRows)
  setProjects(projectFixtures)

  // (d) isolation across projects, cwd/workspace fallback, path keys, storage events.
  const beta = chipsPropsFor('s-beta')
  const betaTree = render('scope-beta-render', dockReg.component, beta.props)
  assert.deepEqual(phraseIds(betaTree), ['sb1', 'sg1', 'sg2'], 'the second project renders its own phrase list')
  assert.ok(!phraseIds(betaTree).includes('sa1'), 'the first project phrase stays isolated from the second')
  assert.deepEqual(
    phraseIds(render('scope-ws-render', dockReg.component, chipsPropsFor('s-ws').props)),
    ['sw1', 'sg1', 'sg2'],
    'missing cwd falls back to the workspace path that lists the session',
  )
  assert.deepEqual(
    phraseIds(render('scope-root-render', dockReg.component, chipsPropsFor('s-root').props)),
    ['sr1', 'sg1', 'sg2'],
    'root path key is preserved',
  )
  assert.deepEqual(
    phraseIds(render('scope-drive-render', dockReg.component, chipsPropsFor('s-drive').props)),
    ['sd1', 'sg1', 'sg2'],
    'Windows drive root key is preserved',
  )

  const eventName = 'scope-storage-events'
  const eventProps = chipsPropsFor('s-alpha')
  unmountAll()
  assert.equal(storageListeners.size, 0, 'only the storage-event component remains mounted')
  assert.equal(focusListeners.size, 0, 'focus listeners are cleaned with unmountAll')
  assert.deepEqual(
    phraseIds(render(eventName, dockReg.component, eventProps.props)),
    ['sa1', 'sa2', 'sg1', 'sg2'],
  )
  const eventStorageListeners = storageListeners.size
  render(eventName, dockReg.component, eventProps.props)
  assert.equal(storageListeners.size, eventStorageListeners, 're-rendering the mounted row does not duplicate listeners')
  assert.ok(eventStorageListeners > 0, 'the mounted row owns the only storage listeners')
  const externalGlobals = [{ ...globalRows[0], label: '全局一改' }, globalRows[1]]
  setPhrases(externalGlobals)
  assert.deepEqual(
    chipLabels(render(eventName, dockReg.component, eventProps.props)),
    ['Alpha 一', 'Alpha 二', '全局一改', '全局二'],
    'a global storage event refreshes the mounted row',
  )
  setProjects({
    ...projectFixtures,
    '/repo/alpha': [{ id: 'sa9', label: 'Alpha 新', text: 'alpha-new', icon: '', hidden: false }],
  })
  assert.deepEqual(
    phraseIds(render(eventName, dockReg.component, eventProps.props)),
    ['sa9', 'sg1', 'sg2'],
    'a project storage event refreshes the mounted row',
  )
  setPhrases(globalRows)
  setProjects(projectFixtures)

  // (c) manager project CRUD through the gear-recorded session project.
  let gearOpened = 0
  const gearProps = chipsPropsFor('s-alpha', {
    openManager: () => {
      gearOpened += 1
      return true
    },
  }).props
  const gearTree = render('scope-gear-alpha', dockReg.component, gearProps)
  byClass(gearTree, 'dqp-chip-manage')[0].props.onClick()
  assert.equal(gearOpened, 1, 'the gear opens the manager')

  let am = render('scope-manager-alpha', sectionReg.component, { t })
  assert.equal(scopeButton(am, 'dqp-scope-global').props['aria-selected'], true, 'global scope is the default tab')
  assert.equal(scopeButton(am, 'dqp-scope-project').props.disabled, false, 'project tab is enabled after a project session was recorded')
  assert.ok(textOf(scopeLabelOf(am)).includes('Alpha Workspace'), 'scope label shows the trimmed workspace title')
  assert.deepEqual(rowLabels(am), ['全局一', '全局二'], 'global tab lists only global phrases')
  scopeButton(am, 'dqp-scope-project').props.onClick()
  am = render('scope-manager-alpha', sectionReg.component, { t })
  assert.equal(scopeButton(am, 'dqp-scope-project').props['aria-selected'], true)
  assert.deepEqual(rowLabels(am), ['Alpha 一', 'Alpha 二'], 'project tab lists only the current project phrases')
  assert.equal(sectionCountOf(am), t('manager.count').replace('{n}', '2'), 'count badge follows the selected scope')
  assert.ok(!rowLabels(am).includes('全局一'), 'global phrases do not leak into the project tab')

  const globalBefore = JSON.stringify(stored())
  const betaBefore = JSON.stringify(projectsStored()['/repo/beta'])
  click(am, 'dqp-btn-primary')
  am = render('scope-manager-alpha', sectionReg.component, { t })
  assert.equal(projectsStored()['/repo/alpha'].length, 3, 'add appends to the selected project only')
  assert.equal(JSON.stringify(stored()), globalBefore, 'project add leaves global v1 untouched')
  assert.equal(JSON.stringify(projectsStored()['/repo/beta']), betaBefore, 'project add leaves other projects untouched')

  const addedLabelInput = walk(rowsOf(am)[2]).find((node) => node.type === 'input' && String(node.props?.className ?? '').includes('dqp-label-input'))
  addedLabelInput.props.onChange({ target: { value: '项目新短语' } })
  am = render('scope-manager-alpha', sectionReg.component, { t })
  walk(rowsOf(am)[2]).find((node) => node.type === 'textarea').props.onChange({ target: { value: 'project-new-text' } })
  assert.equal(projectsStored()['/repo/alpha'][2].label, '项目新短语', 'project label edit persists to that project')
  assert.equal(projectsStored()['/repo/alpha'][2].text, 'project-new-text', 'project text edit persists to that project')
  assert.equal(JSON.stringify(stored()), globalBefore, 'project edits leave global v1 untouched')

  am = render('scope-manager-alpha', sectionReg.component, { t })
  walk(rowsOf(am)[2]).find((node) => node.type === 'button' && String(node.props?.className ?? '').includes('dqp-slot')).props.onClick()
  am = render('scope-manager-alpha', sectionReg.component, { t })
  const iconPop = walk(am).find((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop'))
  assert.ok(iconPop, 'the icon picker opens on the project card')
  walk(iconPop).find((node) => node.type === 'button' && node.props?.['data-icon'] === 'deploy').props.onClick()
  assert.equal(projectsStored()['/repo/alpha'][2].icon, 'deploy', 'project icon edit persists to that project')
  assert.equal(JSON.stringify(stored()), globalBefore, 'project icon edit leaves global v1 untouched')

  am = render('scope-manager-alpha', sectionReg.component, { t })
  click(rowsOf(am)[2], 'dqp-eye')
  assert.equal(projectsStored()['/repo/alpha'][2].hidden, true, 'project hide persists to that project')
  assert.deepEqual(
    phraseIds(render('scope-alpha-hidden-project', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sa1', 'sa2', 'sg1', 'sg2'],
    'a hidden project phrase leaves the dock row',
  )
  am = render('scope-manager-alpha', sectionReg.component, { t })
  click(rowsOf(am)[2], 'dqp-eye')
  assert.equal(projectsStored()['/repo/alpha'][2].hidden, false, 'project unhide persists to that project')
  assert.equal(JSON.stringify(stored()), globalBefore)

  am = render('scope-manager-alpha', sectionReg.component, { t })
  const moveUp = walk(rowsOf(am)[2]).find((node) => node.type === 'button' && String(node.props?.className ?? '').split(/\s+/).includes('dqp-move-up'))
  moveUp.props.onClick()
  assert.deepEqual(projectsStored()['/repo/alpha'].map((p) => p.label), ['Alpha 一', '项目新短语', 'Alpha 二'], 'move up reorders only the project list')
  assert.equal(JSON.stringify(stored()), globalBefore)

  am = render('scope-manager-alpha', sectionReg.component, { t })
  const dragRows = rowsOf(am)
  const gripButton = walk(dragRows[2]).find((node) => node.type === 'button' && String(node.props?.className ?? '').trim() === 'dqp-grip')
  gripButton.props.onDragStart({ dataTransfer: { setData() {}, effectAllowed: '' } })
  dragRows[0].props.onDrop({ preventDefault() {} })
  assert.deepEqual(projectsStored()['/repo/alpha'].map((p) => p.label), ['Alpha 二', 'Alpha 一', '项目新短语'], 'drag reorders only the project list')
  assert.equal(JSON.stringify(stored()), globalBefore)

  am = render('scope-manager-alpha', sectionReg.component, { t })
  click(rowsOf(am)[2], 'dqp-icon-danger')
  am = render('scope-manager-alpha', sectionReg.component, { t })
  const armedProjectDelete = walk(rowsOf(am)[2]).find((node) => node.type === 'button' && String(node.props?.className ?? '').includes('dqp-icon-danger'))
  assert.equal(textOf(armedProjectDelete).trim(), t('manager.deleteShort'), 'project delete uses the same two-step card UI')
  armedProjectDelete.props.onClick()
  assert.equal(projectsStored()['/repo/alpha'].length, 2, 'project delete removes only that project phrase')
  assert.equal(JSON.stringify(stored()), globalBefore, 'project delete leaves global v1 untouched')
  assert.equal(JSON.stringify(projectsStored()['/repo/beta']), betaBefore, 'project delete leaves other projects untouched')
  setProjects(projectFixtures)

  // (e) manager with no project record: project tab disabled with a hint; global still works.
  render('scope-clear-active', dockReg.component, dockProps)
  let npm = render('scope-manager-noproject', sectionReg.component, { t })
  assert.equal(scopeButton(npm, 'dqp-scope-global').props['aria-selected'], true)
  assert.equal(scopeButton(npm, 'dqp-scope-project').props.disabled, true, 'project tab is disabled without a project record')
  assert.ok(textOf(scopeLabelOf(npm)).includes(t('manager.scopeHint')), 'the no-project hint is shown')
  assert.deepEqual(rowLabels(npm), ['全局一', '全局二'], 'global tab works normally without a project')
  scopeButton(npm, 'dqp-scope-project').props.onClick()
  npm = render('scope-manager-noproject', sectionReg.component, { t })
  assert.equal(scopeButton(npm, 'dqp-scope-global').props['aria-selected'], true, 'clicking the disabled project tab keeps global selected')

  // Project label display-name fallbacks: basename when title is empty, title when trimmed non-empty.
  render('scope-record-ws2', dockReg.component, chipsPropsFor('s-ws2').props)
  assert.equal(
    textOf(scopeLabelOf(render('scope-manager-ws2', sectionReg.component, { t }))),
    t('manager.scopeProjectName').replace('{name}', 'from-workspace'),
    'an empty workspace title falls back to the path basename',
  )
  render('scope-record-ws', dockReg.component, chipsPropsFor('s-ws').props)
  assert.equal(
    textOf(scopeLabelOf(render('scope-manager-ws', sectionReg.component, { t }))),
    t('manager.scopeProjectName').replace('{name}', 'Fallback Title'),
    'a non-empty workspace title wins over the basename',
  )

  // With a project: switch tabs, independent add operations, and state clearing.
  render('scope-record-alpha-again', dockReg.component, chipsPropsFor('s-alpha').props)
  let wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.equal(scopeButton(wpm, 'dqp-scope-project').props.disabled, false)
  assert.equal(scopeButton(wpm, 'dqp-scope-project').props['aria-selected'], false, 'global stays selected until switched')
  scopeButton(wpm, 'dqp-scope-project').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.equal(scopeButton(wpm, 'dqp-scope-project').props['aria-selected'], true, 'project tab can be selected with a project')
  assert.deepEqual(rowLabels(wpm), ['Alpha 一', 'Alpha 二'])

  const globalBeforeProjectAdd = JSON.stringify(stored())
  click(wpm, 'dqp-btn-primary')
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.equal(projectsStored()['/repo/alpha'].length, 3, 'project add lands in the project store')
  assert.equal(JSON.stringify(stored()), globalBeforeProjectAdd, 'project add leaves global v1 untouched')

  const projectsBeforeGlobalAdd = JSON.stringify(projectsStored())
  scopeButton(wpm, 'dqp-scope-global').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.equal(scopeButton(wpm, 'dqp-scope-global').props['aria-selected'], true)
  assert.deepEqual(rowLabels(wpm), ['全局一', '全局二'])
  click(wpm, 'dqp-btn-primary')
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.equal(stored().length, 3, 'global add lands in v1')
  assert.equal(JSON.stringify(projectsStored()), projectsBeforeGlobalAdd, 'global add leaves project storage untouched')

  // Pending clear confirmation is dropped when the tab changes.
  buttonByText(wpm, t('manager.clear')).props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(buttonByText(wpm, t('manager.clearConfirm')), 'clear arms its confirmation')
  scopeButton(wpm, 'dqp-scope-project').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(
    !walk(wpm).some((node) => node.type === 'button' && textOf(node).trim() === t('manager.clearConfirm')),
    'switching tabs clears the pending clear confirmation',
  )
  scopeButton(wpm, 'dqp-scope-global').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(buttonByText(wpm, t('manager.clear')), 'clear is unarmed after switching back')

  // Pending delete state is dropped when the tab changes.
  const globalDeleteBtn = walk(rowsOf(wpm)[0]).find((node) => node.type === 'button' && String(node.props?.className ?? '').includes('dqp-icon-danger'))
  globalDeleteBtn.props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  const armedGlobalDelete = walk(rowsOf(wpm)[0]).find((node) => node.type === 'button' && String(node.props?.className ?? '').includes('dqp-icon-danger'))
  assert.equal(textOf(armedGlobalDelete).trim(), t('manager.deleteShort'), 'delete arms on the first click')
  scopeButton(wpm, 'dqp-scope-project').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(
    !walk(wpm).some((node) => node.type === 'button' && textOf(node).trim() === t('manager.deleteShort')),
    'switching tabs clears pending delete',
  )
  scopeButton(wpm, 'dqp-scope-global').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  const unarmedDelete = walk(rowsOf(wpm)[0]).find((node) => node.type === 'button' && String(node.props?.className ?? '').includes('dqp-icon-danger'))
  assert.notEqual(textOf(unarmedDelete).trim(), t('manager.deleteShort'), 'pending delete does not survive the tab switch')
  const globalCountBeforeClick = stored().length
  unarmedDelete.props.onClick()
  assert.equal(stored().length, globalCountBeforeClick, 'the next click only re-arms instead of deleting')

  // Icon picker is closed when the tab changes.
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  walk(rowsOf(wpm)[0]).find((node) => node.type === 'button' && String(node.props?.className ?? '').includes('dqp-slot')).props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(
    walk(wpm).some((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop')),
    'the icon picker opens in the global tab',
  )
  scopeButton(wpm, 'dqp-scope-project').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(
    !walk(wpm).some((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop')),
    'switching tabs closes the icon picker',
  )
  scopeButton(wpm, 'dqp-scope-global').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(
    !walk(wpm).some((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop')),
    'the icon picker stays closed after switching back',
  )

  // Active drag state is cleared when the tab changes; a stale drop is ignored.
  const dragGrip = walk(rowsOf(wpm)[1]).find((node) => node.type === 'button' && String(node.props?.className ?? '').trim() === 'dqp-grip')
  dragGrip.props.onDragStart({ dataTransfer: { setData() {}, effectAllowed: '' } })
  scopeButton(wpm, 'dqp-scope-project').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(
    !rowsOf(wpm).some((row) => String(row.props?.className ?? '').includes('dqp-row-dragging')),
    'switching tabs clears the drag state',
  )
  scopeButton(wpm, 'dqp-scope-global').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  const globalIdsBeforeDrop = stored().map((p) => p.id)
  rowsOf(wpm)[0].props.onDrop({ preventDefault() {} })
  assert.deepEqual(stored().map((p) => p.id), globalIdsBeforeDrop, 'a stale drop after switching tabs is ignored')

  // Pending restore-defaults confirmation is also cleared.
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  buttonByText(wpm, t('manager.reset')).props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(buttonByText(wpm, t('manager.resetConfirm')), 'restore defaults arms its confirmation')
  scopeButton(wpm, 'dqp-scope-project').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  scopeButton(wpm, 'dqp-scope-global').props.onClick()
  wpm = render('scope-manager-withproject', sectionReg.component, { t })
  assert.ok(buttonByText(wpm, t('manager.reset')), 'restore-defaults confirmation is cleared by the tab switch')

  setPhrases(globalRows)
  setProjects(projectFixtures)

  // (f) project tab has no restore-default button; clear removes the project key.
  render('scope-record-alpha-clear', dockReg.component, chipsPropsFor('s-alpha').props)
  let cm = render('scope-manager-clear', sectionReg.component, { t })
  scopeButton(cm, 'dqp-scope-project').props.onClick()
  cm = render('scope-manager-clear', sectionReg.component, { t })
  assert.ok(
    !walk(cm).some((node) => node.type === 'button' && (textOf(node).trim() === t('manager.reset') || textOf(node).trim() === t('manager.resetConfirm'))),
    'the project scope does not show restore defaults',
  )
  assert.deepEqual(rowLabels(cm), ['Alpha 一', 'Alpha 二'])
  scopeButton(cm, 'dqp-scope-global').props.onClick()
  cm = render('scope-manager-clear', sectionReg.component, { t })
  assert.ok(buttonByText(cm, t('manager.reset')), 'the global scope keeps restore defaults')
  scopeButton(cm, 'dqp-scope-project').props.onClick()
  cm = render('scope-manager-clear', sectionReg.component, { t })
  const globalBeforeClear = JSON.stringify(stored())
  const projectClearButton = buttonByText(cm, t('manager.clear'))
  assert.equal(projectClearButton.props.disabled, false, 'clear is enabled while the project list has phrases')
  projectClearButton.props.onClick()
  cm = render('scope-manager-clear', sectionReg.component, { t })
  buttonByText(cm, t('manager.clearConfirm')).props.onClick()
  cm = render('scope-manager-clear', sectionReg.component, { t })
  assert.equal(Object.prototype.hasOwnProperty.call(projectsStored(), '/repo/alpha'), false, 'clearing a project removes its project key')
  assert.equal(
    Object.values(projectsStored()).some((list) => Array.isArray(list) && list.length === 0),
    false,
    'empty project arrays are never persisted',
  )
  assert.equal(JSON.stringify(stored()), globalBeforeClear, 'clearing project phrases leaves global v1 untouched')
  assert.equal(buttonByText(cm, t('manager.clear')).props.disabled, true, 'clear is disabled once the project list is empty')
  assert.ok(textOf(cm).includes(t('manager.empty')), 'the empty project list shows the empty state')

  setProjects({ '/repo/alpha': [{ id: 'only1', label: '仅此一条', text: 'only-one', icon: '', hidden: false }] })
  render('scope-record-alpha-only', dockReg.component, chipsPropsFor('s-alpha').props)
  let lastMgr = render('scope-manager-clear-last', sectionReg.component, { t })
  scopeButton(lastMgr, 'dqp-scope-project').props.onClick()
  lastMgr = render('scope-manager-clear-last', sectionReg.component, { t })
  buttonByText(lastMgr, t('manager.clear')).props.onClick()
  lastMgr = render('scope-manager-clear-last', sectionReg.component, { t })
  buttonByText(lastMgr, t('manager.clearConfirm')).props.onClick()
  assert.equal(projectsRaw(), '{}', 'clearing the last project persists an empty object without empty arrays')
  assert.deepEqual(projectsStored(), {})

  // (g) missing hooks / missing cwd degrade silently; hook count stays constant; bad data tolerated.
  setPhrases(globalRows)
  setProjects(projectFixtures)
  const noHooksProps = {
    t,
    sessionId: 's-alpha',
    inputActions: { setDraft() {}, submit() {}, captureInsertion() { return {} }, insertText() { return false } },
    openManager: () => false,
  }
  assert.deepEqual(
    phraseIds(render('scope-degrade-no-hooks', dockReg.component, noHooksProps)),
    ['sg1', 'sg2'],
    'missing useSessions/useWorkspaces degrades silently to global only',
  )
  const noCwdProps = {
    ...noHooksProps,
    useSessions: (sel) => sel({ byId: { 's-alpha': { id: 's-alpha' } } }),
  }
  assert.deepEqual(
    phraseIds(render('scope-degrade-no-cwd', dockReg.component, noCwdProps)),
    ['sg1', 'sg2'],
    'a session without cwd and no matching workspace stays global only',
  )
  const fallbackProps = {
    ...noHooksProps,
    sessionId: 's-ws',
    useSessions: (sel) => sel({ byId: { 's-ws': { id: 's-ws', cwd: '' } } }),
    useWorkspaces: (sel) => sel({ items: [{ id: 'w', title: 'Fallback Title', path: '/repo/from-workspace/', sessionIds: ['s-ws'] }] }),
  }
  assert.deepEqual(
    phraseIds(render('scope-degrade-fallback', dockReg.component, fallbackProps)),
    ['sw1', 'sg1', 'sg2'],
    'an empty session cwd falls back to the workspace path',
  )
  const unknownProps = {
    ...noHooksProps,
    sessionId: 's-unknown',
    useSessions: (sel) => sel(sessionsFixture),
    useWorkspaces: (sel) => sel(workspacesFixture),
  }
  assert.deepEqual(
    phraseIds(render('scope-degrade-unknown', dockReg.component, unknownProps)),
    ['sg1', 'sg2'],
    'an unknown session id stays global only',
  )
  const hookName = 'scope-hook-stability'
  render(hookName, dockReg.component, chipsPropsFor('s-alpha').props)
  const projectHooks = hookCounts.get(hookName)
  render(hookName, dockReg.component, noHooksProps)
  assert.equal(hookCounts.get(hookName), projectHooks, 'hook count does not change when the project is absent')

  setProjectsRaw('[]')
  assert.deepEqual(
    phraseIds(render('scope-bad-json', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sg1', 'sg2'],
    'non-object project storage falls back to global only',
  )
  setProjects({
    '/repo/alpha': [
      null,
      42,
      { label: '保留', text: 'kept-text' },
      { id: 'bad', label: '', text: '' },
      { id: 'bad2', label: 'x' },
    ],
    '/repo/beta': 'not-an-array',
    '/repo/empty': [],
  })
  const mixedDock = render('scope-bad-shape', dockReg.component, chipsPropsFor('s-alpha').props)
  const mixedIds = phraseIds(mixedDock)
  assert.equal(mixedIds.length, 3, 'malformed project entries are dropped and valid entries normalized')
  assert.ok(mixedIds[0] !== 'sg1' && mixedIds[0] !== 'sg2', 'the normalized project entry comes before global phrases')
  assert.ok(chipLabels(mixedDock).includes('保留'), 'a valid project entry survives normalization')
  let mixedManager = render('scope-bad-shape-manager', sectionReg.component, { t })
  scopeButton(mixedManager, 'dqp-scope-project').props.onClick()
  mixedManager = render('scope-bad-shape-manager', sectionReg.component, { t })
  assert.deepEqual(
    rowLabels(mixedManager),
    ['保留', 'x'],
    'normalize keeps label-only entries in the manager while the dock still drops empty sent text',
  )

  // (h) all seven dictionaries carry every new scope key with the same key set.
  const scopeKeys = ['manager.scope', 'manager.scopeGlobal', 'manager.scopeProject', 'manager.scopeProjectName', 'manager.scopeHint']
  for (const lang of LANGUAGES) {
    const dict = dictsSeen[0][lang]
    for (const key of scopeKeys) {
      assert.equal(typeof dict[key], 'string', `${lang} dictionary has ${key}`)
      assert.ok(dict[key].trim().length > 0, `${lang} ${key} is non-empty`)
    }
    assert.ok(dict['manager.scopeProjectName'].includes('{name}'), `${lang} project label keeps the {name} placeholder`)
    assert.deepEqual(Object.keys(dict).sort(), BASE_KEYS, `${lang} key set stays symmetric with zh`)
  }

  /* ---------------- review regressions: registry, cache, storage, paths ---------------- */

  const scopedPhraseStorageKey = 'dsh.quick-phrases.v1'
  const syncScopedCaches = () => {
    const syncProps = chipsPropsFor('s-alpha').props
    render('scope-sync-reader', dockReg.component, syncProps)
    render('scope-sync-reader', dockReg.component, syncProps)
    unmountAll()
  }
  const resetScopedStores = (projects = projectFixtures, globals = globalRows) => {
    setStorageFailure(scopedPhraseStorageKey, false)
    setStorageFailure(PROJECTS_KEY, false)
    unmountAll()
    localStorage.setItem(scopedPhraseStorageKey, JSON.stringify(globals))
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects))
    syncScopedCaches()
    assert.equal(storageListeners.size, 0, 'resetScopedStores leaves no mounted storage listeners')
    assert.equal(focusListeners.size, 0, 'resetScopedStores leaves no mounted focus listeners')
  }
  const configureManager = (name, config) => {
    const tree = render(name, sectionReg.component, { t })
    Object.keys(config).forEach((id) => {
      const select = selectById(tree, 'dqp-' + id)
      assert.ok(select, 'the manager offers #dqp-' + id)
      select.props.onChange({ target: { value: config[id] } })
    })
    render(name, sectionReg.component, { t })
  }

  // (i) active-project registry: mount/unmount, fresh manager read, gear touch, project switch.
  resetScopedStores()
  let regManager = render('reg-manager', sectionReg.component, { t })
  assert.equal(scopeButton(regManager, 'dqp-scope-project').props.disabled, true, 'no mounted Chips disables the project tab')
  const regAlphaProps = chipsPropsFor('s-alpha', { openManager: () => true }).props
  render('reg-alpha', dockReg.component, regAlphaProps)
  regManager = render('reg-manager', sectionReg.component, { t })
  assert.equal(scopeButton(regManager, 'dqp-scope-project').props.disabled, false, 'a mounted project row publishes its project')
  assert.ok(textOf(scopeLabelOf(regManager)).includes('Alpha Workspace'), 'the registry publishes the workspace title')
  const freshRegManager = render('reg-manager-fresh', sectionReg.component, { t })
  assert.equal(scopeButton(freshRegManager, 'dqp-scope-project').props.disabled, false, 'a fresh manager reads an existing project registration')
  unmount('reg-alpha')
  const afterUnmount = render('reg-manager', sectionReg.component, { t })
  assert.equal(scopeButton(afterUnmount, 'dqp-scope-project').props.disabled, true, 'unmounting the project row disables the project tab')
  assert.ok(textOf(scopeLabelOf(afterUnmount)).includes(t('manager.scopeHint')), 'the no-project hint returns after unmount')

  const regAlphaGearTree = render('reg-alpha-gear', dockReg.component, regAlphaProps)
  render('reg-beta-later', dockReg.component, chipsPropsFor('s-beta').props)
  const beforeGear = render('reg-manager-order', sectionReg.component, { t })
  assert.ok(textOf(scopeLabelOf(beforeGear)).includes('beta'), 'the latest mounted project row wins')
  byClass(regAlphaGearTree, 'dqp-chip-manage')[0].props.onClick()
  const afterGear = render('reg-manager-order', sectionReg.component, { t })
  assert.ok(textOf(scopeLabelOf(afterGear)).includes('Alpha Workspace'), 'gear moves its row to the end so its project wins')
  render('reg-beta-later', dockReg.component, chipsPropsFor('s-ws').props)
  const afterSwitch = render('reg-manager-order', sectionReg.component, { t })
  assert.ok(textOf(scopeLabelOf(afterSwitch)).includes('Fallback Title'), 'changing a mounted row project updates the active project')

  // (j) duplicate ids across scopes get distinct cache ids; missing-id fallbacks differ.
  const duplicateProjects = {
    '/repo/alpha': [
      { id: 'sg1', label: '项目同 Id', text: 'project-same', icon: '', hidden: false },
      { label: '项目缺 Id', text: 'project-no-id', icon: '', hidden: false },
    ],
  }
  const duplicateGlobals = [
    { id: 'sg1', label: '全局同 Id', text: 'global-same', icon: '', hidden: false },
    { label: '全局缺 Id', text: 'global-no-id', icon: '', hidden: false },
  ]
  resetScopedStores(duplicateProjects, duplicateGlobals)
  configureManager('dup-settings', { placement: 'composer-dock', rowmode: 'full', content: 'text', density: 'standard' })
  widthFit.reset()
  dom.rowRectWidth = null
  dom.rowPaddingLeft = '0px'
  dom.rowPaddingRight = '0px'
  dom.rowWidth = 1000
  dom.childWidths = { sg1: 44, 'project:sg1': 88, p1: 30, 'project:project:p1': 95 }
  resetFrames()
  const dupProps = chipsPropsFor('s-alpha').props
  render('dup-dock', dockReg.component, dupProps)
  const dupTree = render('dup-dock', dockReg.component, dupProps)
  const dupChips = byClass(dupTree, 'dqp-chip').filter((c) => c.props['data-dqp-phrase-id'] !== undefined)
  assert.deepEqual(
    dupChips.map((c) => c.props['data-dqp-phrase-id']),
    ['sg1', 'project:p1', 'sg1', 'p1'],
    'project missing ids get a project: fallback distinct from global fallbacks',
  )
  assert.equal(dupChips[0].props['data-dqp-cache-id'], 'project:sg1', 'project duplicate id gets a project: cache id')
  assert.equal(dupChips[1].props['data-dqp-cache-id'], 'project:project:p1', 'project fallback cache id is scoped too')
  assert.equal(dupChips[2].props['data-dqp-cache-id'], undefined, 'global duplicate id has no extra cache attribute')
  assert.equal(dupChips[3].props['data-dqp-cache-id'], undefined, 'global fallback has no extra cache attribute')
  const dupMetrics = metricsRefOf('dup-dock').current
  assert.equal(dupMetrics.phrases.sg1, 44, 'global duplicate id caches its own width')
  assert.equal(dupMetrics.phrases['project:sg1'], 88, 'project duplicate id caches under project:sg1')
  assert.equal(dupMetrics.phrases.p1, 30, 'global fallback caches under p1')
  assert.equal(dupMetrics.phrases['project:project:p1'], 95, 'project fallback caches under project:project:p1')

  // (k) width-cache signature clears stale shed widths on label/density/content/project changes.
  resetScopedStores()
  configureManager('cache-invalidate-manager', {
    placement: 'composer-dock', rowmode: 'full', content: 'text', density: 'standard',
  })
  widthFit.reset()
  dom.rowRectWidth = null
  dom.rowPaddingLeft = '0px'
  dom.rowPaddingRight = '0px'
  dom.rowWidth = 500
  dom.childWidths = {
    sg1: 100, sg2: 120,
    'project:sa1': 80, 'project:sa2': 90,
    collapse: 20, manage: 20,
  }
  resetFrames()
  const invProps = chipsPropsFor('s-alpha').props
  const invName = 'cache-invalidate-dock'
  render(invName, dockReg.component, invProps)
  render(invName, dockReg.component, invProps)
  assert.equal(metricsRefOf(invName).current.phrases.sg2, 120, 'wide row caches the second global phrase width')
  assert.equal(metricsRefOf(invName).current.phrases['project:sa2'], 90, 'wide row caches project phrase widths')
  dom.rowWidth = 150
  resetFrames()
  render(invName, dockReg.component, invProps)
  render(invName, dockReg.component, invProps)
  assert.equal(metricsRefOf(invName).current.phrases.sg2, 120, 'narrow row keeps a shed phrase cached while its signature is unchanged')
  const invManager = render('cache-invalidate-manager', sectionReg.component, { t })
  walk(rowsOf(invManager)[1]).find((node) => node.type === 'input' && String(node.props?.className ?? '').includes('dqp-label-input')).props.onChange({ target: { value: '全局二新标签' } })
  resetFrames()
  render(invName, dockReg.component, invProps)
  assert.equal(
    Object.prototype.hasOwnProperty.call(metricsRefOf(invName).current.phrases, 'sg2'),
    false,
    'label edit clears a shed phrase from the width cache',
  )
  dom.rowWidth = 500
  render(invName, dockReg.component, invProps)
  render(invName, dockReg.component, invProps)
  assert.equal(metricsRefOf(invName).current.phrases.sg2, 120, 'wide row repopulates updated global phrase cache')
  dom.rowWidth = 150
  resetFrames()
  render(invName, dockReg.component, invProps)
  render(invName, dockReg.component, invProps)
  assert.equal(metricsRefOf(invName).current.phrases.sg2, 120, 'narrow row keeps cached shed width before density changes')
  selectById(render('cache-invalidate-manager', sectionReg.component, { t }), 'dqp-density').props.onChange({ target: { value: 'compact' } })
  resetFrames()
  render(invName, dockReg.component, invProps)
  assert.equal(
    Object.prototype.hasOwnProperty.call(metricsRefOf(invName).current.phrases, 'sg2'),
    false,
    'density change clears a stale shed phrase width',
  )
  selectById(render('cache-invalidate-manager', sectionReg.component, { t }), 'dqp-density').props.onChange({ target: { value: 'standard' } })
  dom.rowWidth = 500
  render(invName, dockReg.component, invProps)
  render(invName, dockReg.component, invProps)
  assert.equal(metricsRefOf(invName).current.phrases.sg2, 120, 'restored density repopulates the cache')
  dom.rowWidth = 150
  resetFrames()
  render(invName, dockReg.component, invProps)
  render(invName, dockReg.component, invProps)
  assert.equal(metricsRefOf(invName).current.phrases.sg2, 120, 'narrow row keeps cached shed width before content changes')
  selectById(render('cache-invalidate-manager', sectionReg.component, { t }), 'dqp-content').props.onChange({ target: { value: 'both' } })
  resetFrames()
  render(invName, dockReg.component, invProps)
  assert.equal(
    Object.prototype.hasOwnProperty.call(metricsRefOf(invName).current.phrases, 'sg2'),
    false,
    'content change clears a stale shed phrase width',
  )
  selectById(render('cache-invalidate-manager', sectionReg.component, { t }), 'dqp-content').props.onChange({ target: { value: 'text' } })
  dom.rowWidth = 500
  dom.childWidths['project:sb1'] = 60
  const betaInvProps = chipsPropsFor('s-beta').props
  render(invName, dockReg.component, betaInvProps)
  render(invName, dockReg.component, betaInvProps)
  assert.equal(metricsRefOf(invName).current.phrases['project:sb1'], 60, 'project switch measures and caches the incoming project phrase')
  assert.equal(
    Object.prototype.hasOwnProperty.call(metricsRefOf(invName).current.phrases, 'project:sa1'),
    false,
    'project switch clears cached widths from the previous project',
  )

  // (l) multi-window: remount force-reloads, focus refreshes, key=null clears both stores.
  resetScopedStores()
  assert.equal(storageListeners.size, 0, 'no storage listeners before the multi-window test mounts')
  const mwProps = chipsPropsFor('s-alpha').props
  render('mw-dock', dockReg.component, mwProps)
  assert.deepEqual(
    phraseIds(render('mw-dock', dockReg.component, mwProps)),
    ['sa1', 'sa2', 'sg1', 'sg2'],
    'baseline mounted row shows its project and global phrases',
  )
  unmount('mw-dock')
  assert.equal(storageListeners.size, 0, 'unmount removes every storage listener from the row')
  assert.equal(focusListeners.size, 0, 'unmount removes focus listeners from the row')
  const mwExternalGlobals = [{ id: 'eg1', label: '外部全局', text: 'ext-g', icon: '', hidden: false }]
  const mwExternalProjects = { '/repo/alpha': [{ id: 'ep1', label: '外部项目', text: 'ext-p', icon: '', hidden: false }] }
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(mwExternalProjects))
  localStorage.setItem(scopedPhraseStorageKey, JSON.stringify(mwExternalGlobals))
  render('mw-remount', dockReg.component, mwProps)
  assert.deepEqual(
    phraseIds(render('mw-remount', dockReg.component, mwProps)),
    ['ep1', 'eg1'],
    'remounting after offline external writes re-reads both stores',
  )
  localStorage.setItem(scopedPhraseStorageKey, JSON.stringify([
    { id: 'fg1', label: '聚焦全局', text: 'focus-g', icon: '', hidden: false },
  ]))
  dispatchFocus()
  assert.deepEqual(
    phraseIds(render('mw-remount', dockReg.component, mwProps)),
    ['ep1', 'fg1'],
    'window focus refreshes from storage',
  )
  storage.clear()
  for (const fn of [...storageListeners]) fn({ key: null })
  const clearedTree = render('mw-remount', dockReg.component, mwProps)
  assert.deepEqual(phraseIds(clearedTree), ['continue', 'release'], 'storage clear drops project phrases and reseeds defaults')
  assert.deepEqual(chipLabels(clearedTree), ['继续', '发版'], 'seeded defaults follow the active locale')
  assert.deepEqual(projectsStored(), {}, 'project storage stays empty after a storage clear')

  // (m) transaction writes: failed setItem keeps storage/memory/UI unchanged and warns.
  resetScopedStores()
  let wfManager = render('wf-manager', sectionReg.component, { t })
  const wfTickBefore = stores.get('wf-manager')[0]
  const wfGlobalBefore = localStorage.getItem(scopedPhraseStorageKey)
  const wfProjectBefore = localStorage.getItem(PROJECTS_KEY)
  const warnings = []
  const originalWarn = console.warn
  console.warn = (...args) => { warnings.push(args.map(String).join(' ')) }
  try {
    setStorageFailure(scopedPhraseStorageKey, true)
    click(wfManager, 'dqp-btn-primary')
    wfManager = render('wf-manager', sectionReg.component, { t })
    assert.equal(localStorage.getItem(scopedPhraseStorageKey), wfGlobalBefore, 'failed global write leaves storage unchanged')
    assert.equal(rowsOf(wfManager).length, 2, 'failed global write leaves the in-memory list and UI unchanged')
    assert.equal(stores.get('wf-manager')[0], wfTickBefore, 'failed global write does not emit')
    assert.ok(warnings.some((line) => line.includes('could not persist phrases')), 'failed global write warns')
    setStorageFailure(scopedPhraseStorageKey, false)
    render('wf-alpha', dockReg.component, chipsPropsFor('s-alpha').props)
    wfManager = render('wf-manager', sectionReg.component, { t })
    scopeButton(wfManager, 'dqp-scope-project').props.onClick()
    wfManager = render('wf-manager', sectionReg.component, { t })
    warnings.length = 0
    const wfTickBeforeProject = stores.get('wf-manager')[0]
    const wfAlphaBefore = projectsStored()['/repo/alpha']
    setStorageFailure(PROJECTS_KEY, true)
    click(wfManager, 'dqp-btn-primary')
    wfManager = render('wf-manager', sectionReg.component, { t })
    assert.equal(
      JSON.stringify(projectsStored()['/repo/alpha']),
      JSON.stringify(wfAlphaBefore),
      'failed project write leaves project storage unchanged',
    )
    assert.deepEqual(rowLabels(wfManager), ['Alpha 一', 'Alpha 二'], 'failed project write leaves the project list unchanged')
    assert.equal(stores.get('wf-manager')[0], wfTickBeforeProject, 'failed project write does not emit')
    assert.ok(warnings.some((line) => line.includes('could not persist project phrases')), 'failed project write warns')
  } finally {
    setStorageFailure(scopedPhraseStorageKey, false)
    setStorageFailure(PROJECTS_KEY, false)
    console.warn = originalWarn
  }

  // (n) manager falls back to global and clears all transient state when its project disappears.
  const disappearingProjects = {
    '/repo/alpha': [
      { id: 'sg1', label: '项目同 id 一', text: 'p-one', icon: '', hidden: false },
      { id: 'sa2', label: '项目二', text: 'p-two', icon: '', hidden: false },
    ],
  }
  resetScopedStores(disappearingProjects, globalRows)
  render('tf-alpha', dockReg.component, chipsPropsFor('s-alpha').props)
  let tfManager = render('tf-manager', sectionReg.component, { t })
  scopeButton(tfManager, 'dqp-scope-project').props.onClick()
  tfManager = render('tf-manager', sectionReg.component, { t })
  assert.equal(scopeButton(tfManager, 'dqp-scope-project').props['aria-selected'], true)
  assert.deepEqual(rowLabels(tfManager), ['项目同 id 一', '项目二'])
  buttonByText(tfManager, t('manager.clear')).props.onClick()
  tfManager = render('tf-manager', sectionReg.component, { t })
  assert.ok(buttonByText(tfManager, t('manager.clearConfirm')), 'project clear confirmation is armed')
  click(rowsOf(tfManager)[0], 'dqp-icon-danger')
  tfManager = render('tf-manager', sectionReg.component, { t })
  assert.ok(
    textOf(walk(rowsOf(tfManager)[0]).find((node) => node.type === 'button' && String(node.props?.className ?? '').includes('dqp-icon-danger'))).includes(t('manager.deleteShort')),
    'project delete confirmation is armed',
  )
  walk(rowsOf(tfManager)[0]).find((node) => node.type === 'button' && String(node.props?.className ?? '').includes('dqp-slot')).props.onClick()
  tfManager = render('tf-manager', sectionReg.component, { t })
  assert.ok(walk(tfManager).some((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop')), 'icon picker is open')
  walk(rowsOf(tfManager)[1]).find((node) => node.type === 'button' && String(node.props?.className ?? '').trim() === 'dqp-grip').props.onDragStart({ dataTransfer: { setData() {}, effectAllowed: '' } })
  unmount('tf-alpha')
  tfManager = render('tf-manager', sectionReg.component, { t })
  tfManager = render('tf-manager', sectionReg.component, { t })
  assert.equal(scopeButton(tfManager, 'dqp-scope-project').props.disabled, true, 'project disappearing disables the project tab')
  assert.equal(scopeButton(tfManager, 'dqp-scope-global').props['aria-selected'], true, 'manager falls back to the global tab')
  assert.ok(buttonByText(tfManager, t('manager.clear')), 'fallback clears pending clear confirmation')
  assert.ok(!walk(tfManager).some((node) => node.type === 'button' && textOf(node).trim() === t('manager.deleteShort')), 'fallback clears pending delete')
  assert.ok(!walk(tfManager).some((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-icon-pop')), 'fallback closes the icon picker')
  assert.ok(!rowsOf(tfManager).some((row) => String(row.props?.className ?? '').includes('dqp-row-dragging')), 'fallback clears drag state')
  const tfGlobalIds = stored().map((p) => p.id)
  rowsOf(tfManager)[0].props.onDrop({ preventDefault() {} })
  assert.deepEqual(stored().map((p) => p.id), tfGlobalIds, 'cleared drag state ignores a stale drop')
  const tfDelete = walk(rowsOf(tfManager)[0]).find((node) => node.type === 'button' && String(node.props?.className ?? '').includes('dqp-icon-danger'))
  assert.notEqual(textOf(tfDelete).trim(), t('manager.deleteShort'), 'global row with same id is not pre-armed')
  const globalLenBefore = stored().length
  tfDelete.props.onClick()
  assert.equal(stored().length, globalLenBefore, 'cleared pending delete does not remove the global row')

  // (o) Windows/UNC/POSIX path normalization, legacy keys and migration.
  const windowsProjects = {
    'C:\\Repo\\': [{ id: 'wr1', label: 'Win Repo', text: 'win-repo', icon: '', hidden: false }],
    'C:\\': [{ id: 'wd1', label: 'Win Root', text: 'win-root', icon: '', hidden: false }],
    '\\\\Server\\Share\\': [{ id: 'un1', label: 'UNC', text: 'unc', icon: '', hidden: false }],
    '/repo/Case': [{ id: 'pc1', label: 'Case', text: 'case', icon: '', hidden: false }],
  }
  resetScopedStores(windowsProjects, globalRows)
  configureManager('win-settings', { placement: 'composer-dock', rowmode: 'full', content: 'text', density: 'standard' })
  const winProps = (id, cwd) => chipsPropsFor(id, {
    sessionsState: { byId: { [id]: { id, cwd } } },
    workspacesState: { items: [] },
  }).props
  for (const cwd of ['C:\\Repo', 'c:/repo', 'C:\\Repo\\']) {
    assert.deepEqual(
      phraseIds(render('win-dock-' + cwd.replace(/[^a-z0-9]/gi, '_'), dockReg.component, winProps('s-win', cwd))),
      ['wr1', 'sg1', 'sg2'],
      'Windows path ' + cwd + ' canonicalizes to c:/repo',
    )
  }
  for (const cwd of ['C:\\', 'C:/', 'C:']) {
    assert.deepEqual(
      phraseIds(render('win-root-' + cwd.replace(/[^a-z0-9]/gi, '_'), dockReg.component, winProps('s-root-win', cwd))),
      ['wd1', 'sg1', 'sg2'],
      'Windows root ' + cwd + ' canonicalizes to c:/',
    )
  }
  assert.deepEqual(
    phraseIds(render('unc-dock', dockReg.component, winProps('s-unc', '\\\\SERVER\\Share'))),
    ['un1', 'sg1', 'sg2'],
    'UNC paths canonicalize to lowercase //server/share',
  )
  assert.deepEqual(
    phraseIds(render('posix-case-miss', dockReg.component, winProps('s-case', '/repo/case'))),
    ['sg1', 'sg2'],
    'POSIX project keys stay case-sensitive',
  )
  assert.deepEqual(
    phraseIds(render('posix-case-hit', dockReg.component, winProps('s-case-hit', '/repo/Case/'))),
    ['pc1', 'sg1', 'sg2'],
    'POSIX project trailing slash is dropped',
  )
  unmountAll()
  render('win-display', dockReg.component, winProps('s-win-display', 'C:\\Repo\\'))
  const winDisplayManager = render('win-display-manager', sectionReg.component, { t })
  assert.equal(
    textOf(scopeLabelOf(winDisplayManager)),
    t('manager.scopeProjectName').replace('{name}', 'Repo'),
    'Windows display basename preserves the original path case',
  )
  unmountAll()
  render('unc-display', dockReg.component, winProps('s-unc-display', '\\\\SERVER\\Share'))
  const uncDisplayManager = render('unc-display-manager', sectionReg.component, { t })
  assert.equal(
    textOf(scopeLabelOf(uncDisplayManager)),
    t('manager.scopeProjectName').replace('{name}', 'Share'),
    'UNC display basename is the last path segment',
  )
  unmountAll()
  localStorage.setItem(PROJECTS_KEY, JSON.stringify({
    'C:\\Repo': [{ id: 'old1', label: '旧键', text: 'old-text', icon: '', hidden: false }],
    'c:/repo': [{ id: 'new1', label: '新键', text: 'new-text', icon: '', hidden: false }],
  }))
  syncScopedCaches()
  const legacyDock = render('legacy-dock', dockReg.component, winProps('s-legacy', 'C:\\Repo'))
  assert.deepEqual(
    phraseIds(legacyDock),
    ['old1', 'new1', 'sg1', 'sg2'],
    'legacy Windows keys merge with the canonical key on read',
  )
  let legacyManager = render('legacy-manager', sectionReg.component, { t })
  scopeButton(legacyManager, 'dqp-scope-project').props.onClick()
  legacyManager = render('legacy-manager', sectionReg.component, { t })
  click(legacyManager, 'dqp-btn-primary')
  const migratedProjects = projectsStored()
  assert.deepEqual(Object.keys(migratedProjects), ['c:/repo'], 'the next project write migrates legacy keys to the canonical key')
  assert.equal(migratedProjects['c:/repo'].length, 3, 'migrated canonical entry keeps both legacy lists and the new phrase')

  // (p) group + overflow=wrap maps to scroll without touching the stored value.
  resetScopedStores()
  configureManager('wrap-manager', { placement: 'composer-dock', rowmode: 'group', overflow: 'wrap' })
  assert.equal(localStorage.getItem('dsh.quick-phrases.overflow.v1'), 'wrap', 'overflow=wrap remains the stored setting')
  const wrapDock = render('wrap-dock', dockReg.component, chipsPropsFor('s-alpha').props)
  const wrapRow = walk(wrapDock).find((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-dock'))
  const wrapClasses = String(wrapRow.props?.className ?? '').split(/\s+/)
  assert.ok(wrapClasses.includes('dqp-overflow-scroll'), 'group mode renders wrap as scroll')
  assert.ok(!wrapClasses.includes('dqp-overflow-wrap'), 'group mode never applies overflow-wrap')
  assert.ok(walk(wrapDock).some((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-group')), 'group container renders')
  selectById(render('wrap-manager', sectionReg.component, { t }), 'dqp-rowmode').props.onChange({ target: { value: 'full' } })
  const normalWrapDock = render('wrap-dock-full', dockReg.component, chipsPropsFor('s-alpha').props)
  const normalWrapRow = walk(normalWrapDock).find((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-dock'))
  const normalWrapClasses = String(normalWrapRow.props?.className ?? '').split(/\s+/)
  assert.ok(normalWrapClasses.includes('dqp-overflow-wrap'), 'non-group wrap still reaches the row')
  assert.ok(!normalWrapClasses.includes('dqp-overflow-scroll'), 'non-group wrap does not become scroll')

  // (q) joined row rendering wires .5px overlap into the fitter.
  resetScopedStores()
  configureManager('joined-manager', { placement: 'composer-dock', rowmode: 'group', content: 'text', density: 'standard' })
  widthFit.reset()
  dom.rowRectWidth = null
  dom.rowPaddingLeft = '0px'
  dom.rowPaddingRight = '0px'
  dom.rowWidth = 500
  dom.childWidths = { sg1: 40, sg2: 40, collapse: 20, manage: 20 }
  resetFrames()
  render('joined-dock', dockReg.component, dockProps)
  render('joined-dock', dockReg.component, dockProps)
  dom.rowWidth = 119
  resetFrames()
  render('joined-dock', dockReg.component, dockProps)
  const joinedTree = render('joined-dock', dockReg.component, dockProps)
  const joinedGroup = walk(joinedTree).find((node) => node.type === 'div' && String(node.props?.className ?? '').split(/\s+/).includes('dqp-group'))
  assert.ok(joinedGroup, 'joined rendering keeps the dqp-group container')
  assert.equal(
    byClass(joinedTree, 'dqp-chip').length,
    4,
    'joined overlap keeps 2 phrases + collapse + manage at 119px',
  )

  // (r) maxCount applies after merging project-first and global phrases.
  resetScopedStores()
  configureManager('maxcount-manager', { placement: 'composer-dock', rowmode: 'full', content: 'text', density: 'standard' })
  const maxManager = render('maxcount-manager', sectionReg.component, { t })
  selectById(maxManager, 'dqp-maxcount').props.onChange({ target: { value: '3' } })
  assert.deepEqual(
    phraseIds(render('maxcount-dock', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sa1', 'sa2', 'sg1'],
    'maxCount applies after project-first merge',
  )
  selectById(render('maxcount-manager', sectionReg.component, { t }), 'dqp-maxcount').props.onChange({ target: { value: 'all' } })

  // (s) reset all settings leaves project storage untouched.
  resetScopedStores()
  configureManager('reset-manager', { placement: 'composer-dock', rowmode: 'full', density: 'compact', overflow: 'wrap' })
  const projectsBeforeReset = JSON.stringify(projectsStored())
  let resetTree = render('reset-manager', sectionReg.component, { t })
  buttonByText(resetTree, t('manager.resetSettings')).props.onClick()
  resetTree = render('reset-manager', sectionReg.component, { t })
  buttonByText(resetTree, t('manager.resetSettingsConfirm')).props.onClick()
  assert.equal(localStorage.getItem('dsh.quick-phrases.density.v1'), null, 'reset settings drops the density key')
  assert.equal(localStorage.getItem('dsh.quick-phrases.overflow.v1'), null, 'reset settings drops the overflow key')
  assert.equal(JSON.stringify(projectsStored()), projectsBeforeReset, 'reset settings leaves project storage untouched')

  /* ---------------- project effective mode ---------------- */
  const PROJECT_MODES_KEY = 'dsh.quick-phrases.project-modes.v1'
  widthFit.reset()
  dom.rowRectWidth = null
  dom.rowPaddingLeft = '0px'
  dom.rowPaddingRight = '0px'
  dom.rowWidth = 1000
  dom.childWidths = {}
  resetFrames()
  const projectModesStored = () => {
    const raw = localStorage.getItem(PROJECT_MODES_KEY)
    return raw === null ? null : JSON.parse(raw)
  }
  const previewChipLabels = (tree) => {
    const row = walk(tree).find((node) => String(node.props?.className ?? '').split(/\s+/).includes('dqp-preview-row'))
    if (!row) return []
    return walk(row)
      .filter((node) => {
        const cls = String(node.props?.className ?? '').split(/\s+/)
        return node.type === 'span' && cls.includes('dqp-chip') &&
          !cls.includes('dqp-chip-collapse') && !cls.includes('dqp-chip-manage') && !cls.includes('dqp-pill')
      })
      .map((node) => textOf(node))
  }
  const previewModeText = (tree) => {
    const node = walk(tree).find((n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-preview-mode'))
    return node ? textOf(node) : ''
  }

  resetScopedStores()
  assert.equal(localStorage.getItem(PROJECT_MODES_KEY), null, 'project mode key is absent by default')
  render('mode-alpha-default', dockReg.component, chipsPropsFor('s-alpha').props)
  assert.deepEqual(
    phraseIds(render('mode-alpha-default-dock', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sa1', 'sa2', 'sg1', 'sg2'],
    'default project mode merges project phrases first and global phrases after',
  )
  let modeManager = renderManagerSettings('mode-manager')
  assert.ok(selectById(modeManager, 'dqp-project-mode'), 'the manager exposes the per-project effective mode')
  assert.equal(selectById(modeManager, 'dqp-project-mode').props.value, 'merge', 'the effective mode defaults to merge')
  assert.ok(previewModeText(modeManager).includes(t('manager.projectModeMerge')), 'the preview labels the effective merge mode')
  selectById(modeManager, 'dqp-project-mode').props.onChange({ target: { value: 'project' } })
  assert.deepEqual(projectModesStored(), { '/repo/alpha': 'project' }, 'project-first mode is stored per project')
  assert.deepEqual(
    phraseIds(render('mode-alpha-project-dock', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sa1', 'sa2'],
    'project-first mode shows only the project phrases when the project list is non-empty',
  )
  assert.deepEqual(
    phraseIds(render('mode-beta-merge-dock', dockReg.component, chipsPropsFor('s-beta').props)),
    ['sb1', 'sg1', 'sg2'],
    'another project keeps the default merge mode',
  )
  unmount('mode-beta-merge-dock')
  modeManager = renderManagerSettings('mode-manager')
  assert.equal(selectById(modeManager, 'dqp-project-mode').props.value, 'project', 'the manager reflects the stored project-first mode')
  assert.ok(previewModeText(modeManager).includes(t('manager.projectModeProject')), 'the preview labels the project-first mode')
  assert.deepEqual(
    previewChipLabels(modeManager),
    ['Alpha 一', 'Alpha 二'],
    'the preview follows the project-first mode',
  )
  setProjects({ ...projectFixtures, '/repo/alpha': [] })
  assert.deepEqual(
    phraseIds(render('mode-alpha-fallback-dock', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sg1', 'sg2'],
    'project-first mode falls back to global phrases when the project list is empty',
  )
  modeManager = render('mode-manager', sectionReg.component, { t })
  assert.ok(
    textOf(modeManager).includes(t('manager.projectModeFallback')),
    'the manager explains the global fallback when the project list is empty',
  )
  assert.deepEqual(
    previewChipLabels(modeManager),
    ['全局一', '全局二'],
    'the preview shows the global fallback',
  )
  selectById(modeManager, 'dqp-project-mode').props.onChange({ target: { value: 'merge' } })
  assert.equal(localStorage.getItem(PROJECT_MODES_KEY), null, 'choosing merge removes the per-project override')
  assert.deepEqual(
    phraseIds(render('mode-alpha-merge-again', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sg1', 'sg2'],
    'merge mode with an empty project list still shows global phrases',
  )
  setProjects(projectFixtures)
  render('mode-event-dock', dockReg.component, chipsPropsFor('s-alpha').props)
  localStorage.setItem(PROJECT_MODES_KEY, JSON.stringify({ '/repo/alpha': 'project' }))
  for (const fn of storageListeners) fn({ key: PROJECT_MODES_KEY })
  assert.deepEqual(
    phraseIds(render('mode-event-dock', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sa1', 'sa2'],
    'a project-mode storage event refreshes the mounted row',
  )
  localStorage.setItem(PROJECT_MODES_KEY, JSON.stringify({ '/repo/alpha': 'bogus' }))
  for (const fn of storageListeners) fn({ key: PROJECT_MODES_KEY })
  assert.deepEqual(
    phraseIds(render('mode-invalid-dock', dockReg.component, chipsPropsFor('s-alpha').props)),
    ['sa1', 'sa2', 'sg1', 'sg2'],
    'an unknown stored mode falls back to merge',
  )
  localStorage.removeItem(PROJECT_MODES_KEY)
  for (const fn of storageListeners) fn({ key: PROJECT_MODES_KEY })
  render('mode-no-project-dock', dockReg.component, dockProps)
  const noProjectManager = render('mode-no-project-manager', sectionReg.component, { t })
  assert.equal(selectById(noProjectManager, 'dqp-project-mode'), undefined, 'the per-project mode field is hidden without a project')
  const modeKeys = ['manager.projectMode', 'manager.projectModeHint', 'manager.projectModeMerge', 'manager.projectModeProject', 'manager.projectModeFallback']
  for (const lang of LANGUAGES) {
    const dict = dictsSeen[0][lang]
    for (const key of modeKeys) {
      assert.equal(typeof dict[key], 'string', `${lang} dictionary has ${key}`)
      assert.ok(dict[key].trim().length > 0, `${lang} ${key} is non-empty`)
    }
  }

  // The live preview resolves scopes through the same duplicate collapsing:
  // an identical global copy renders once, and a pinned duplicate keeps the
  // merged chip inside the max-count cap.
  resetScopedStores({
    ...projectFixtures,
    '/repo/alpha': [
      { id: 'sa1', label: 'Alpha 一', text: 'alpha-one', icon: '', hidden: false, pinned: false },
    ],
  }, [
    { id: 'sg-dup', label: 'Alpha 一', text: 'alpha-one', icon: '', hidden: false, pinned: false },
    globalRows[1],
  ])
  render('preview-dedupe-dock', dockReg.component, chipsPropsFor('s-alpha').props)
  const previewDedupeManager = renderManagerSettings('preview-dedupe-manager')
  assert.deepEqual(
    previewChipLabels(previewDedupeManager),
    ['Alpha 一', '全局二'],
    'the live preview collapses an identical global duplicate into the project chip',
  )
  setProjects({
    '/repo/alpha': [
      { id: 'sp2', label: '占位二', text: 'p2', icon: '', hidden: false, pinned: false },
      { id: 'sp3', label: '占位三', text: 'p3', icon: '', hidden: false, pinned: false },
      { id: 'sp4', label: '占位四', text: 'p4', icon: '', hidden: false, pinned: false },
      { id: 'sa1', label: 'Alpha 一', text: 'alpha-one', icon: '', hidden: false, pinned: false },
    ],
  })
  setPhrases([
    { id: 'sg-dup-pinned', label: 'Alpha 一', text: 'alpha-one', icon: '', hidden: false, pinned: true },
    globalRows[1],
  ])
  selectById(render('preview-pinned-maxcount', sectionReg.component, { t }), 'dqp-maxcount')
    .props.onChange({ target: { value: '3' } })
  render('preview-pinned-dock', dockReg.component, chipsPropsFor('s-alpha').props)
  const previewPinnedManager = renderManagerSettings('preview-pinned-manager')
  assert.deepEqual(
    previewChipLabels(previewPinnedManager),
    ['占位二', '占位三', 'Alpha 一'],
    'the preview merges the pinned duplicate and keeps the merged chip under the cap',
  )
  selectById(render('preview-pinned-maxcount-reset', sectionReg.component, { t }), 'dqp-maxcount')
    .props.onChange({ target: { value: 'all' } })
  resetScopedStores()

  /* ---------------- per-phrase copy / transfer ---------------- */
  const copyKeys = [
    'manager.copyToGlobal', 'manager.copyToProject',
    'manager.moveToGlobal', 'manager.moveToProject',
    'manager.copiedToGlobal', 'manager.copiedToProject',
    'manager.movedToGlobal', 'manager.movedToProject',
  ]
  const pinKeys = ['manager.pin', 'manager.unpin', 'manager.pinnedBadge', 'manager.pinHint']
  const rowButton = (tree, rowIndex, className) => {
    const row = rowsOf(tree)[rowIndex]
    assert.ok(row, 'row ' + rowIndex + ' exists')
    const button = walk(row).find((node) => node.type === 'button' && String(node.props?.className ?? '').split(/\s+/).includes(className))
    assert.ok(button, 'row ' + rowIndex + ' has .' + className)
    return button
  }
  const statusText = (tree) => {
    const node = walk(tree).find((n) => String(n.props?.className ?? '').split(/\s+/).includes('dqp-status'))
    return node ? textOf(node) : ''
  }
  const resetWidth = () => {
    widthFit.reset()
    dom.rowRectWidth = null
    dom.rowPaddingLeft = '0px'
    dom.rowPaddingRight = '0px'
    dom.rowWidth = 1000
    dom.childWidths = {}
    resetFrames()
  }

  resetScopedStores()
  resetWidth()
  render('copy-alpha-dock', dockReg.component, chipsPropsFor('s-alpha').props)
  let copyManager = render('copy-manager', sectionReg.component, { t })
  scopeButton(copyManager, 'dqp-scope-project').props.onClick()
  copyManager = render('copy-manager', sectionReg.component, { t })
  assert.deepEqual(rowLabels(copyManager), ['Alpha 一', 'Alpha 二'])
  rowButton(copyManager, 0, 'dqp-copy').props.onClick()
  copyManager = render('copy-manager', sectionReg.component, { t })
  const copiedGlobal = stored()
  assert.equal(copiedGlobal.length, globalRows.length + 1, 'copying a project phrase appends it to the global list')
  assert.equal(copiedGlobal[copiedGlobal.length - 1].label, 'Alpha 一', 'the copied phrase keeps its label')
  assert.equal(copiedGlobal[copiedGlobal.length - 1].text, 'alpha-one', 'the copied phrase keeps its text')
  assert.notEqual(copiedGlobal[copiedGlobal.length - 1].id, 'sa1', 'the copy gets a fresh id')
  assert.equal(JSON.stringify(projectsStored()['/repo/alpha']), JSON.stringify(projectFixtures['/repo/alpha']), 'copying leaves the source project list unchanged')
  assert.equal(statusText(copyManager), t('manager.copiedToGlobal'), 'copying to global reports success')
  scopeButton(copyManager, 'dqp-scope-global').props.onClick()
  copyManager = render('copy-manager', sectionReg.component, { t })
  rowButton(copyManager, 0, 'dqp-copy').props.onClick()
  copyManager = render('copy-manager', sectionReg.component, { t })
  const copiedProject = projectsStored()['/repo/alpha']
  assert.equal(copiedProject.length, 3, 'copying a global phrase appends it to the current project')
  assert.equal(copiedProject[2].label, '全局一', 'the project copy keeps the global label')
  assert.notEqual(copiedProject[2].id, 'sg1', 'the project copy gets a fresh id')
  assert.equal(JSON.stringify(stored()), JSON.stringify(copiedGlobal), 'copying to project leaves the global list unchanged')
  assert.equal(statusText(copyManager), t('manager.copiedToProject'), 'copying to project reports success')
  rowButton(copyManager, 1, 'dqp-transfer').props.onClick()
  copyManager = render('copy-manager', sectionReg.component, { t })
  const transferredProject = projectsStored()['/repo/alpha']
  assert.equal(transferredProject.length, 4, 'transferring a global phrase appends it to the current project')
  assert.equal(transferredProject[3].label, '全局二', 'the transferred phrase keeps its label')
  assert.equal(stored().length, copiedGlobal.length - 1, 'transferring removes the phrase from global')
  assert.ok(!stored().some((p) => p.label === '全局二'), 'the transferred global phrase is gone from global')
  assert.equal(statusText(copyManager), t('manager.movedToProject'), 'transferring to project reports success')
  scopeButton(copyManager, 'dqp-scope-project').props.onClick()
  copyManager = render('copy-manager', sectionReg.component, { t })
  rowButton(copyManager, 0, 'dqp-transfer').props.onClick()
  copyManager = render('copy-manager', sectionReg.component, { t })
  assert.equal(projectsStored()['/repo/alpha'].length, 3, 'transferring a project phrase removes it from the project')
  assert.equal(stored().length, copiedGlobal.length, 'transferring a project phrase appends it to global')
  assert.equal(stored()[stored().length - 1].label, 'Alpha 一', 'the transferred project phrase keeps its label')
  assert.equal(statusText(copyManager), t('manager.movedToGlobal'), 'transferring to global reports success')
  // Copying a pinned phrase preserves the pinned flag.
  const pinnedGlobal = stored().map((p, i) => (i === 0 ? { ...p, pinned: true } : p))
  setPhrases(pinnedGlobal)
  scopeButton(copyManager, 'dqp-scope-global').props.onClick()
  copyManager = render('copy-manager', sectionReg.component, { t })
  rowButton(copyManager, 0, 'dqp-copy').props.onClick()
  assert.equal(projectsStored()['/repo/alpha'].slice(-1)[0].pinned, true, 'copying a pinned phrase preserves the pinned flag')
  // No project: copy/transfer to project is disabled.
  render('copy-no-project-dock', dockReg.component, dockProps)
  render('copy-no-project-manager', sectionReg.component, { t })
  const noProjectCopyManager = render('copy-no-project-manager', sectionReg.component, { t })
  assert.equal(rowButton(noProjectCopyManager, 0, 'dqp-copy').props.disabled, true, 'copy to project is disabled without a project')
  assert.equal(rowButton(noProjectCopyManager, 0, 'dqp-transfer').props.disabled, true, 'transfer to project is disabled without a project')
  // Storage failure: a failed copy leaves both scopes unchanged.
  resetScopedStores()
  render('copy-fail-dock', dockReg.component, chipsPropsFor('s-alpha').props)
  let failManager = render('copy-fail-manager', sectionReg.component, { t })
  scopeButton(failManager, 'dqp-scope-project').props.onClick()
  failManager = render('copy-fail-manager', sectionReg.component, { t })
  const failGlobalBefore = JSON.stringify(stored())
  const failProjectBefore = JSON.stringify(projectsStored())
  setStorageFailure('dsh.quick-phrases.v1', true)
  rowButton(failManager, 0, 'dqp-copy').props.onClick()
  failManager = render('copy-fail-manager', sectionReg.component, { t })
  assert.equal(JSON.stringify(stored()), failGlobalBefore, 'a failed copy leaves global storage unchanged')
  assert.equal(JSON.stringify(projectsStored()), failProjectBefore, 'a failed copy leaves project storage unchanged')
  assert.ok(
    walk(failManager).some((n) => String(n?.props?.className ?? '').split(/\s+/).includes('dqp-error') &&
      n.props.role === 'alert' && textOf(n) === t('manager.saveFailed')),
    'a failed copy shows the save error in .dqp-error',
  )
  setStorageFailure('dsh.quick-phrases.v1', false)
  // A failed source write rolls the target back.
  const rollbackGlobalBefore = JSON.stringify(stored())
  const rollbackProjectBefore = JSON.stringify(projectsStored())
  setStorageFailure('dsh.quick-phrases.projects.v1', true)
  rowButton(failManager, 0, 'dqp-transfer').props.onClick()
  failManager = render('copy-fail-manager', sectionReg.component, { t })
  assert.equal(JSON.stringify(stored()), rollbackGlobalBefore, 'a failed transfer rolls the target global list back')
  assert.equal(JSON.stringify(projectsStored()), rollbackProjectBefore, 'a failed transfer leaves the source project list unchanged')
  setStorageFailure('dsh.quick-phrases.projects.v1', false)
  for (const lang of LANGUAGES) {
    const dict = dictsSeen[0][lang]
    for (const key of copyKeys.concat(pinKeys)) {
      assert.equal(typeof dict[key], 'string', `${lang} dictionary has ${key}`)
      assert.ok(dict[key].trim().length > 0, `${lang} ${key} is non-empty`)
    }
  }

  /* ---------------- per-phrase always-show (pinned) ---------------- */
  resetScopedStores()
  resetWidth()
  render('pin-alpha-dock', dockReg.component, chipsPropsFor('s-alpha').props)
  let pinManager = render('pin-manager', sectionReg.component, { t })
  scopeButton(pinManager, 'dqp-scope-project').props.onClick()
  pinManager = render('pin-manager', sectionReg.component, { t })
  rowButton(pinManager, 0, 'dqp-pin').props.onClick()
  assert.equal(projectsStored()['/repo/alpha'][0].pinned, true, 'the pin button persists pinned=true')
  assert.equal(projectsStored()['/repo/alpha'][0].hidden, false, 'pinning a phrase keeps it visible')
  pinManager = render('pin-manager', sectionReg.component, { t })
  assert.ok(textOf(pinManager).includes(t('manager.pinnedBadge')), 'a pinned phrase shows the always-shown badge')
  rowButton(pinManager, 0, 'dqp-eye').props.onClick()
  assert.equal(projectsStored()['/repo/alpha'][0].hidden, true, 'hiding a pinned phrase sets hidden=true')
  assert.equal(projectsStored()['/repo/alpha'][0].pinned, false, 'hiding a pinned phrase clears pinned')
  pinManager = render('pin-manager', sectionReg.component, { t })
  rowButton(pinManager, 0, 'dqp-pin').props.onClick()
  assert.equal(projectsStored()['/repo/alpha'][0].pinned, true, 'pinning a hidden phrase sets pinned=true')
  assert.equal(projectsStored()['/repo/alpha'][0].hidden, false, 'pinning a hidden phrase clears hidden')
  pinManager = render('pin-manager', sectionReg.component, { t })
  rowButton(pinManager, 0, 'dqp-pin').props.onClick()
  assert.equal(projectsStored()['/repo/alpha'][0].pinned, false, 'clicking the pin again clears pinned')
  const pinGlobals = [
    { id: 'pg1', label: '普通一', text: 'plain-one', icon: '', hidden: false, pinned: false },
    { id: 'pg2', label: '普通二', text: 'plain-two', icon: '', hidden: false, pinned: false },
    { id: 'pg3', label: '常显三', text: 'pinned-three', icon: '', hidden: false, pinned: true },
    { id: 'pg4', label: '常显四', text: 'pinned-four', icon: '', hidden: false, pinned: true },
  ]
  resetScopedStores({}, pinGlobals)
  resetWidth()
  configureManager('pin-max-manager', { placement: 'composer-dock', rowmode: 'full', content: 'text', density: 'standard', maxcount: '3', overflow: 'shed' })
  assert.deepEqual(
    phraseIds(render('pin-max-dock', dockReg.component, dockProps)),
    ['pg1', 'pg3', 'pg4'],
    'the visible cap keeps pinned phrases and fills the remaining slot from the start',
  )
  const pinMaxManager = renderManagerSettings('pin-max-manager')
  assert.deepEqual(
    previewChipLabels(pinMaxManager),
    ['普通一', '常显三', '常显四'],
    'the preview applies the same pinned-aware visible cap',
  )
  selectById(pinMaxManager, 'dqp-maxcount').props.onChange({ target: { value: 'all' } })
  resetWidth()
  dom.rowWidth = 200
  dom.childWidths = { pg1: 60, pg2: 60, pg3: 60, pg4: 60, collapse: 20, manage: 20 }
  resetFrames()
  render('pin-width-dock', dockReg.component, dockProps)
  assert.deepEqual(
    phraseIds(render('pin-width-dock', dockReg.component, dockProps)),
    ['pg1', 'pg3', 'pg4'],
    'width shedding drops unpinned phrases before a pinned one',
  )
  const pinnedFit = widthFit.fit(200, {
    phraseWidths: [60, 60, 60, 60],
    collapseWidth: 20,
    manageWidth: 20,
    collapse: true,
    manage: true,
    gap: 6,
    pinned: [false, false, false, true],
  })
  assert.deepEqual(Array.from(pinnedFit.keep), [true, true, false, true], 'the fitter keeps the pinned phrase and sheds the unpinned one')
  const overflowFit = widthFit.fit(50, {
    phraseWidths: [60, 60],
    collapseWidth: 20,
    manageWidth: 20,
    collapse: true,
    manage: true,
    gap: 6,
    pinned: [true, true],
  })
  assert.deepEqual(Array.from(overflowFit.keep), [true, true], 'the fitter never drops pinned phrases, even when they overflow')
  widthFit.reset()
  dom.rowWidth = 1000
  dom.childWidths = {}
  resetFrames()
}

/* ---------------- refactor: tabs, settings fields, help, reset, more, preview ---------------- *
 * The settings page is now a two-tab manager with switch controls, per-row
 * reset markers, a collapsed "more" group and a mock-composer preview. These
 * tests run real manager instances in their own VM sandboxes so the defaults
 * (and the Host Config default comparison) start from a known state. */

{
  const nodeClassList = (node) => String(node?.props?.className ?? '').split(/\s+/)
  const nodeHasClass = (node, cls) => nodeClassList(node).includes(cls)
  const nodesWithClass = (tree, cls) => walk(tree).filter((n) => n && n.type && nodeHasClass(n, cls))
  const fieldsIn = (tree) => walk(tree).filter(
    (n) => n.type === 'div' && nodeHasClass(n, 'dqp-field'),
  )
  const fieldOf = (tree, setting) => fieldsIn(tree).find((n) => n.props['data-setting'] === setting)
  const infoOf = (tree, setting) => walk(fieldOf(tree, setting)).find(
    (n) => n.type === 'button' && nodeHasClass(n, 'dqp-info'),
  )
  const helpOf = (tree, setting) => walk(fieldOf(tree, setting)).find(
    (n) => n.type === 'div' && nodeHasClass(n, 'dqp-help'),
  )
  const resetOf = (tree, setting) => walk(fieldOf(tree, setting)).find(
    (n) => n.type === 'button' && nodeHasClass(n, 'dqp-reset'),
  )
  const changedOf = (tree) => walk(tree)
    .filter((n) => n.type === 'div' && nodeHasClass(n, 'dqp-field-changed'))
    .map((n) => n.props['data-setting'])
  const settingsBarOf = (tree) => walk(tree).find(
    (n) => n.type === 'div' && nodeHasClass(n, 'dqp-settings-bar'),
  )
  const previewCardOf = (tree) => walk(tree).find(
    (n) => n.type === 'section' && nodeHasClass(n, 'dqp-preview-card'),
  )
  const previewRowOf = (tree) => walk(tree).find(
    (n) => n.type === 'div' && nodeHasClass(n, 'dqp-preview-row'),
  )
  const previewModeTextOf = (tree) => {
    const node = walk(tree).find((n) => n.type === 'span' && nodeHasClass(n, 'dqp-preview-mode'))
    return node ? textOf(node) : ''
  }
  const moreSummaryOf = (tree) => {
    const node = walk(tree).find((n) => n.type === 'span' && nodeHasClass(n, 'dqp-more-summary'))
    return node ? textOf(node) : ''
  }
  const moreToggleOf = (tree) => walk(tree).find(
    (n) => n.type === 'button' && nodeHasClass(n, 'dqp-more-toggle'),
  )
  const moreBodyOf = (tree) => walk(tree).find((n) => n.props?.id === 'dqp-more-body')
  const simOf = (tree) => walk(tree).find(
    (n) => n.type === 'button' && nodeHasClass(n, 'dqp-preview-sim'),
  )

  async function makeFreshInstance(options = {}) {
    const store = new Map(Object.entries(options.storage ?? {}))
    const localStorage = {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    }
    const box = {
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
    let requested = null
    if (options.hostConfig) {
      box.fetch = (path) => {
        requested = path
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ config: options.hostConfig }) })
      }
    }
    box.window.__ModuleLoader__ = { load: (spec) => { box._spec = spec } }
    vm.createContext(box)
    vm.runInContext(SOURCE, box, { filename: 'client.js' })
    const plug = box._spec.factory(box.require)
    const regs = []
    plug.apply({
      effect(fn) {
        fn()
        return () => {}
      },
      locale: {
        register(ns, dicts) {
          box._dicts = dicts
          return () => {}
        },
        bind() {
          return (key) => box._dicts.zh[key] ?? key
        },
      },
      slots: {
        entries: () => [],
        inject(key, install) {
          install()
        },
        register(options2, component) {
          regs.push({ options: options2, component })
          return () => {}
        },
      },
    })
    // Let the Host Config fetch chain settle before rendering.
    await new Promise((resolve) => setTimeout(resolve, 0))
    const dict = box._dicts.zh
    return {
      store,
      localStorage,
      manager: regs.find((r) => r.options.name === 'settings.section').component,
      dock: regs.find((r) => r.options.name === 'conversation.composer.dock').component,
      t: (key) => dict[key] ?? key,
      requested: () => requested,
    }
  }

  const settingsTreeOf = (instance, name) => {
    const props = { t: instance.t }
    let tree = render(name, instance.manager, props)
    if (tabButton(tree, 'settings').props['aria-selected'] !== true) {
      tabButton(tree, 'settings').props.onClick()
      tree = render(name, instance.manager, props)
    }
    return tree
  }
  const rerenderManager = (instance, name) => render(name, instance.manager, { t: instance.t })

  /* -- tabs: default phrases, hidden panels, switching and keyboard -- */

  const tabBase = await makeFreshInstance()
  const tabTree = render('refactor-tabs', tabBase.manager, { t: tabBase.t })
  const tabsRootOf = (tree) => walk(tree).find((n) => n.type === 'div' && nodeHasClass(n, 'dqp-tabs'))
  const panelOf = (tree, which) => walk(tree).find((n) => n.props?.id === 'dqp-panel-' + which)
  let tabsRoot = tabsRootOf(tabTree)
  assert.ok(tabsRoot, 'the manager renders its top-level tabs')
  assert.equal(tabsRoot.props.role, 'tablist', 'the tab strip is a tablist')
  assert.equal(tabsRoot.props['aria-label'], tabBase.t('manager.tabsLabel'), 'the tablist carries its localized label')
  assert.equal(tabsRoot.props['data-tab'], 'phrases', 'the manager defaults to the phrases tab')
  assert.equal(nodesWithClass(tabsRoot, 'dqp-tab-thumb').length, 1, 'the tab strip keeps its sliding thumb')
  assert.equal(nodesWithClass(tabsRoot, 'dqp-tab').length, 2, 'the tab strip offers exactly two tabs')
  const phrasesTab = tabButton(tabTree, 'phrases')
  const settingsTab = tabButton(tabTree, 'settings')
  assert.equal(phrasesTab.props.role, 'tab')
  assert.equal(settingsTab.props.role, 'tab')
  assert.equal(phrasesTab.props['aria-selected'], true, 'phrases is selected by default')
  assert.equal(settingsTab.props['aria-selected'], false, 'settings is not selected by default')
  assert.equal(phrasesTab.props['aria-controls'], 'dqp-panel-phrases', 'phrases tab controls the phrases panel')
  assert.equal(settingsTab.props['aria-controls'], 'dqp-panel-settings', 'settings tab controls the settings panel')
  assert.equal(phrasesTab.props.tabIndex, 0, 'the selected tab is in the tab order')
  assert.equal(settingsTab.props.tabIndex, -1, 'the unselected tab is out of the tab order')
  assert.equal(textOf(phrasesTab), tabBase.t('manager.tabPhrases'))
  assert.equal(textOf(settingsTab), tabBase.t('manager.tabSettings'))
  const phrasesPanel0 = panelOf(tabTree, 'phrases')
  const settingsPanel0 = panelOf(tabTree, 'settings')
  assert.ok(phrasesPanel0 && settingsPanel0, 'both tab panels stay mounted')
  assert.equal(phrasesPanel0.props.role, 'tabpanel')
  assert.equal(settingsPanel0.props.role, 'tabpanel')
  assert.equal(phrasesPanel0.props['aria-labelledby'], 'dqp-tab-phrases')
  assert.equal(settingsPanel0.props['aria-labelledby'], 'dqp-tab-settings')
  assert.equal(phrasesPanel0.props.hidden, false, 'the phrases panel is visible by default')
  assert.equal(settingsPanel0.props.hidden, true, 'the settings panel is hidden by default')
  assert.ok(walk(phrasesPanel0).some((n) => nodeHasClass(n, 'dqp-list')), 'the phrases panel keeps its list')
  assert.ok(walk(settingsPanel0).some((n) => nodeHasClass(n, 'dqp-settings-card')), 'the settings panel keeps its card')
  const sticky0 = walk(tabTree).find((n) => n.type === 'div' && nodeHasClass(n, 'dqp-sticky'))
  assert.ok(sticky0, 'the head is wrapped in the sticky region')
  assert.ok(walk(sticky0).some((n) => nodeHasClass(n, 'dqp-tabs')), 'the tabs live in the sticky head')
  assert.equal(previewCardOf(tabTree), undefined, 'the preview does not render on the phrases tab')
  assert.equal(previewRowOf(tabTree), undefined, 'no preview row renders on the phrases tab')

  settingsTab.props.onClick()
  let tabSwitchTree = rerenderManager(tabBase, 'refactor-tabs')
  tabsRoot = tabsRootOf(tabSwitchTree)
  assert.equal(tabsRoot.props['data-tab'], 'settings', 'clicking settings switches the tab strip')
  assert.equal(tabButton(tabSwitchTree, 'phrases').props['aria-selected'], false)
  assert.equal(tabButton(tabSwitchTree, 'settings').props['aria-selected'], true)
  assert.equal(tabButton(tabSwitchTree, 'phrases').props.tabIndex, -1)
  assert.equal(tabButton(tabSwitchTree, 'settings').props.tabIndex, 0)
  assert.equal(panelOf(tabSwitchTree, 'phrases').props.hidden, true, 'switching hides the phrases panel')
  assert.equal(panelOf(tabSwitchTree, 'settings').props.hidden, false, 'switching reveals the settings panel')
  assert.ok(panelOf(tabSwitchTree, 'phrases') && panelOf(tabSwitchTree, 'settings'), 'both panels stay mounted after switching')
  const stickySettings = walk(tabSwitchTree).find((n) => n.type === 'div' && nodeHasClass(n, 'dqp-sticky'))
  const stickySettingsNodes = walk(stickySettings)
  assert.ok(stickySettingsNodes.some((n) => nodeHasClass(n, 'dqp-preview-card')), 'the preview lives in the settings sticky head')
  assert.ok(
    stickySettingsNodes.findIndex((n) => nodeHasClass(n, 'dqp-tabs')) <
      stickySettingsNodes.findIndex((n) => nodeHasClass(n, 'dqp-preview-card')),
    'the preview follows the tabs in the sticky head',
  )
  assert.ok(previewCardOf(tabSwitchTree), 'the preview mounts only on the settings tab')
  tabButton(tabSwitchTree, 'phrases').props.onClick()
  tabSwitchTree = rerenderManager(tabBase, 'refactor-tabs')
  assert.equal(tabsRootOf(tabSwitchTree).props['data-tab'], 'phrases')
  assert.equal(panelOf(tabSwitchTree, 'phrases').props.hidden, false)
  assert.equal(panelOf(tabSwitchTree, 'settings').props.hidden, true)
  assert.equal(previewCardOf(tabSwitchTree), undefined, 'returning to phrases unmounts the preview again')

  // Keyboard navigation follows the ARIA tabs pattern (arrows, Home, End).
  let keyTree = render('refactor-tab-keys', tabBase.manager, { t: tabBase.t })
  let prevented = 0
  const keyEvent = (key) => ({ key, preventDefault() { prevented += 1 } })
  tabButton(keyTree, 'phrases').props.onKeyDown(keyEvent('ArrowRight'))
  assert.equal(prevented, 1, 'an arrow key prevents scrolling')
  keyTree = rerenderManager(tabBase, 'refactor-tab-keys')
  assert.equal(tabButton(keyTree, 'settings').props['aria-selected'], true, 'ArrowRight selects settings')
  tabButton(keyTree, 'settings').props.onKeyDown(keyEvent('ArrowLeft'))
  keyTree = rerenderManager(tabBase, 'refactor-tab-keys')
  assert.equal(tabButton(keyTree, 'phrases').props['aria-selected'], true, 'ArrowLeft selects phrases')
  tabButton(keyTree, 'phrases').props.onKeyDown(keyEvent('End'))
  keyTree = rerenderManager(tabBase, 'refactor-tab-keys')
  assert.equal(tabButton(keyTree, 'settings').props['aria-selected'], true, 'End selects settings')
  tabButton(keyTree, 'settings').props.onKeyDown(keyEvent('Home'))
  keyTree = rerenderManager(tabBase, 'refactor-tab-keys')
  assert.equal(tabButton(keyTree, 'phrases').props['aria-selected'], true, 'Home selects phrases')
  const preventedBefore = prevented
  tabButton(keyTree, 'phrases').props.onKeyDown(keyEvent('Enter'))
  keyTree = rerenderManager(tabBase, 'refactor-tab-keys')
  assert.equal(tabButton(keyTree, 'phrases').props['aria-selected'], true, 'an unrelated key does not switch tabs')
  assert.equal(prevented, preventedBefore, 'an unrelated key is not prevented')

  /* -- all eleven settings: control type, label/help wiring, help toggle, disabled logic -- */

  let fieldTree = settingsTreeOf(tabBase, 'refactor-fields')
  assert.deepEqual(
    fieldsIn(fieldTree).map((n) => n.props['data-setting']),
    settingOrder,
    'all eleven setting fields are present in DOM order',
  )
  for (const [setting, id] of segmentedSettings) {
    const group = selectById(fieldTree, id)
    assert.ok(group, 'segmented control #' + id + ' is reachable for ' + setting)
    assert.equal(group.type, 'select')
  }
  for (const [setting, id] of switchSettings) {
    const sw = switchById(fieldTree, id)
    assert.ok(sw, 'switch #' + id + ' is reachable for ' + setting)
    assert.equal(sw.node.props.role, 'switch')
    assert.equal(sw.props.checked, true, 'switch #' + id + ' starts checked (built-in default)')
  }
  assert.equal(selectById(fieldTree, 'dqp-placement').props.value, 'composer-dock')
  assert.equal(selectById(fieldTree, 'dqp-rowmode').props.value, 'full')
  assert.equal(selectById(fieldTree, 'dqp-density').props.value, 'standard')
  assert.equal(selectById(fieldTree, 'dqp-content').props.value, 'icon')
  assert.equal(selectById(fieldTree, 'dqp-click').props.value, 'send')
  assert.equal(selectById(fieldTree, 'dqp-maxcount').props.value, 'all')
  assert.equal(selectById(fieldTree, 'dqp-overflow').props.value, 'shed')
  for (const setting of settingOrder) {
    assert.equal(helpOf(fieldTree, setting).props.hidden, true, setting + ' help starts hidden')
    assert.equal(infoOf(fieldTree, setting).props['aria-expanded'], false, setting + ' info starts collapsed')
  }

  infoOf(fieldTree, 'placement').props.onClick()
  let helpTree = rerenderManager(tabBase, 'refactor-fields')
  assert.equal(helpOf(helpTree, 'placement').props.hidden, false, 'clicking info opens the placement help')
  assert.equal(infoOf(helpTree, 'placement').props['aria-expanded'], true, 'the info button announces expansion')
  assert.ok(nodeHasClass(infoOf(helpTree, 'placement'), 'dqp-info-open'))
  assert.equal(textOf(helpOf(helpTree, 'placement')), tabBase.t('manager.placementHint'), 'the help shows the real explanation')
  infoOf(helpTree, 'rowMode').props.onClick()
  helpTree = rerenderManager(tabBase, 'refactor-fields')
  assert.equal(helpOf(helpTree, 'placement').props.hidden, true, 'opening another help closes the first')
  assert.equal(infoOf(helpTree, 'placement').props['aria-expanded'], false)
  assert.equal(helpOf(helpTree, 'rowMode').props.hidden, false, 'rowMode help opens')
  assert.equal(infoOf(helpTree, 'rowMode').props['aria-expanded'], true)
  const visibleHelps = walk(fieldTree).filter(
    (n) => n.type === 'div' && nodeHasClass(n, 'dqp-help') && n.props.hidden !== true,
  )
  assert.equal(visibleHelps.length, 0, 'no help is open before the toggles')
  const visibleHelpsNow = walk(helpTree).filter(
    (n) => n.type === 'div' && nodeHasClass(n, 'dqp-help') && n.props.hidden !== true,
  )
  assert.equal(visibleHelpsNow.length, 1, 'at most one help is open at a time')
  assert.equal(textOf(visibleHelpsNow[0]), tabBase.t('manager.rowModeHint'))
  infoOf(helpTree, 'rowMode').props.onClick()
  helpTree = rerenderManager(tabBase, 'refactor-fields')
  assert.ok(
    walk(helpTree).filter((n) => n.type === 'div' && nodeHasClass(n, 'dqp-help') && n.props.hidden !== true).length === 0,
    'clicking the same info toggle closes the help again',
  )
  infoOf(helpTree, 'placement').props.onClick()
  helpTree = rerenderManager(tabBase, 'refactor-fields')
  assert.equal(helpOf(helpTree, 'placement').props.hidden, false)
  tabButton(helpTree, 'phrases').props.onClick()
  helpTree = rerenderManager(tabBase, 'refactor-fields')
  tabButton(helpTree, 'settings').props.onClick()
  helpTree = rerenderManager(tabBase, 'refactor-fields')
  assert.equal(helpOf(helpTree, 'placement').props.hidden, true, 'switching tabs closes any open help')
  assert.equal(infoOf(helpTree, 'placement').props['aria-expanded'], false)

  const allEnabled = (tree) => {
    for (const [, id] of segmentedSettings) {
      assert.equal(selectById(tree, id).props.disabled, false, 'segmented #' + id + ' is enabled')
    }
    for (const [, id] of switchSettings) {
      assert.equal(switchById(tree, id).props.disabled, false, 'switch #' + id + ' is enabled')
    }
  }
  allEnabled(helpTree)
  selectById(helpTree, 'dqp-rowmode').props.onChange({ target: { value: 'hidden' } })
  let disabledTree = rerenderManager(tabBase, 'refactor-fields')
  for (const id of ['dqp-density', 'dqp-content', 'dqp-maxcount', 'dqp-overflow']) {
    assert.equal(selectById(disabledTree, id).props.disabled, true, 'hidden row disables #' + id)
  }
  for (const id of ['dqp-border', 'dqp-autohide', 'dqp-manage', 'dqp-collapseentry']) {
    assert.equal(switchById(disabledTree, id).props.disabled, true, 'hidden row disables switch #' + id)
  }
  assert.equal(selectById(disabledTree, 'dqp-placement').props.disabled, false, 'placement stays enabled')
  assert.equal(selectById(disabledTree, 'dqp-rowmode').props.disabled, false, 'row mode stays enabled so it can be restored')
  assert.equal(selectById(disabledTree, 'dqp-click').props.disabled, false, 'click mode stays enabled')
  const disabledPanel = walk(disabledTree).find((n) => n.props?.id === 'dqp-panel-settings')
  assert.ok(walk(disabledPanel).some((n) => nodeHasClass(n, 'dqp-notice')), 'hidden mode explains the inactive options')
  const noticeAction = walk(disabledPanel).find((n) => n.type === 'button' && nodeHasClass(n, 'dqp-notice-action'))
  assert.ok(noticeAction, 'the notice offers the restore action')
  noticeAction.props.onClick()
  disabledTree = rerenderManager(tabBase, 'refactor-fields')
  assert.equal(selectById(disabledTree, 'dqp-rowmode').props.value, 'full', 'the notice action restores full mode')
  allEnabled(disabledTree)
  selectById(disabledTree, 'dqp-rowmode').props.onChange({ target: { value: 'pill' } })
  disabledTree = rerenderManager(tabBase, 'refactor-fields')
  for (const id of ['dqp-density', 'dqp-content', 'dqp-maxcount', 'dqp-overflow']) {
    assert.equal(selectById(disabledTree, id).props.disabled, true, 'pill row disables #' + id)
  }
  assert.equal(switchById(disabledTree, 'dqp-collapseentry').props.disabled, true, 'pill row disables the collapse-entry switch')
  for (const id of ['dqp-border', 'dqp-autohide', 'dqp-manage']) {
    assert.equal(switchById(disabledTree, id).props.disabled, false, 'pill row leaves switch #' + id + ' enabled')
  }
  selectById(disabledTree, 'dqp-rowmode').props.onChange({ target: { value: 'full' } })
  disabledTree = rerenderManager(tabBase, 'refactor-fields')
  allEnabled(disabledTree)

  /* -- changed markers, per-row reset, reset-all bar and two-step reset -- */

  const changedBase = await makeFreshInstance()
  const CHANGED_NAME = 'refactor-changed'
  let changedTree = settingsTreeOf(changedBase, CHANGED_NAME)
  assert.deepEqual(changedOf(changedTree), [], 'a fresh manager has no changed markers')
  assert.equal(nodesWithClass(changedTree, 'dqp-changed-dot').length, 0, 'no changed dots at defaults')
  assert.equal(nodesWithClass(changedTree, 'dqp-reset').length, 0, 'no per-row reset buttons at defaults')
  assert.equal(settingsBarOf(changedTree), undefined, 'the reset-all bar is absent at defaults')

  selectById(changedTree, 'dqp-placement').props.onChange({ target: { value: 'tool-right' } })
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.placement.v1'), 'tool-right')
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.deepEqual(changedOf(changedTree), ['placement'], 'only placement is marked changed')
  assert.equal(nodesWithClass(fieldOf(changedTree, 'placement'), 'dqp-changed-dot').length, 1, 'the placement row shows a changed dot')
  const placementReset = resetOf(changedTree, 'placement')
  assert.ok(placementReset, 'the changed placement row shows its reset button')
  assert.equal(textOf(placementReset).trim(), changedBase.t('manager.resetOne'), 'the per-row reset uses the localized label')
  assert.equal(
    placementReset.props['aria-label'],
    changedBase.t('manager.resetOne') + ': ' + changedBase.t('manager.placement'),
    'the per-row reset announces its localized action with the setting row name',
  )
  let bar = settingsBarOf(changedTree)
  assert.ok(bar, 'the reset-all bar appears when one setting differs')
  assert.equal(
    textOf(walk(bar).find((n) => nodeHasClass(n, 'dqp-settings-changed'))),
    changedBase.t('manager.changedCount').replace('{n}', '1'),
    'the reset-all bar reports one changed setting',
  )
  assert.equal(
    textOf(walk(bar).find((n) => n.type === 'button')).trim(),
    changedBase.t('manager.resetSettings'),
    'the reset-all bar offers reset settings',
  )
  placementReset.props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.placement.v1'), null, 'per-row reset drops the stored key')
  assert.equal(selectById(changedTree, 'dqp-placement').props.value, 'composer-dock', 'per-row reset returns the built-in default')
  assert.deepEqual(changedOf(changedTree), [], 'the placement marker clears after reset')
  assert.equal(settingsBarOf(changedTree), undefined, 'the reset-all bar disappears once nothing differs')

  // Row mode owns three keys; resetting it clears all three and returns to full.
  selectById(changedTree, 'dqp-rowmode').props.onChange({ target: { value: 'pill' } })
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  selectById(changedTree, 'dqp-rowmode').props.onChange({ target: { value: 'group' } })
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  selectById(changedTree, 'dqp-rowmode').props.onChange({ target: { value: 'hidden' } })
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.hidden.v1'), '1', 'hidden mode stores the hidden key')
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.collapsed.v1'), '0', 'the fold key is left at 0')
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.rowstyle.v1'), 'group', 'the row style key stores group')
  assert.deepEqual(changedOf(changedTree), ['rowMode'])
  assert.equal(
    resetOf(changedTree, 'rowMode').props['aria-label'],
    changedBase.t('manager.resetOne') + ': ' + changedBase.t('manager.rowMode'),
    'the row-mode reset names its row in aria-label',
  )
  resetOf(changedTree, 'rowMode').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.hidden.v1'), null, 'row-mode reset clears hidden.v1')
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.collapsed.v1'), null, 'row-mode reset clears collapsed.v1')
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.rowstyle.v1'), null, 'row-mode reset clears rowstyle.v1')
  assert.equal(selectById(changedTree, 'dqp-rowmode').props.value, 'full', 'row-mode reset returns to the full row')
  assert.deepEqual(changedOf(changedTree), [])
  assert.equal(settingsBarOf(changedTree), undefined)

  switchById(changedTree, 'dqp-border').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.border.v1'), 'none', 'the border switch stores none')
  assert.equal(switchById(changedTree, 'dqp-border').props.checked, false)
  assert.deepEqual(changedOf(changedTree), ['border'])
  const borderReset = resetOf(changedTree, 'border')
  assert.ok(borderReset, 'the border row offers a per-row reset')
  assert.equal(
    borderReset.props['aria-label'],
    changedBase.t('manager.resetOne') + ': ' + changedBase.t('manager.showBorder'),
    'the border reset names its row in aria-label',
  )
  borderReset.props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.border.v1'), null, 'border reset clears its key')
  assert.equal(switchById(changedTree, 'dqp-border').props.checked, true, 'border reset restores line (checked)')
  assert.deepEqual(changedOf(changedTree), [])

  switchById(changedTree, 'dqp-manage').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.manage.v1'), 'hidden', 'the manage switch stores hidden')
  assert.equal(switchById(changedTree, 'dqp-manage').props.checked, false)
  assert.deepEqual(changedOf(changedTree), ['manage'])
  const manageReset = resetOf(changedTree, 'manage')
  assert.ok(manageReset, 'the manage row offers a per-row reset')
  assert.equal(
    manageReset.props['aria-label'],
    changedBase.t('manager.resetOne') + ': ' + changedBase.t('manager.showManageEntry'),
    'the manage reset names its row in aria-label',
  )
  manageReset.props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.manage.v1'), null, 'manage reset clears its key')
  assert.equal(switchById(changedTree, 'dqp-manage').props.checked, true, 'manage reset restores the entry')
  assert.deepEqual(changedOf(changedTree), [])

  // A per-row reset touches only its own setting; other changed keys stay.
  selectById(changedTree, 'dqp-density').props.onChange({ target: { value: 'compact' } })
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  switchById(changedTree, 'dqp-border').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.deepEqual(changedOf(changedTree), ['density', 'border'])
  resetOf(changedTree, 'border').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.border.v1'), null, 'border reset clears only border')
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.density.v1'), 'compact', 'border reset leaves density stored')
  assert.deepEqual(changedOf(changedTree), ['density'], 'border reset leaves the density marker')
  resetOf(changedTree, 'density').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.density.v1'), null, 'density reset clears its key')
  assert.deepEqual(changedOf(changedTree), [], 'per-row resets bring the manager back to no changes')

  // Reset-all bar and its two-step confirmation.
  selectById(changedTree, 'dqp-density').props.onChange({ target: { value: 'compact' } })
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  selectById(changedTree, 'dqp-click').props.onChange({ target: { value: 'fill' } })
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.deepEqual(changedOf(changedTree), ['density', 'click'], 'both changes are marked')
  bar = settingsBarOf(changedTree)
  assert.ok(bar)
  assert.equal(
    textOf(walk(bar).find((n) => nodeHasClass(n, 'dqp-settings-changed'))),
    changedBase.t('manager.changedCount').replace('{n}', '2'),
    'the reset-all bar counts both changed settings',
  )
  walk(bar).find((n) => n.type === 'button').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(
    textOf(walk(settingsBarOf(changedTree)).find((n) => n.type === 'button')).trim(),
    changedBase.t('manager.resetSettingsConfirm'),
    'the first click arms the reset-all confirmation',
  )
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.density.v1'), 'compact', 'arming does not reset yet')
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.click.v1'), 'fill', 'arming leaves the second change too')
  walk(settingsBarOf(changedTree)).find((n) => n.type === 'button').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.density.v1'), null, 'reset-all drops the density key')
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.click.v1'), null, 'reset-all drops the click key')
  assert.equal(selectById(changedTree, 'dqp-density').props.value, 'standard')
  assert.equal(selectById(changedTree, 'dqp-click').props.value, 'send')
  assert.deepEqual(changedOf(changedTree), [], 'reset-all clears every changed marker')
  assert.equal(settingsBarOf(changedTree), undefined, 'reset-all removes the bar')

  // A setting change while reset-all is armed cancels the confirmation: the
  // next click arms again instead of silently resetting everything.
  selectById(changedTree, 'dqp-density').props.onChange({ target: { value: 'compact' } })
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  const resetAllButton = () => walk(settingsBarOf(changedTree)).find((n) => n.type === 'button')
  resetAllButton().props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(
    textOf(resetAllButton()).trim(),
    changedBase.t('manager.resetSettingsConfirm'),
    'reset-all is armed before the setting change',
  )
  switchById(changedTree, 'dqp-border').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(
    textOf(resetAllButton()).trim(),
    changedBase.t('manager.resetSettings'),
    'changing a setting cancels the armed reset-all confirmation',
  )
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.density.v1'), 'compact', 'cancelling reset-all leaves density changed')
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.border.v1'), 'none', 'the setting change persists normally')
  assert.deepEqual(changedOf(changedTree), ['density', 'border'])

  // A per-row reset also cancels an armed reset-all confirmation.
  resetAllButton().props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(textOf(resetAllButton()).trim(), changedBase.t('manager.resetSettingsConfirm'))
  resetOf(changedTree, 'border').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.border.v1'), null, 'per-row reset still resets its own key')
  assert.equal(changedBase.localStorage.getItem('dsh.quick-phrases.density.v1'), 'compact', 'per-row reset leaves the other changed key')
  assert.equal(
    textOf(resetAllButton()).trim(),
    changedBase.t('manager.resetSettings'),
    'resetting one row cancels the armed reset-all confirmation',
  )
  assert.deepEqual(changedOf(changedTree), ['density'], 'the reset-all was not executed by the row reset')
  resetOf(changedTree, 'density').props.onClick()
  changedTree = rerenderManager(changedBase, CHANGED_NAME)
  assert.deepEqual(changedOf(changedTree), [], 'cleanup per-row reset leaves no changes')
  assert.equal(settingsBarOf(changedTree), undefined)

  /* -- more group: live summary, collapsed by default, toggle -- */

  const moreBase = await makeFreshInstance()
  const MORE_NAME = 'refactor-more'
  let moreTree = settingsTreeOf(moreBase, MORE_NAME)
  const expectedMore = (entry, fold, max, overflow) => [
    moreBase.t('manager.moreEntry') + ' ' + entry,
    moreBase.t('manager.moreFold') + ' ' + fold,
    moreBase.t('manager.moreMax') + ' ' + max,
    moreBase.t('manager.moreOverflow') + ' ' + overflow,
  ].join(' · ')
  assert.equal(
    moreSummaryOf(moreTree),
    expectedMore(
      moreBase.t('manager.collapseEntryShow'),
      moreBase.t('manager.collapseEntryShow'),
      moreBase.t('manager.maxCountAll'),
      moreBase.t('manager.overflowShed'),
    ),
    'the more summary starts from the built-in defaults',
  )
  assert.equal(moreToggleOf(moreTree).props['aria-expanded'], false, 'the more group starts closed')
  assert.equal(moreBodyOf(moreTree).props.hidden, true, 'the closed more body is mounted hidden')
  assert.deepEqual(
    walk(moreBodyOf(moreTree)).filter((n) => n.type === 'div' && nodeHasClass(n, 'dqp-field')).map((n) => n.props['data-setting']),
    ['manage', 'collapse', 'maxCount', 'overflow'],
    'the more body holds its four fields',
  )
  assert.ok(walk(moreToggleOf(moreTree)).some((n) => nodeHasClass(n, 'dqp-chevron')), 'the more toggle has a chevron')

  switchById(moreTree, 'dqp-manage').props.onClick()
  moreTree = rerenderManager(moreBase, MORE_NAME)
  assert.equal(
    moreSummaryOf(moreTree),
    expectedMore(
      moreBase.t('manager.collapseEntryHide'),
      moreBase.t('manager.collapseEntryShow'),
      moreBase.t('manager.maxCountAll'),
      moreBase.t('manager.overflowShed'),
    ),
    'hiding the manage entry updates the summary live',
  )
  assert.equal(moreToggleOf(moreTree).props['aria-expanded'], false, 'changing a value does not auto-open the more group')
  assert.equal(moreBodyOf(moreTree).props.hidden, true)

  switchById(moreTree, 'dqp-collapseentry').props.onClick()
  moreTree = rerenderManager(moreBase, MORE_NAME)
  selectById(moreTree, 'dqp-maxcount').props.onChange({ target: { value: '3' } })
  moreTree = rerenderManager(moreBase, MORE_NAME)
  assert.equal(
    moreSummaryOf(moreTree),
    expectedMore(
      moreBase.t('manager.collapseEntryHide'),
      moreBase.t('manager.collapseEntryHide'),
      '3',
      moreBase.t('manager.overflowShed'),
    ),
    'hiding the fold entry and capping max count update the summary live',
  )
  selectById(moreTree, 'dqp-overflow').props.onChange({ target: { value: 'wrap' } })
  moreTree = rerenderManager(moreBase, MORE_NAME)
  assert.equal(
    moreSummaryOf(moreTree),
    expectedMore(
      moreBase.t('manager.collapseEntryHide'),
      moreBase.t('manager.collapseEntryHide'),
      '3',
      moreBase.t('manager.overflowWrap'),
    ),
    'changing overflow updates the summary live',
  )
  assert.equal(moreBodyOf(moreTree).props.hidden, true, 'live summary updates leave the body closed')
  assert.equal(moreToggleOf(moreTree).props['aria-controls'], 'dqp-more-body')
  moreToggleOf(moreTree).props.onClick()
  moreTree = rerenderManager(moreBase, MORE_NAME)
  assert.equal(moreToggleOf(moreTree).props['aria-expanded'], true, 'clicking the more toggle opens the group')
  assert.equal(moreBodyOf(moreTree).props.hidden, false, 'the open more body drops hidden')
  assert.equal(nodesWithClass(moreToggleOf(moreTree), 'dqp-chevron-on').length, 1, 'the open toggle flips its chevron')
  assert.ok(nodesWithClass(moreToggleOf(moreTree), 'dqp-chevron-on').every((n) => nodeHasClass(n, 'dqp-chevron')))
  moreToggleOf(moreTree).props.onClick()
  moreTree = rerenderManager(moreBase, MORE_NAME)
  assert.equal(moreToggleOf(moreTree).props['aria-expanded'], false, 'clicking again closes the group')
  assert.equal(moreBodyOf(moreTree).props.hidden, true)
  assert.equal(nodesWithClass(moreToggleOf(moreTree), 'dqp-chevron-on').length, 0, 'the closed toggle drops the flipped chevron')
  assert.ok(moreSummaryOf(moreTree).includes(moreBase.t('manager.overflowWrap')), 'closing keeps the current values in the summary')

  /* -- preview: mock composer per placement, simulated typing, hidden note, mode summary -- */

  const previewBase = await makeFreshInstance()
  const PREVIEW_NAME = 'refactor-preview'
  let pvTree = settingsTreeOf(previewBase, PREVIEW_NAME)
  const stageOf = (tree) => walk(tree).find((n) => n.type === 'div' && nodeHasClass(n, 'dqp-preview-stage'))
  let stage = stageOf(pvTree)
  assert.ok(stage, 'the preview card renders a preview stage')
  assert.ok(nodesWithClass(stage, 'dqp-mock').length === 1, 'the stage renders one mock composer')
  assert.ok(nodesWithClass(stage, 'dqp-mock-card').length === 1, 'the mock composer draws its card')
  assert.ok(nodesWithClass(stage, 'dqp-mock-input').length === 1, 'the mock composer draws its input')
  assert.ok(nodesWithClass(stage, 'dqp-mock-line').length === 1, 'the mock composer draws its placeholder line')
  assert.ok(nodesWithClass(stage, 'dqp-mock-caret').length === 1, 'the mock composer draws its caret')
  assert.equal(nodesWithClass(stage, 'dqp-mock-dot').length, 3, 'the non-tool mock toolbar shows its three decorative dots')
  assert.equal(
    nodesWithClass(stage, 'dqp-mock-input').map((n) => n.props['aria-hidden'])[0],
    true,
    'the decorative mock input is hidden from assistive tech',
  )
  assert.ok(previewRowOf(pvTree), 'the read-only preview row stays .dqp-preview-row')
  const previewCard = previewCardOf(pvTree)
  assert.ok(previewCard, 'the preview card is present on the settings tab')
  assert.equal(previewCard.props['aria-label'], previewBase.t('manager.previewTitle'))
  assert.equal(previewCard.props.title, previewBase.t('manager.previewNote'))
  assert.equal(
    previewModeTextOf(pvTree),
    previewBase.t('manager.placementDock') + ' · ' + previewBase.t('manager.rowModeFull'),
    'the mode summary names the effective placement and row mode',
  )
  let stageNodes = walk(stage)
  assert.ok(
    stageNodes.findIndex((n) => nodeHasClass(n, 'dqp-mock-card')) <
      stageNodes.findIndex((n) => nodeHasClass(n, 'dqp-preview-row')),
    'composer-dock places the preview row below the mock composer',
  )

  let sim = simOf(pvTree)
  assert.ok(sim, 'the preview head offers a simulate-typing switch')
  assert.equal(sim.props.role, 'switch')
  assert.equal(sim.props['aria-checked'], false)
  assert.equal(sim.props.title, previewBase.t('manager.previewNote'))
  assert.equal(
    textOf(walk(sim).find((n) => n.type === 'span' && nodeHasClass(n, 'dqp-preview-sim-label'))),
    previewBase.t('manager.previewSimulate'),
    'the simulate switch is labelled',
  )
  const simDecor = walk(sim).find((n) => nodeHasClass(n, 'dqp-switch'))
  assert.ok(simDecor, 'the simulate switch draws a switch track')
  assert.equal(simDecor.props['aria-hidden'], true)
  assert.equal(simDecor.props['aria-checked'], false)
  sim.props.onClick()
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  sim = simOf(pvTree)
  assert.equal(sim.props['aria-checked'], true, 'clicking the simulate switch checks it')
  assert.ok(
    nodeHasClass(walk(pvTree).find((n) => n.type === 'div' && nodeHasClass(n, 'dqp-mock')), 'dqp-mock-typing'),
    'simulated typing puts the mock composer in its typing state',
  )
  assert.equal(
    previewModeTextOf(pvTree),
    previewBase.t('manager.placementDock') + ' · ' + previewBase.t('manager.rowModePill'),
    'simulated typing under auto-fold changes the effective mode summary to pill',
  )
  let previewRow = previewRowOf(pvTree)
  assert.ok(previewRow)
  let rowChips = walk(previewRow).filter((n) => n.type === 'span' && nodeHasClass(n, 'dqp-chip'))
  assert.equal(rowChips.length, 1, 'simulated typing folds the preview row into one pill')
  assert.ok(nodeHasClass(rowChips[0], 'dqp-pill'), 'the folded preview chip is the pill')
  assert.equal(nodesWithClass(previewRow, 'dqp-preview-more').length, 0)

  // Auto-hide=keep leaves the full row while simulated typing still styles the mock.
  switchById(pvTree, 'dqp-autohide').props.onClick()
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  assert.equal(switchById(pvTree, 'dqp-autohide').props.checked, false)
  assert.ok(
    nodeHasClass(walk(pvTree).find((n) => n.type === 'div' && nodeHasClass(n, 'dqp-mock')), 'dqp-mock-typing'),
    'the mock keeps its typing state while auto-hide is off',
  )
  assert.equal(
    previewModeTextOf(pvTree),
    previewBase.t('manager.placementDock') + ' · ' + previewBase.t('manager.rowModeFull'),
    'with auto-fold off the effective mode stays full under simulated typing',
  )
  previewRow = previewRowOf(pvTree)
  rowChips = walk(previewRow).filter((n) => n.type === 'span' && nodeHasClass(n, 'dqp-chip'))
  assert.ok(rowChips.length >= 3, 'auto-fold off keeps the full preview row')
  assert.ok(!rowChips.some((n) => nodeHasClass(n, 'dqp-pill')), 'no pill is rendered when auto-fold is off')
  switchById(pvTree, 'dqp-autohide').props.onClick()
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  assert.equal(switchById(pvTree, 'dqp-autohide').props.checked, true)
  simOf(pvTree).props.onClick()
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  assert.equal(simOf(pvTree).props['aria-checked'], false, 'the simulate switch toggles back off')
  assert.equal(
    previewModeTextOf(pvTree),
    previewBase.t('manager.placementDock') + ' · ' + previewBase.t('manager.rowModeFull'),
  )

  // Hidden row: the preview explains it and a simulated draft cannot revive it.
  selectById(pvTree, 'dqp-rowmode').props.onChange({ target: { value: 'hidden' } })
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  assert.equal(previewRowOf(pvTree), undefined, 'a hidden row renders no preview row')
  const offNote = walk(pvTree).find((n) => n.type === 'div' && nodeHasClass(n, 'dqp-preview-off'))
  assert.ok(offNote, 'a hidden row shows the preview-hidden note')
  assert.ok(textOf(offNote).includes(previewBase.t('manager.previewHidden')))
  assert.equal(
    previewModeTextOf(pvTree),
    previewBase.t('manager.placementDock') + ' · ' + previewBase.t('manager.rowModeHidden'),
    'the mode summary reflects hidden',
  )
  assert.ok(simOf(pvTree), 'the simulate switch stays in the preview head while hidden')
  simOf(pvTree).props.onClick()
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  assert.equal(previewRowOf(pvTree), undefined, 'simulated typing cannot resurrect a hidden row')
  assert.equal(
    previewModeTextOf(pvTree),
    previewBase.t('manager.placementDock') + ' · ' + previewBase.t('manager.rowModeHidden'),
  )
  simOf(pvTree).props.onClick()
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  selectById(pvTree, 'dqp-rowmode').props.onChange({ target: { value: 'full' } })
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  assert.ok(previewRowOf(pvTree), 'restoring full mode brings the preview row back')

  // Placement changes move the real row relative to the mock composer.
  selectById(pvTree, 'dqp-placement').props.onChange({ target: { value: 'input-dock' } })
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  assert.equal(
    previewModeTextOf(pvTree),
    previewBase.t('manager.placementTop') + ' · ' + previewBase.t('manager.rowModeFull'),
    'the mode summary reflects the above-composer placement',
  )
  stage = stageOf(pvTree)
  assert.ok(nodesWithClass(stage, 'dqp-mock-stack').length === 1, 'input-dock previews inside the stack')
  assert.equal(nodesWithClass(stage, 'dqp-mock-card').length, 1, 'the mock composer is present for input-dock')
  stageNodes = walk(stage)
  assert.ok(
    stageNodes.indexOf(previewRowOf(pvTree)) <
      stageNodes.findIndex((n) => nodeHasClass(n, 'dqp-mock-card')),
    'input-dock places the preview row above the mock composer',
  )
  assert.equal(nodesWithClass(stage, 'dqp-mock-dot').length, 3)

  selectById(pvTree, 'dqp-placement').props.onChange({ target: { value: 'tool-right' } })
  pvTree = rerenderManager(previewBase, PREVIEW_NAME)
  assert.equal(
    previewModeTextOf(pvTree),
    previewBase.t('manager.placementTool') + ' · ' + previewBase.t('manager.rowModeFull'),
    'the mode summary reflects the tool-row placement',
  )
  stage = stageOf(pvTree)
  assert.equal(nodesWithClass(stage, 'dqp-mock-stack').length, 0, 'tool-right renders the mock composer directly')
  assert.equal(nodesWithClass(stage, 'dqp-mock-card').length, 1, 'the mock composer is present for tool-right')
  assert.equal(nodesWithClass(stage, 'dqp-mock-dot').length, 0, 'the tool-row mock toolbar has no decorative dots')
  const tools = walk(stage).find((n) => n.type === 'div' && nodeHasClass(n, 'dqp-mock-tools'))
  assert.ok(tools, 'the tool-right mock has a toolbar')
  assert.ok(walk(tools).some((n) => n.type === 'div' && nodeHasClass(n, 'dqp-mock-row')),
    'the tool-row toolbar holds the mock row wrapper')
  const toolRow = previewRowOf(pvTree)
  assert.ok(nodeHasClass(toolRow, 'dqp-dock-tool'), 'the tool-right preview row uses the compact row variant')
  assert.ok(walk(tools).some((n) => n.type === 'span' && nodeHasClass(n, 'dqp-mock-spacer')), 'the toolbar mock pushes the row right')

  /* -- Host Config defaults: compare markers against effective defaults and reset back to them -- */

  const HOST_KEYS = {
    placement: 'dsh.quick-phrases.placement.v1',
    click: 'dsh.quick-phrases.click.v1',
    border: 'dsh.quick-phrases.border.v1',
    manage: 'dsh.quick-phrases.manage.v1',
    autoHide: 'dsh.quick-phrases.autohide.v1',
    density: 'dsh.quick-phrases.density.v1',
    content: 'dsh.quick-phrases.content.v1',
    maxCount: 'dsh.quick-phrases.maxcount.v1',
    overflow: 'dsh.quick-phrases.overflow.v1',
    collapse: 'dsh.quick-phrases.collapseentry.v1',
    hidden: 'dsh.quick-phrases.hidden.v1',
    collapsed: 'dsh.quick-phrases.collapsed.v1',
    rowStyle: 'dsh.quick-phrases.rowstyle.v1',
  }
  const hostConfig = {
    placement: 'input-dock',
    click: 'fill',
    rowMode: 'group',
    border: 'none',
    manage: 'hidden',
    autoHide: 'keep',
    density: 'compact',
    content: 'both',
    maxCount: '3',
    overflow: 'wrap',
    collapse: 'hide',
  }
  const hostBase = await makeFreshInstance({ hostConfig })
  assert.equal(hostBase.requested(), '/plugins/dsh-quick-phrases/config', 'the fresh instance reads Host Config')
  const HOST_NAME = 'refactor-host'
  let hostTree = settingsTreeOf(hostBase, HOST_NAME)
  assert.equal(selectById(hostTree, 'dqp-placement').props.value, 'input-dock', 'Host placement applies when unset')
  assert.equal(selectById(hostTree, 'dqp-click').props.value, 'fill', 'Host click mode applies when unset')
  assert.equal(selectById(hostTree, 'dqp-rowmode').props.value, 'group', 'Host rowMode applies when unset')
  assert.equal(switchById(hostTree, 'dqp-border').props.checked, false, 'Host border=none applies when unset')
  assert.equal(switchById(hostTree, 'dqp-autohide').props.checked, false, 'Host autoHide=keep applies when unset')
  assert.equal(switchById(hostTree, 'dqp-manage').props.checked, false, 'Host manage=hidden applies when unset')
  assert.equal(selectById(hostTree, 'dqp-density').props.value, 'compact', 'Host density applies when unset')
  assert.equal(selectById(hostTree, 'dqp-content').props.value, 'both', 'Host content applies when unset')
  assert.equal(selectById(hostTree, 'dqp-maxcount').props.value, '3', 'Host maxCount applies when unset')
  assert.equal(selectById(hostTree, 'dqp-overflow').props.value, 'wrap', 'Host overflow applies when unset')
  assert.equal(switchById(hostTree, 'dqp-collapseentry').props.checked, false, 'Host collapse=hide applies when unset')
  assert.deepEqual(changedOf(hostTree), [], 'Host Config values are the effective defaults, not changed markers')
  assert.equal(nodesWithClass(hostTree, 'dqp-reset').length, 0, 'no per-row reset buttons when values equal Host Config')
  assert.equal(settingsBarOf(hostTree), undefined, 'no reset-all bar when values equal Host Config')
  assert.equal(
    moreSummaryOf(hostTree),
    [
      hostBase.t('manager.moreEntry') + ' ' + hostBase.t('manager.collapseEntryHide'),
      hostBase.t('manager.moreFold') + ' ' + hostBase.t('manager.collapseEntryHide'),
      hostBase.t('manager.moreMax') + ' 3',
      hostBase.t('manager.moreOverflow') + ' ' + hostBase.t('manager.overflowWrap'),
    ].join(' · '),
    'the more summary reflects the Host Config defaults',
  )

  // Per-row resets fall back to the Host Config value, not the built-in one.
  selectById(hostTree, 'dqp-placement').props.onChange({ target: { value: 'composer-dock' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.deepEqual(changedOf(hostTree), ['placement'])
  resetOf(hostTree, 'placement').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.placement), null, 'Host-aware placement reset drops the stored key')
  assert.equal(selectById(hostTree, 'dqp-placement').props.value, 'input-dock', 'placement reset falls back to Host Config input-dock')
  assert.deepEqual(changedOf(hostTree), [])

  switchById(hostTree, 'dqp-border').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.equal(switchById(hostTree, 'dqp-border').props.checked, true, 'flipping border from Host none stores line')
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.border), 'line')
  assert.deepEqual(changedOf(hostTree), ['border'])
  resetOf(hostTree, 'border').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.border), null)
  assert.equal(switchById(hostTree, 'dqp-border').props.checked, false, 'border reset falls back to Host Config none')
  assert.deepEqual(changedOf(hostTree), [])

  switchById(hostTree, 'dqp-manage').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.equal(switchById(hostTree, 'dqp-manage').props.checked, true, 'flipping manage from Host hidden stores icon')
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.manage), 'icon')
  assert.deepEqual(changedOf(hostTree), ['manage'])
  resetOf(hostTree, 'manage').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.manage), null)
  assert.equal(switchById(hostTree, 'dqp-manage').props.checked, false, 'manage reset falls back to Host Config hidden')
  assert.deepEqual(changedOf(hostTree), [])

  // Row mode reset clears all three keys and falls back to Host rowMode=group.
  selectById(hostTree, 'dqp-rowmode').props.onChange({ target: { value: 'pill' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  selectById(hostTree, 'dqp-rowmode').props.onChange({ target: { value: 'group' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  selectById(hostTree, 'dqp-rowmode').props.onChange({ target: { value: 'hidden' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.hidden), '1')
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.collapsed), '0')
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.rowStyle), 'group')
  assert.deepEqual(changedOf(hostTree), ['rowMode'])
  resetOf(hostTree, 'rowMode').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.hidden), null, 'Host-aware row-mode reset clears hidden')
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.collapsed), null, 'Host-aware row-mode reset clears collapsed')
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.rowStyle), null, 'Host-aware row-mode reset clears rowstyle')
  assert.equal(selectById(hostTree, 'dqp-rowmode').props.value, 'group', 'row-mode reset falls back to Host Config group')
  assert.deepEqual(changedOf(hostTree), [])

  // Change all eleven settings, then reset-all back to Host Config defaults.
  selectById(hostTree, 'dqp-placement').props.onChange({ target: { value: 'composer-dock' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  selectById(hostTree, 'dqp-click').props.onChange({ target: { value: 'send' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  selectById(hostTree, 'dqp-rowmode').props.onChange({ target: { value: 'full' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  switchById(hostTree, 'dqp-border').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  selectById(hostTree, 'dqp-density').props.onChange({ target: { value: 'standard' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  selectById(hostTree, 'dqp-content').props.onChange({ target: { value: 'text' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  switchById(hostTree, 'dqp-autohide').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  switchById(hostTree, 'dqp-collapseentry').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  selectById(hostTree, 'dqp-maxcount').props.onChange({ target: { value: 'all' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  selectById(hostTree, 'dqp-overflow').props.onChange({ target: { value: 'shed' } })
  hostTree = rerenderManager(hostBase, HOST_NAME)
  switchById(hostTree, 'dqp-manage').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.deepEqual(changedOf(hostTree), settingOrder, 'all eleven settings are marked changed')
  const hostBar = settingsBarOf(hostTree)
  assert.ok(hostBar, 'the reset-all bar appears with all eleven changed')
  assert.equal(
    textOf(walk(hostBar).find((n) => nodeHasClass(n, 'dqp-settings-changed'))),
    hostBase.t('manager.changedCount').replace('{n}', '11'),
    'the reset-all bar counts all eleven changes',
  )
  walk(hostBar).find((n) => n.type === 'button').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  assert.equal(
    textOf(walk(settingsBarOf(hostTree)).find((n) => n.type === 'button')).trim(),
    hostBase.t('manager.resetSettingsConfirm'),
    'reset-all arms its confirmation before touching anything',
  )
  assert.equal(hostBase.localStorage.getItem(HOST_KEYS.density), 'standard', 'arming keeps the changed keys')
  walk(settingsBarOf(hostTree)).find((n) => n.type === 'button').props.onClick()
  hostTree = rerenderManager(hostBase, HOST_NAME)
  for (const key of Object.keys(HOST_KEYS)) {
    assert.equal(hostBase.localStorage.getItem(HOST_KEYS[key]), null, 'reset-all drops stored ' + key)
  }
  assert.equal(selectById(hostTree, 'dqp-placement').props.value, 'input-dock', 'reset-all returns placement to Host Config')
  assert.equal(selectById(hostTree, 'dqp-click').props.value, 'fill', 'reset-all returns click mode to Host Config')
  assert.equal(selectById(hostTree, 'dqp-rowmode').props.value, 'group', 'reset-all returns row mode to Host Config')
  assert.equal(switchById(hostTree, 'dqp-border').props.checked, false, 'reset-all returns border to Host Config none')
  assert.equal(selectById(hostTree, 'dqp-density').props.value, 'compact', 'reset-all returns density to Host Config')
  assert.equal(selectById(hostTree, 'dqp-content').props.value, 'both', 'reset-all returns content to Host Config')
  assert.equal(switchById(hostTree, 'dqp-autohide').props.checked, false, 'reset-all returns auto-hide to Host Config keep')
  assert.equal(switchById(hostTree, 'dqp-collapseentry').props.checked, false, 'reset-all returns collapse entry to Host Config hide')
  assert.equal(selectById(hostTree, 'dqp-maxcount').props.value, '3', 'reset-all returns max count to Host Config')
  assert.equal(selectById(hostTree, 'dqp-overflow').props.value, 'wrap', 'reset-all returns overflow to Host Config')
  assert.equal(switchById(hostTree, 'dqp-manage').props.checked, false, 'reset-all returns manage entry to Host Config hidden')
  assert.deepEqual(changedOf(hostTree), [], 'reset-all clears all changed markers after Host Config fallback')
  assert.equal(settingsBarOf(hostTree), undefined, 'reset-all removes the reset-all bar')

  // Footer no longer renders tip or pinHint, and the save-error class is .dqp-error.
  const footerText = walk(hostTree).filter((n) => n.type === 'p' && nodeHasClass(n, 'dqp-foot')).map((n) => textOf(n)).join('')
  assert.ok(footerText.includes(hostBase.t('manager.savedHint')), 'the saved hint stays in the footer')
  assert.ok(!footerText.includes(hostBase.t('manager.tip')), 'the footer no longer renders manager.tip')
  assert.ok(!walk(hostTree).some((n) => typeof n === 'string' && n === hostBase.t('manager.pinHint')), 'the pin hint is no longer rendered')

  /* -- new i18n keys exist and are non-empty in all seven dictionaries -- */

  for (const key of [
    'manager.tabsLabel', 'manager.tabPhrases', 'manager.tabSettings',
    'manager.more', 'manager.moreEntry', 'manager.moreFold', 'manager.moreMax', 'manager.moreOverflow',
    'manager.helpShow', 'manager.resetOne', 'manager.changedCount',
    'manager.showBorder', 'manager.showManageEntry', 'manager.showCollapseEntry',
    'manager.autoFold', 'manager.previewSimulate', 'manager.previewNote',
  ]) {
    for (const lang of LANGUAGES) {
      const value = dictsSeen[0][lang][key]
      assert.equal(typeof value, 'string', `${lang} dictionary has ${key}`)
      assert.ok(value.trim().length > 0, `${lang} ${key} is non-empty`)
    }
  }
  assert.ok(dictsSeen[0].zh['manager.changedCount'].includes('{n}'), 'zh changedCount keeps its {n} placeholder')
}

console.log('PASS — click-to-send, dock chips, width-fit shedding, folding, four-state row mode including group, phrase icons, complete hiding, manage entry modes, border option, per-phrase hiding, manager CRUD, reorder, persistence, reset and settings jump behave')
console.log('PASS — manager keeps every segmented choice, label, hint, phrase control, preview, count, footer and star link, with a matching @media (max-width:560px) rule set')
console.log('PASS — global/project phrase scopes: project-first chips, isolated CRUD, manager scope tabs, degradation, storage events and seven-dictionary parity behave')
