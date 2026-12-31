/**
 * dsh-quick-phrases — client half.
 *
 * Two surfaces, one phrase list:
 * - A row of chips next to the composer (under it by default; the manager can
 *   move it above the card or into the tool row). Clicking a chip sends that
 *   phrase's 发送内容 (text) right away when the composer is empty, and
 *   inserts it at the caret otherwise; the manager can switch it to
 *   fill-only.
 * - `settings.section`: the management page (add / edit / delete / reorder,
 *   and the display position), where 显示名称 (label) and 发送内容 (text) are
 *   edited as separate fields.
 *
 * The list and the placement live in localStorage, so they are per browser
 * profile and survive restarts without a Host-side service. Keep this file
 * dependency-free: it is served verbatim to the Web page, there is no build step.
 */
window.__ModuleLoader__.load({
  id: 'dsh-quick-phrases',
  factory(require) {
    'use strict'

    var React = require('react')
    var h = React.createElement

    var NS = 'dsh-quick-phrases'
    var STORAGE_KEY = 'dsh.quick-phrases.v1'
    var PROJECTS_KEY = 'dsh.quick-phrases.projects.v1'
    var PROJECT_MODES_KEY = 'dsh.quick-phrases.project-modes.v1'
    var PLACEMENT_KEY = 'dsh.quick-phrases.placement.v1'
    var CLICK_KEY = 'dsh.quick-phrases.click.v1'
    var COLLAPSE_KEY = 'dsh.quick-phrases.collapsed.v1'
    var AUTOHIDE_KEY = 'dsh.quick-phrases.autohide.v1'
    var HIDDEN_KEY = 'dsh.quick-phrases.hidden.v1'
    var MANAGE_KEY = 'dsh.quick-phrases.manage.v1'
    var SECTION_ID = 'quick-phrases'
    var DOCK_ORDER = 5
    var SECTION_ORDER = 26
    var HINT_TIMEOUT_MS = 3600
    var CONFIRM_TIMEOUT_MS = 4000
    var STATUS_TIMEOUT_MS = 2400

    /**
     * Where the phrase row lives. Each value is one composer slot; the manager
     * writes the choice here and every registered row re-evaluates it, so the
     * row moves between slots without an extra round of registration.
     */
    var PLACEMENTS = [
      // `composer.dock` rows sit as flex children of the host's centred dock
      // wrapper alongside siblings such as ContextMeter; keeping `width:auto`
      // lets the host lay them out together. Only `input.dock` needs the card
      // inset geometry.
      { slot: 'conversation.composer.dock', value: 'composer-dock', tag: 'dock', order: DOCK_ORDER, compact: false, inset: false, key: 'manager.placementDock' },
      // `input.dock` rows live outside the card in the composer stack, whose
      // children stretch to the whole column; `inset: true` copies the host's
      // own dock geometry (QueueDock/TodoPanel) so the row lines up with the
      // card instead of hanging off the column's left edge.
      { slot: 'conversation.input.dock', value: 'input-dock', tag: 'top', order: -10, compact: false, inset: true, key: 'manager.placementTop' },
      { slot: 'conversation.input.right', value: 'tool-right', tag: 'tool', order: -5, compact: true, key: 'manager.placementTool' },
    ]
    var DEFAULT_PLACEMENT = PLACEMENTS[0].value

    /**
     * What a chip click does. `send` sends the phrase straight away when the
     * composer is empty (the shortcut case); `fill` only writes it into the
     * draft. Either way a draft that already has content is never thrown away.
     */
    var CLICK_MODES = ['send', 'fill']
    var DEFAULT_CLICK = 'send'

    /**
     * How a project's phrases combine with the global list. `merge` (default)
     * shows project phrases first and global phrases after; `project` shows
     * only the project phrases and falls back to global when the project list
     * is empty. Stored per project; only the non-default `project` value is
     * persisted, so an absent entry means the default merge mode.
     */
    var PROJECT_MODES = ['merge', 'project']
    var DEFAULT_PROJECT_MODE = 'merge'

    /**
     * What happens to the row while the composer already holds text or files.
     * `fold` pulls it down to one small pill (so a draft can still take a phrase
     * at the caret after one click), `keep` leaves the whole row out.
     */
    var AUTO_HIDE_MODES = ['fold', 'keep']
    var DEFAULT_AUTO_HIDE = 'fold'

    /**
     * What the end of the row shows for opening the manager. All rendered
     * modes are now gear-icon pills with the same accessible name; `text` is
     * kept as the stored default for backward compatibility with existing
     * settings, not as a visible text label.
     */
    var MANAGE_MODES = ['text', 'icon', 'hidden']
    var DEFAULT_MANAGE = 'text'

    /**
     * How the surviving phrase chips are drawn. `row` is the classic list of
     * standalone chips; `group` joins them into one contiguous segmented
     * control so a narrow composer can hold more phrases. This is a real stored
     * toggle (`ROW_STYLE_KEY`) because it is orthogonal to visibility: a full
     * row and a folded pill can both own the segmented look.
     */
    var ROW_STYLE_KEY = 'dsh.quick-phrases.rowstyle.v1'
    var ROW_STYLES = ['row', 'group']
    var DEFAULT_ROW_STYLE = 'row'

    /**
     * The setting that exposes the row's visibility toggles plus the
     * button-group style as one segmented choice. `hidden` and `collapsed`
     * still come from their own keys; only `group` needs the extra row-style
     * key, so the old `['0','1']` semantics stay untouched.
     */
    var ROW_MODES = ['full', 'group', 'pill', 'hidden']

    /**
     * Chip outline toggle, orthogonal to row display mode: the full row, button
     * group, and folded pill can each decide whether their chips draw a border.
     * `line` is the historical default so existing users keep the same look
     * after upgrading.
     */
    var BORDER_KEY = 'dsh.quick-phrases.border.v1'
    var BORDER_MODES = ['line', 'none']
    var DEFAULT_BORDER = 'line'

    /* P0 display options: density, chip content, visible count, overflow and
       the collapse entry. Host Config (index.js) seeds these when a key has
       never been written; the Settings page always wins afterwards. */
    var DENSITY_KEY = 'dsh.quick-phrases.density.v1'
    var DENSITY_MODES = ['standard', 'compact', 'comfortable']
    var DEFAULT_DENSITY = 'standard'

    var CONTENT_KEY = 'dsh.quick-phrases.content.v1'
    var CONTENT_MODES = ['text', 'icon', 'both']
    // `icon` is the historical open-row behaviour: an icon replaces the label
    // when one exists, otherwise the caption renders. Keeping it as the default
    // means existing users see no change.
    var DEFAULT_CONTENT = 'icon'

    var MAX_COUNT_KEY = 'dsh.quick-phrases.maxcount.v1'
    var MAX_COUNT_MODES = ['all', '3', '5', '8', '12']
    var DEFAULT_MAX_COUNT = 'all'

    var OVERFLOW_KEY = 'dsh.quick-phrases.overflow.v1'
    var OVERFLOW_MODES = ['shed', 'wrap', 'scroll']
    var DEFAULT_OVERFLOW = 'shed'

    var COLLAPSE_ENTRY_KEY = 'dsh.quick-phrases.collapseentry.v1'
    var COLLAPSE_ENTRY_MODES = ['show', 'hide']
    var DEFAULT_COLLAPSE_ENTRY = 'show'

    /**
     * Density is both a CSS class and the numbers the DOM-free width estimate
     * uses before the first real measurement. Keep the two in sync: the CSS
     * block below repeats these heights/widths per class.
     */
    var DENSITY_SPECS = {
      compact: { gap: 4, chipMax: 160, toolMax: 110, icon: 22, toolIcon: 20, pad: 16 },
      standard: { gap: 6, chipMax: 200, toolMax: 130, icon: 24, toolIcon: 22, pad: 20 },
      comfortable: { gap: 8, chipMax: 240, toolMax: 160, icon: 26, toolIcon: 24, pad: 24 },
    }

    var DICTS = {
      zh: {
        'section.title': '快捷短语',
        'section.description': '在输入框旁放一排短语按钮；显示名称与发送内容分开编辑，位置、形态与点按行为都可调。',
        'dock.manage': '管理',
        'dock.openFailed': '请在「设置 — 快捷短语」中管理',
        'dock.tooltip': '写入输入框',
        'dock.collapseHint': '收起这一排短语，只留一个小胶囊',
        'dock.expandHint': '展开快捷短语',
        'manager.add': '新增短语',
        'manager.phrases': '短语',
        'manager.scope': '短语范围',
        'manager.scopeGlobal': '全局',
        'manager.scopeProject': '项目',
        'manager.scopeProjectName': '当前项目：{name}',
        'manager.scopeHint': '尚未识别当前项目；请先打开一个带工作目录的会话。',
        'manager.projectMode': '当前项目生效方式',
        'manager.projectModeHint': '合并：项目短语在前、全局短语在后（默认）；项目优先：只用项目短语，项目为空时回退到全局短语。',
        'manager.projectModeMerge': '合并',
        'manager.projectModeProject': '项目优先',
        'manager.projectModeFallback': '项目短语为空，短语行当前回退显示全局短语。',
        'manager.groupDisplay': '显示与形态',
        'manager.groupCapacity': '交互与行为',
        'manager.settings': '显示与交互',
        'manager.tabsLabel': '快捷短语设置',
        'manager.tabPhrases': '短语',
        'manager.tabSettings': '显示与交互',
        'manager.more': '更多设置',
        'manager.moreEntry': '入口',
        'manager.moreFold': '收起',
        'manager.moreMax': '最多',
        'manager.moreOverflow': '超出',
        'manager.helpShow': '查看说明',
        'manager.resetOne': '重置',
        'manager.changedCount': '已改 {n} 项',
        'manager.showBorder': '显示边框',
        'manager.showManageEntry': '显示管理入口',
        'manager.showCollapseEntry': '显示收起按钮',
        'manager.autoFold': '有内容时自动收起',
        'manager.previewSimulate': '模拟输入中',
        'manager.previewNote': '示意预览；真实宽度下的排版以输入框为准。',
        'manager.previewTitle': '行预览',
        'manager.previewHidden': '短语行已彻底隐藏',
        'manager.previewEmpty': '还没有可显示的短语',
        'manager.advanced': '高级设置',
        'manager.advancedCount': '{n} 项',
        'manager.advancedCustom': '已自定义 {n} 项',
        'manager.inactiveNotice': '当前形态下，部分按钮细节不生效。',
        'manager.inactiveAction': '改回整排',
        'manager.maintenance': '维护',
        'manager.count': '{n} 条',
        'manager.preview': '按钮预览',
        'manager.untitled': '未命名',
        'manager.chars': '{n} 字',
        'manager.drag': '拖动排序',
        'manager.deleteConfirm': '删除这条短语',
        'manager.deleteShort': '确认',
        'manager.reset': '恢复默认短语',
        'manager.resetConfirm': '再点一次确认',
        'manager.delete': '删除',
        'manager.moveUp': '上移',
        'manager.moveDown': '下移',
        'manager.placement': '显示位置',
        'manager.placementDock': '输入框下方',
        'manager.placementTop': '输入框上方',
        'manager.placementTool': '工具行右侧',
        'manager.placementHint': '切换后短语行会立刻移动到新位置。工具行右侧空间有限，放不下时如何处理由「超出时」决定。',
        'manager.clickMode': '点按短语时',
        'manager.clickSend': '直接发送',
        'manager.clickInsert': '填入输入框',
        'manager.clickHint': '「直接发送」在输入框为空时一次点按就发出这条短语；输入框里已有文字或附件时会改为插到光标处，不会覆盖你正在写的内容。',
        'manager.rowMode': '短语行显示',
        'manager.rowModeFull': '显示整排',
        'manager.rowModePill': '收成胶囊',
        'manager.rowModeHidden': '彻底隐藏',

        'manager.border': '边框',

        'manager.borderHint': '这一排按钮的描边可以去掉。选「无边框」后按钮只靠底色区分，按钮组之间用细分隔线分段，键盘焦点框不受影响。',

        'manager.borderLine': '有边框',

        'manager.borderNone': '无边框',
        'manager.rowModeGroup': '按钮组',
        'manager.rowModeHint': '控制短语行出现的形态：「按钮组」把短语连成一整段边框相接的按钮，边界更清楚、也更省横向空间；「收成胶囊」只留一个可展开的小胶囊；「彻底隐藏」把整排从界面移除，连胶囊都不留。输入框有内容时是否自动收起由「输入框有内容时」决定。',
        'manager.rowModeHintOff': '整排已完全隐藏，界面里不再显示任何按钮或胶囊。把这一项改回「显示整排」「按钮组」或「收成胶囊」即可恢复，不必重启。',
        'manager.rowHiddenBadge': '整排已隐藏',
        'manager.manageEntry': '管理入口',
        'manager.manageIcon': '齿轮图标',
        'manager.manageHidden': '隐藏入口',
        'manager.manageHint': '短语行末尾的齿轮「管理」入口。隐藏后只保留短语按钮，仍可从「设置 → 快捷短语」进入本页。',
        'manager.autoHide': '输入框有内容时',
        'manager.autoHideFold': '自动收起',
        'manager.autoHideKeep': '保持显示',
        'manager.autoHideHint': '输入框里已有文字或附件时把短语行收成一个小胶囊；点胶囊还能临时展开，不挡正在写的内容。',
        'manager.density': '按钮密度',
        'manager.densityStandard': '标准',
        'manager.densityCompact': '紧凑',
        'manager.densityComfortable': '宽松',
        'manager.densityHint': '统一调整按钮的高度、内边距与最大宽度；工具行会自动使用更小的一档。',
        'manager.content': '按钮内容',
        'manager.contentText': '仅文字',
        'manager.contentIcon': '图标优先',
        'manager.contentBoth': '图标+文字',
        'manager.contentHint': '「图标优先」在短语配了图标时只显示图标，没有图标则显示名称；「图标+文字」两者并排；「仅文字」始终显示名称。',
        'manager.maxCount': '最多显示',
        'manager.maxCountAll': '全部',
        'manager.maxCountHint': '限制这一排最多出现几条短语；超出的短语仍保留在列表里，只是不显示。',
        'manager.overflow': '超出时',
        'manager.overflowShed': '舍弃末尾',
        'manager.overflowWrap': '换行',
        'manager.overflowScroll': '横向滚动',
        'manager.overflowHint': '「舍弃末尾」按实际宽度从后往前减少按钮，尽量保持单行；「换行」允许排成多行；「横向滚动」保持一行并可左右滚动。按钮组形态下不拆行，「换行」按「横向滚动」处理。',
        'manager.collapseEntry': '收起按钮',
        'manager.collapseEntryShow': '显示',
        'manager.collapseEntryHide': '隐藏',
        'manager.collapseEntryHint': '控制整排末尾的收起按钮；隐藏后，输入框有内容时仍会自动收成胶囊。',
        'manager.resetSettings': '恢复全部设置',
        'manager.resetSettingsConfirm': '再点一次恢复设置',
        'manager.clear': '清空短语',
        'manager.clearConfirm': '再点一次清空',
        'manager.hide': '隐藏这条短语',
        'manager.show': '显示这条短语',
        'manager.hiddenBadge': '已隐藏',
        'manager.pin': '常显',
        'manager.unpin': '取消常显',
        'manager.pinnedBadge': '常显',
        'manager.pinHint': '常显的短语不会被「最多显示」或窄屏舍弃隐藏；与「隐藏」互斥。',
        'manager.copyToGlobal': '复制到全局',
        'manager.copyToProject': '复制到项目',
        'manager.moveToGlobal': '转移到全局',
        'manager.moveToProject': '转移到项目',
        'manager.copiedToGlobal': '已复制到全局',
        'manager.copiedToProject': '已复制到项目',
        'manager.movedToGlobal': '已转移到全局',
        'manager.movedToProject': '已转移到项目',
        'manager.label': '显示名称',
        'manager.text': '发送内容',
        'manager.labelPlaceholder': '按钮上显示的文字，例如：提交',
        'manager.textPlaceholder': '点按按钮后写入输入框的内容，例如：提交改动并推送到远端',
        'manager.icon': '按钮图标',
        'manager.iconShort': '图标',
        'manager.iconNone': '不显示图标',
        'manager.iconHint': '图标只影响按钮外观：内置图标随主题变色，也可以粘一个 emoji 进去。选了图标后，按钮上只显示图标，完整内容仍可在悬停提示里看到。',
        'manager.iconEmojiPlaceholder': '粘贴一个 emoji',
        'manager.iconGroupFlow': '流程',
        'manager.iconGroupShip': '交付',
        'manager.iconGroupVersion': '版本',
        'manager.iconGroupDevelop': '开发',
        'manager.iconGroupCollaborate': '协作',
        'manager.iconGroupOperate': '运行',
        'manager.iconPlay': '继续',
        'manager.iconStop': '结束',
        'manager.iconCheck': '完成',
        'manager.iconHandoff': '交接',
        'manager.iconRollback': '回滚',
        'manager.iconTag': '发版',
        'manager.iconDeploy': '部署',
        'manager.iconSend': '发布',
        'manager.iconFlame': '热修',
        'manager.iconBranch': '分支',
        'manager.iconCommit': '提交',
        'manager.iconPush': '推送',
        'manager.iconPull': '拉取',
        'manager.iconMerge': '合并',
        'manager.iconBug': '修复',
        'manager.iconFlask': '测试',
        'manager.iconWrench': '重构',
        'manager.iconPackage': '构建',
        'manager.iconBook': '文档',
        'manager.iconTerminal': '终端',
        'manager.iconCode': '代码',
        'manager.iconConfig': '配置',
        'manager.iconSearch': '搜索',
        'manager.iconTodo': '待办',
        'manager.iconEye': '审查',
        'manager.iconDiscuss': '讨论',
        'manager.iconServer': '服务',
        'manager.iconDatabase': '数据库',
        'manager.iconShield': '安全',
        'manager.iconAlert': '告警',
        'manager.empty': '列表是空的，先新增一条短语。',
        'manager.savedHint': '改动会自动保存并立即生效，无需重启。',
        'manager.saveFailed': '保存失败：浏览器存储不可用或已满，本次改动没有生效。',
        'manager.tip': '拖动手柄或 ↑↓ 都能调整顺序，改动会自动保存。',
        'default.continue.label': '继续',
        'default.continue.text': '继续',
        'default.commit.label': '提交',
        'default.commit.text': '提交改动并推送到远端',
        'default.push.label': '推送',
        'default.push.text': '把本地提交推送到远端',
        'default.release.label': '发版',
        'default.release.text': '提交，推送，发布新版本，更新到本地',
        'manager.starHint': '觉得好用？点开下面的链接，在仓库右上角点 Star 支持一下：',
        'manager.starLink': '点个 star',
      },
      en: {
        'section.title': 'Quick phrases',
        'section.description': 'A row of phrase chips beside the composer; display names, sent text, placement, behavior and shape are all editable.',
        'dock.manage': 'Manage',
        'dock.openFailed': 'Manage them in Settings — Quick phrases',
        'dock.tooltip': 'Insert into the composer',
        'dock.collapseHint': 'Fold the row into a small pill',
        'dock.expandHint': 'Show the quick phrases',
        'manager.add': 'Add phrase',
        'manager.phrases': 'Phrases',
        'manager.scope': 'Phrase scope',
        'manager.scopeGlobal': 'Global',
        'manager.scopeProject': 'Project',
        'manager.scopeProjectName': 'Current project: {name}',
        'manager.scopeHint': 'No current project yet — open a session with a working directory first.',
        'manager.projectMode': 'Current project mode',
        'manager.projectModeHint': 'Merge: project phrases first, global phrases after (default). Project first: use only project phrases, falling back to global phrases when the project list is empty.',
        'manager.projectModeMerge': 'Merge',
        'manager.projectModeProject': 'Project first',
        'manager.projectModeFallback': 'The project list is empty, so the row currently falls back to global phrases.',
        'manager.groupDisplay': 'Display & shape',
        'manager.groupCapacity': 'Interaction & behaviour',
        'manager.settings': 'Display & behavior',
        'manager.tabsLabel': 'Quick phrases settings',
        'manager.tabPhrases': 'Phrases',
        'manager.tabSettings': 'Display & behavior',
        'manager.more': 'More settings',
        'manager.moreEntry': 'Entry',
        'manager.moreFold': 'Fold',
        'manager.moreMax': 'Max',
        'manager.moreOverflow': 'Overflow',
        'manager.helpShow': 'Show explanation',
        'manager.resetOne': 'Reset',
        'manager.changedCount': '{n} changed',
        'manager.showBorder': 'Show border',
        'manager.showManageEntry': 'Show manage entry',
        'manager.showCollapseEntry': 'Show collapse button',
        'manager.autoFold': 'Fold while typing',
        'manager.previewSimulate': 'Simulate typing',
        'manager.previewNote': 'Illustrative preview; real layout fits the composer width.',
        'manager.previewTitle': 'Row preview',
        'manager.previewHidden': 'The phrase row is completely hidden',
        'manager.previewEmpty': 'No phrases to show yet',
        'manager.advanced': 'Advanced settings',
        'manager.advancedCount': '{n} options',
        'manager.advancedCustom': '{n} customised',
        'manager.inactiveNotice': 'Some button details have no effect in the current row form.',
        'manager.inactiveAction': 'Back to full row',
        'manager.maintenance': 'Maintenance',
        'manager.count': '{n}',
        'manager.preview': 'Chip preview',
        'manager.untitled': 'Untitled',
        'manager.chars': '{n} chars',
        'manager.drag': 'Drag to reorder',
        'manager.deleteConfirm': 'Delete this phrase',
        'manager.deleteShort': 'Confirm',
        'manager.reset': 'Reset default phrases',
        'manager.resetConfirm': 'Click again to confirm',
        'manager.delete': 'Delete',
        'manager.moveUp': 'Move up',
        'manager.moveDown': 'Move down',
        'manager.placement': 'Position',
        'manager.placementDock': 'Below the composer',
        'manager.placementTop': 'Above the composer',
        'manager.placementTool': 'Composer tool row',
        'manager.placementHint': 'The row moves as soon as you switch. The tool row is narrow; how phrases that do not fit are handled depends on "When space runs out".',
        'manager.clickMode': 'On click',
        'manager.clickSend': 'Send right away',
        'manager.clickInsert': 'Fill the composer',
        'manager.clickHint': '“Send right away” fires the phrase with one click while the composer is empty; when it already holds text or attachments the phrase is inserted at the caret instead, so nothing you were writing is lost.',
        'manager.rowMode': 'Phrase row',
        'manager.rowModeFull': 'Show the full row',
        'manager.rowModePill': 'Fold into a pill',
        'manager.rowModeHidden': 'Hide completely',

        'manager.border': 'Border',

        'manager.borderHint': 'Strip the outline from the row. With "No border" the buttons are told apart by their fill, segments of a button group are split by a hairline, and the keyboard focus ring still shows.',

        'manager.borderLine': 'Bordered',

        'manager.borderNone': 'No border',
        'manager.rowModeGroup': 'Button group',
        'manager.rowModeHint': 'Controls the shape of the row: “Button group” joins the phrases into one strip of buttons sharing their borders, which reads cleaner and uses less horizontal space; “Fold into a pill” leaves one expandable pill, while “Hide completely” removes the whole row, pill included. “When the composer has text” still decides whether a draft folds it automatically.',
        'manager.rowModeHintOff': 'The whole row is completely hidden: no chips and no pill are rendered anywhere. Switch this back to “Show the full row”, “Button group” or “Fold into a pill” to restore it — no restart needed.',
        'manager.rowHiddenBadge': 'Row hidden',
        'manager.manageEntry': 'Manage button',
        'manager.manageIcon': 'Gear icon',
        'manager.manageHidden': 'Hidden',
        'manager.manageHint': 'The gear “Manage” entry at the end of the row. Hide it and the phrase buttons stay; this page is still reachable from Settings → Quick phrases.',
        'manager.autoHide': 'When the composer has text',
        'manager.autoHideFold': 'Fold automatically',
        'manager.autoHideKeep': 'Keep it visible',
        'manager.autoHideHint': 'Folds the row into a small pill while the composer holds text or attachments; click the pill to expand it for the current draft.',
        'manager.density': 'Button density',
        'manager.densityStandard': 'Standard',
        'manager.densityCompact': 'Compact',
        'manager.densityComfortable': 'Comfortable',
        'manager.densityHint': 'Changes chip height, padding and maximum width together; the tool row automatically uses one step smaller.',
        'manager.content': 'Button content',
        'manager.contentText': 'Text only',
        'manager.contentIcon': 'Icon first',
        'manager.contentBoth': 'Icon + text',
        'manager.contentHint': '“Icon first” shows the icon when one is set and the name otherwise; “Icon + text” shows both; “Text only” always shows the name.',
        'manager.maxCount': 'Visible phrases',
        'manager.maxCountAll': 'All',
        'manager.maxCountHint': 'Caps how many phrases appear in the row. Extra phrases stay in the list, they are just not shown.',
        'manager.overflow': 'When space runs out',
        'manager.overflowShed': 'Drop from the end',
        'manager.overflowWrap': 'Wrap',
        'manager.overflowScroll': 'Scroll sideways',
        'manager.overflowHint': '“Drop from the end” removes chips from the back to keep one line; “Wrap” allows several lines; “Scroll sideways” keeps one line you can scroll. In button-group mode the row never wraps, so “Wrap” behaves as “Scroll sideways”.',
        'manager.collapseEntry': 'Collapse button',
        'manager.collapseEntryShow': 'Show',
        'manager.collapseEntryHide': 'Hide',
        'manager.collapseEntryHint': 'Controls the collapse button at the end of the row. Hiding it still allows automatic folding when the composer has content.',
        'manager.resetSettings': 'Reset all settings',
        'manager.resetSettingsConfirm': 'Click again to reset settings',
        'manager.clear': 'Clear phrases',
        'manager.clearConfirm': 'Click again to clear',
        'manager.hide': 'Hide this phrase',
        'manager.show': 'Show this phrase',
        'manager.hiddenBadge': 'Hidden',
        'manager.pin': 'Always show',
        'manager.unpin': 'Stop always showing',
        'manager.pinnedBadge': 'Always shown',
        'manager.pinHint': 'Always-shown phrases are kept even when the visible cap or a narrow row would hide them; this is mutually exclusive with Hide.',
        'manager.copyToGlobal': 'Copy to global',
        'manager.copyToProject': 'Copy to project',
        'manager.moveToGlobal': 'Move to global',
        'manager.moveToProject': 'Move to project',
        'manager.copiedToGlobal': 'Copied to global',
        'manager.copiedToProject': 'Copied to project',
        'manager.movedToGlobal': 'Moved to global',
        'manager.movedToProject': 'Moved to project',
        'manager.label': 'Display name',
        'manager.text': 'Sent text',
        'manager.labelPlaceholder': 'Chip caption, e.g. Commit',
        'manager.textPlaceholder': 'What the chip inserts, e.g. Commit the changes and push to the remote',
        'manager.icon': 'Chip icon',
        'manager.iconShort': 'Icon',
        'manager.iconNone': 'No icon',
        'manager.iconHint': 'The icon only changes how the chip looks: built-in icons follow the theme, and a pasted emoji works too. With an icon the chip shows just the icon — the full text stays in the tooltip.',
        'manager.iconEmojiPlaceholder': 'Paste one emoji',
        'manager.iconGroupFlow': 'Flow',
        'manager.iconGroupShip': 'Ship',
        'manager.iconGroupVersion': 'Version',
        'manager.iconGroupDevelop': 'Develop',
        'manager.iconGroupCollaborate': 'Collaborate',
        'manager.iconGroupOperate': 'Operate',
        'manager.iconPlay': 'Continue',
        'manager.iconStop': 'Stop',
        'manager.iconCheck': 'Done',
        'manager.iconHandoff': 'Handoff',
        'manager.iconRollback': 'Rollback',
        'manager.iconTag': 'Release',
        'manager.iconDeploy': 'Deploy',
        'manager.iconSend': 'Publish',
        'manager.iconFlame': 'Hotfix',
        'manager.iconBranch': 'Branch',
        'manager.iconCommit': 'Commit',
        'manager.iconPush': 'Push',
        'manager.iconPull': 'Pull',
        'manager.iconMerge': 'Merge',
        'manager.iconBug': 'Fix',
        'manager.iconFlask': 'Test',
        'manager.iconWrench': 'Refactor',
        'manager.iconPackage': 'Build',
        'manager.iconBook': 'Docs',
        'manager.iconTerminal': 'Terminal',
        'manager.iconCode': 'Code',
        'manager.iconConfig': 'Config',
        'manager.iconSearch': 'Search',
        'manager.iconTodo': 'To-do',
        'manager.iconEye': 'Review',
        'manager.iconDiscuss': 'Discuss',
        'manager.iconServer': 'Server',
        'manager.iconDatabase': 'Database',
        'manager.iconShield': 'Security',
        'manager.iconAlert': 'Alert',
        'manager.empty': 'The list is empty. Add one phrase to start.',
        'manager.savedHint': 'Changes save automatically and apply immediately.',
        'manager.saveFailed': 'Could not save: browser storage is unavailable or full, so this change was not applied.',
        'manager.tip': 'Drag the handle or use ↑↓ to reorder; edits are saved automatically.',
        'default.continue.label': 'Continue',
        'default.continue.text': 'Continue',
        'default.commit.label': 'Commit',
        'default.commit.text': 'Commit the changes and push to the remote',
        'default.push.label': 'Push',
        'default.push.text': 'Push local commits to the remote',
        'default.release.label': 'Release',
        'default.release.text': 'Commit, push, publish the new version, then update locally',
        'manager.starHint': 'Enjoying it? Open the link and click Star at the top right of the repo:',
        'manager.starLink': 'Star on GitHub',
      },
      es: {
        'section.title': 'Frases rápidas',
        'section.description': 'Una fila de botones de frases junto al campo; los nombres visibles, el texto enviado, la ubicación y la forma se editan por separado.',
        'dock.manage': 'Gestionar',
        'dock.openFailed': 'Gestiona las frases en Ajustes → Frases rápidas',
        'dock.tooltip': 'Insertar en el campo de texto',
        'dock.collapseHint': 'Plegar la fila en una pequeña píldora',
        'dock.expandHint': 'Mostrar las frases rápidas',
        'manager.add': 'Añadir frase',
        'manager.phrases': 'Frases',
        'manager.scope': 'Ámbito de las frases',
        'manager.scopeGlobal': 'Global',
        'manager.scopeProject': 'Proyecto',
        'manager.scopeProjectName': 'Proyecto actual: {name}',
        'manager.scopeHint': 'Aún no se ha detectado un proyecto; abre primero una sesión con un directorio de trabajo.',
        'manager.projectMode': 'Modo del proyecto actual',
        'manager.projectModeHint': 'Combinar: frases del proyecto primero y globales después (predeterminado). Proyecto primero: solo frases del proyecto; si la lista del proyecto está vacía, se usan las globales.',
        'manager.projectModeMerge': 'Combinar',
        'manager.projectModeProject': 'Proyecto primero',
        'manager.projectModeFallback': 'La lista del proyecto está vacía; la fila muestra las frases globales.',
        'manager.groupDisplay': 'Visualización y forma',
        'manager.groupCapacity': 'Interacción y comportamiento',
        'manager.settings': 'Visualización y comportamiento',
        'manager.tabsLabel': 'Ajustes de frases rápidas',
        'manager.tabPhrases': 'Frases',
        'manager.tabSettings': 'Visualización y comportamiento',
        'manager.more': 'Más ajustes',
        'manager.moreEntry': 'Acceso',
        'manager.moreFold': 'Plegado',
        'manager.moreMax': 'Máx.',
        'manager.moreOverflow': 'Desborde',
        'manager.helpShow': 'Ver explicación',
        'manager.resetOne': 'Restablecer',
        'manager.changedCount': '{n} cambiados',
        'manager.showBorder': 'Mostrar bordes',
        'manager.showManageEntry': 'Mostrar acceso de gestión',
        'manager.showCollapseEntry': 'Mostrar botón de plegado',
        'manager.autoFold': 'Plegar al escribir',
        'manager.previewSimulate': 'Simular escritura',
        'manager.previewNote': 'Vista orientativa; el diseño real se ajusta al ancho del campo.',
        'manager.previewTitle': 'Vista previa de la fila',
        'manager.previewHidden': 'La fila de frases está totalmente oculta',
        'manager.previewEmpty': 'Aún no hay frases que mostrar',
        'manager.advanced': 'Ajustes avanzados',
        'manager.advancedCount': '{n} opciones',
        'manager.advancedCustom': '{n} personalizadas',
        'manager.inactiveNotice': 'Algunos detalles de los botones no surten efecto con la forma actual de la fila.',
        'manager.inactiveAction': 'Volver a la fila completa',
        'manager.maintenance': 'Mantenimiento',
        'manager.count': '{n}',
        'manager.preview': 'Vista previa',
        'manager.untitled': 'Sin título',
        'manager.chars': '{n} caracteres',
        'manager.drag': 'Arrastrar para reordenar',
        'manager.deleteConfirm': 'Eliminar esta frase',
        'manager.deleteShort': 'Confirmar',
        'manager.reset': 'Restaurar frases por defecto',
        'manager.resetConfirm': 'Pulsa de nuevo para confirmar',
        'manager.delete': 'Eliminar',
        'manager.moveUp': 'Subir',
        'manager.moveDown': 'Bajar',
        'manager.placement': 'Ubicación',
        'manager.placementDock': 'Debajo del campo',
        'manager.placementTop': 'Encima del campo',
        'manager.placementTool': 'Barra de herramientas',
        'manager.placementHint': 'La fila se mueve en cuanto cambias la opción. La barra de herramientas es estrecha: cómo tratar las frases que no caben depende de «Si no cabe».',
        'manager.clickMode': 'Al pulsar una frase',
        'manager.clickSend': 'Enviar directamente',
        'manager.clickInsert': 'Insertar en el campo',
        'manager.clickHint': '«Enviar directamente» envía la frase con un clic cuando el campo está vacío; si ya hay texto o archivos adjuntos, la frase se inserta en el cursor para no perder lo que estabas escribiendo.',
        'manager.rowMode': 'Visualización de la fila',
        'manager.rowModeFull': 'Mostrar la fila completa',
        'manager.rowModePill': 'Plegar en una píldora',
        'manager.rowModeHidden': 'Ocultar por completo',

        'manager.border': 'Borde',

        'manager.borderHint': 'Quita el contorno de la fila. Con «Sin borde» los botones se distinguen por su relleno, los segmentos de un grupo se separan con una línea fina y el anillo de foco del teclado sigue visible.',

        'manager.borderLine': 'Con borde',

        'manager.borderNone': 'Sin borde',
        'manager.rowModeGroup': 'Grupo de botones',
        'manager.rowModeHint': 'Controla la forma de la fila: «Grupo de botones» une las frases en una sola tira de botones que comparten los bordes, más ordenada y con menos espacio horizontal; «Plegar en una píldora» deja una pequeña píldora que se puede desplegar, mientras que «Ocultar por completo» elimina toda la fila, incluida la píldora. «Cuando el campo tiene texto» decide si un borrador la pliega automáticamente.',
        'manager.rowModeHintOff': 'La fila está completamente oculta: no se muestra ningún botón ni píldora. Vuelve a «Mostrar la fila completa», «Grupo de botones» o «Plegar en una píldora» para restaurarla, sin necesidad de reiniciar.',
        'manager.rowHiddenBadge': 'Fila oculta',
        'manager.manageEntry': 'Acceso de gestión',
        'manager.manageIcon': 'Icono de engranaje',
        'manager.manageHidden': 'Sin acceso',
        'manager.manageHint': 'El acceso «Gestionar» con engranaje al final de la fila. Si lo ocultas, los botones de frases siguen y esta página se abre desde Ajustes → Frases rápidas.',
        'manager.autoHide': 'Cuando el campo tiene texto',
        'manager.autoHideFold': 'Plegar automáticamente',
        'manager.autoHideKeep': 'Mantener visible',
        'manager.autoHideHint': 'Pliega la fila en una pequeña píldora mientras el campo contiene texto o archivos adjuntos; pulsa la píldora para desplegarla sin tapar lo que estás escribiendo.',
        'manager.density': 'Densidad de botones',
        'manager.densityStandard': 'Estándar',
        'manager.densityCompact': 'Compacta',
        'manager.densityComfortable': 'Cómoda',
        'manager.densityHint': 'Cambia a la vez la altura, el relleno y el ancho máximo de los botones; la barra de herramientas usa un paso más pequeño.',
        'manager.content': 'Contenido del botón',
        'manager.contentText': 'Solo texto',
        'manager.contentIcon': 'Icono primero',
        'manager.contentBoth': 'Icono + texto',
        'manager.contentHint': '«Icono primero» muestra el icono si existe y el nombre si no; «Icono + texto» muestra ambos; «Solo texto» muestra siempre el nombre.',
        'manager.maxCount': 'Frases visibles',
        'manager.maxCountAll': 'Todas',
        'manager.maxCountHint': 'Limita cuántas frases aparecen en la fila. Las demás siguen en la lista, solo no se muestran.',
        'manager.overflow': 'Si no cabe',
        'manager.overflowShed': 'Descartar del final',
        'manager.overflowWrap': 'Varias líneas',
        'manager.overflowScroll': 'Desplazar en horizontal',
        'manager.overflowHint': '«Descartar del final» quita botones desde el final para mantener una línea; «Varias líneas» permite varias; «Desplazar» mantiene una línea con desplazamiento. En el modo de grupo de botones la fila no se divide en líneas, así que «Varias líneas» funciona como «Desplazar».',
        'manager.collapseEntry': 'Botón de plegado',
        'manager.collapseEntryShow': 'Mostrar',
        'manager.collapseEntryHide': 'Ocultar',
        'manager.collapseEntryHint': 'Controla el botón de plegado al final de la fila. Si lo ocultas, la fila aún puede plegarse sola cuando el campo tiene contenido.',
        'manager.resetSettings': 'Restablecer todos los ajustes',
        'manager.resetSettingsConfirm': 'Pulsa de nuevo para restablecer',
        'manager.clear': 'Vaciar frases',
        'manager.clearConfirm': 'Pulsa de nuevo para vaciar',
        'manager.hide': 'Ocultar esta frase',
        'manager.show': 'Mostrar esta frase',
        'manager.hiddenBadge': 'Oculta',
        'manager.pin': 'Mostrar siempre',
        'manager.unpin': 'Dejar de mostrar siempre',
        'manager.pinnedBadge': 'Siempre visible',
        'manager.pinHint': 'Las frases marcadas como siempre visibles se mantienen aunque el límite visible o una fila estrecha las ocultarían; es excluyente con Ocultar.',
        'manager.copyToGlobal': 'Copiar a global',
        'manager.copyToProject': 'Copiar al proyecto',
        'manager.moveToGlobal': 'Mover a global',
        'manager.moveToProject': 'Mover al proyecto',
        'manager.copiedToGlobal': 'Copiado a global',
        'manager.copiedToProject': 'Copiado al proyecto',
        'manager.movedToGlobal': 'Movido a global',
        'manager.movedToProject': 'Movido al proyecto',
        'manager.label': 'Nombre visible',
        'manager.text': 'Texto enviado',
        'manager.labelPlaceholder': 'Texto del botón, p. ej. Confirmar',
        'manager.textPlaceholder': 'Lo que inserta el botón, p. ej. Confirmar los cambios y enviarlos al remoto',
        'manager.icon': 'Icono del botón',
        'manager.iconShort': 'Icono',
        'manager.iconNone': 'Sin icono',
        'manager.iconHint': 'El icono solo cambia el aspecto del botón: los iconos integrados siguen el tema y también puedes pegar un emoji. Con icono, el botón muestra solo el icono; el texto completo sigue en la información emergente.',
        'manager.iconEmojiPlaceholder': 'Pega un emoji',
        'manager.iconGroupFlow': 'Flujo',
        'manager.iconGroupShip': 'Entrega',
        'manager.iconGroupVersion': 'Versiones',
        'manager.iconGroupDevelop': 'Desarrollo',
        'manager.iconGroupCollaborate': 'Colaboración',
        'manager.iconGroupOperate': 'Operación',
        'manager.iconPlay': 'Continuar',
        'manager.iconStop': 'Detener',
        'manager.iconCheck': 'Hecho',
        'manager.iconHandoff': 'Traspaso',
        'manager.iconRollback': 'Revertir',
        'manager.iconTag': 'Versión',
        'manager.iconDeploy': 'Desplegar',
        'manager.iconSend': 'Publicar',
        'manager.iconFlame': 'Parche',
        'manager.iconBranch': 'Rama',
        'manager.iconCommit': 'Commit',
        'manager.iconPush': 'Push',
        'manager.iconPull': 'Pull',
        'manager.iconMerge': 'Fusionar',
        'manager.iconBug': 'Corregir',
        'manager.iconFlask': 'Probar',
        'manager.iconWrench': 'Refactorizar',
        'manager.iconPackage': 'Compilar',
        'manager.iconBook': 'Docs',
        'manager.iconTerminal': 'Terminal',
        'manager.iconCode': 'Código',
        'manager.iconConfig': 'Ajustes',
        'manager.iconSearch': 'Buscar',
        'manager.iconTodo': 'Pendientes',
        'manager.iconEye': 'Revisar',
        'manager.iconDiscuss': 'Comentar',
        'manager.iconServer': 'Servidor',
        'manager.iconDatabase': 'Base de datos',
        'manager.iconShield': 'Seguridad',
        'manager.iconAlert': 'Alerta',
        'manager.empty': 'La lista está vacía. Añade una frase para empezar.',
        'manager.savedHint': 'Los cambios se guardan automáticamente y se aplican al instante.',
        'manager.saveFailed': 'No se pudo guardar: el almacenamiento del navegador no está disponible o está lleno; el cambio no se aplicó.',
        'manager.tip': 'Arrastra el control o usa ↑↓ para reordenar; los cambios se guardan automáticamente.',
        'default.continue.label': 'Continuar',
        'default.continue.text': 'Continuar',
        'default.commit.label': 'Confirmar',
        'default.commit.text': 'Confirmar los cambios y enviarlos al remoto',
        'default.push.label': 'Enviar',
        'default.push.text': 'Enviar los commits locales al remoto',
        'default.release.label': 'Publicar',
        'default.release.text': 'Haz commit, haz push, publica la nueva versión y actualiza tu copia local',
        'manager.starHint': '¿Te resulta útil? Abre el enlace y pulsa Star arriba a la derecha del repositorio:',
        'manager.starLink': 'Dar una estrella',
      },
      fr: {
        'section.title': 'Phrases rapides',
        'section.description': 'Une rangée de boutons de phrases près du champ ; les noms affichés, le texte envoyé, l’emplacement et la forme se règlent séparément.',
        'dock.manage': 'Gérer',
        'dock.openFailed': 'Gérez-les dans Paramètres → Phrases rapides',
        'dock.tooltip': 'Insérer dans le champ de saisie',
        'dock.collapseHint': 'Replier la rangée en une petite pastille',
        'dock.expandHint': 'Afficher les phrases rapides',
        'manager.add': 'Ajouter une phrase',
        'manager.phrases': 'Phrases',
        'manager.scope': 'Portée des phrases',
        'manager.scopeGlobal': 'Global',
        'manager.scopeProject': 'Projet',
        'manager.scopeProjectName': 'Projet actuel : {name}',
        'manager.scopeHint': 'Aucun projet détecté pour l’instant ; ouvrez d’abord une session avec un répertoire de travail.',
        'manager.projectMode': 'Mode du projet actuel',
        'manager.projectModeHint': 'Fusionner : phrases du projet d’abord, phrases globales ensuite (par défaut). Projet d’abord : uniquement les phrases du projet, avec repli sur les phrases globales si la liste du projet est vide.',
        'manager.projectModeMerge': 'Fusionner',
        'manager.projectModeProject': 'Projet d’abord',
        'manager.projectModeFallback': 'La liste du projet est vide ; la ligne affiche les phrases globales.',
        'manager.groupDisplay': 'Affichage et forme',
        'manager.groupCapacity': 'Interaction et comportement',
        'manager.settings': 'Affichage et comportement',
        'manager.tabsLabel': 'Réglages des phrases rapides',
        'manager.tabPhrases': 'Phrases',
        'manager.tabSettings': 'Affichage et comportement',
        'manager.more': 'Plus de réglages',
        'manager.moreEntry': 'Accès',
        'manager.moreFold': 'Repli',
        'manager.moreMax': 'Max',
        'manager.moreOverflow': 'Débordement',
        'manager.helpShow': 'Afficher l’explication',
        'manager.resetOne': 'Réinitialiser',
        'manager.changedCount': '{n} modifiés',
        'manager.showBorder': 'Afficher la bordure',
        'manager.showManageEntry': 'Afficher l’accès à la gestion',
        'manager.showCollapseEntry': 'Afficher le bouton replier',
        'manager.autoFold': 'Replier pendant la saisie',
        'manager.previewSimulate': 'Simuler la saisie',
        'manager.previewNote': 'Aperçu indicatif ; la mise en page réelle s’adapte à la largeur du champ.',
        'manager.previewTitle': 'Aperçu de la ligne',
        'manager.previewHidden': 'La ligne de phrases est entièrement masquée',
        'manager.previewEmpty': 'Aucune phrase à afficher pour l’instant',
        'manager.advanced': 'Réglages avancés',
        'manager.advancedCount': '{n} options',
        'manager.advancedCustom': '{n} personnalisées',
        'manager.inactiveNotice': 'Certains détails des boutons sont sans effet avec la forme actuelle de la ligne.',
        'manager.inactiveAction': 'Revenir à la ligne complète',
        'manager.maintenance': 'Maintenance',
        'manager.count': '{n}',
        'manager.preview': 'Aperçu du bouton',
        'manager.untitled': 'Sans titre',
        'manager.chars': '{n} caractères',
        'manager.drag': 'Glisser pour réorganiser',
        'manager.deleteConfirm': 'Supprimer cette phrase',
        'manager.deleteShort': 'Confirmer',
        'manager.reset': 'Rétablir les phrases par défaut',
        'manager.resetConfirm': 'Cliquez encore pour confirmer',
        'manager.delete': 'Supprimer',
        'manager.moveUp': 'Monter',
        'manager.moveDown': 'Descendre',
        'manager.placement': 'Emplacement',
        'manager.placementDock': 'Sous le champ de saisie',
        'manager.placementTop': 'Au-dessus du champ de saisie',
        'manager.placementTool': 'Barre d’outils',
        'manager.placementHint': 'La rangée se déplace dès que vous changez d’option. La barre d’outils est étroite : le traitement des phrases qui débordent dépend de « En cas de manque de place ».',
        'manager.clickMode': 'Au clic sur une phrase',
        'manager.clickSend': 'Envoyer directement',
        'manager.clickInsert': 'Insérer dans le champ',
        'manager.clickHint': '« Envoyer directement » envoie la phrase en un clic quand le champ est vide ; s’il contient déjà du texte ou des pièces jointes, la phrase est insérée au curseur, sans rien écraser.',
        'manager.rowMode': 'Affichage de la rangée',
        'manager.rowModeFull': 'Afficher toute la rangée',
        'manager.rowModePill': 'Replier en pastille',
        'manager.rowModeHidden': 'Masquer complètement',

        'manager.border': 'Bordure',

        'manager.borderHint': 'Retire le contour de la rangée. Avec « Sans bordure », les boutons se distinguent par leur fond, les segments d’un groupe sont séparés par un filet fin, et l’anneau de focus clavier reste visible.',

        'manager.borderLine': 'Avec bordure',

        'manager.borderNone': 'Sans bordure',
        'manager.rowModeGroup': 'Groupe de boutons',
        'manager.rowModeHint': 'Contrôle l’apparence de la rangée : « Groupe de boutons » réunit les phrases en une seule bande de boutons aux bordures partagées, plus lisible et plus économe en largeur ; « Replier en pastille » ne laisse qu’une petite pastille dépliable, tandis que « Masquer complètement » supprime toute la rangée, pastille comprise. « Quand le champ contient du texte » décide si un brouillon la replie automatiquement.',
        'manager.rowModeHintOff': 'La rangée est complètement masquée : aucun bouton ni pastille ne s’affiche. Revenez à « Afficher toute la rangée », « Groupe de boutons » ou « Replier en pastille » pour la rétablir, sans redémarrer.',
        'manager.rowHiddenBadge': 'Rangée masquée',
        'manager.manageEntry': 'Accès à la gestion',
        'manager.manageIcon': 'Icône engrenage',
        'manager.manageHidden': 'Masqué',
        'manager.manageHint': 'L’entrée « Gérer » en forme d’engrenage en fin de rangée. Si vous la masquez, les boutons de phrases restent et cette page reste accessible via Paramètres → Phrases rapides.',
        'manager.autoHide': 'Quand le champ contient du texte',
        'manager.autoHideFold': 'Replier automatiquement',
        'manager.autoHideKeep': 'Garder visible',
        'manager.autoHideHint': 'Replie la rangée en une petite pastille quand le champ contient du texte ou des pièces jointes ; cliquez sur la pastille pour la déplier sans gêner votre saisie.',
        'manager.density': 'Densité des boutons',
        'manager.densityStandard': 'Standard',
        'manager.densityCompact': 'Compacte',
        'manager.densityComfortable': 'Confortable',
        'manager.densityHint': 'Modifie ensemble la hauteur, le rembourrage et la largeur maximale des boutons ; la barre d’outils utilise un cran plus petit.',
        'manager.content': 'Contenu des boutons',
        'manager.contentText': 'Texte seul',
        'manager.contentIcon': 'Icône d’abord',
        'manager.contentBoth': 'Icône + texte',
        'manager.contentHint': '« Icône d’abord » affiche l’icône si elle existe, sinon le nom ; « Icône + texte » affiche les deux ; « Texte seul » affiche toujours le nom.',
        'manager.maxCount': 'Phrases visibles',
        'manager.maxCountAll': 'Toutes',
        'manager.maxCountHint': 'Limite le nombre de phrases affichées dans la rangée. Les autres restent dans la liste, elles ne sont simplement pas affichées.',
        'manager.overflow': 'En cas de manque de place',
        'manager.overflowShed': 'Retirer la fin',
        'manager.overflowWrap': 'Retour à la ligne',
        'manager.overflowScroll': 'Défilement horizontal',
        'manager.overflowHint': '« Retirer la fin » supprime des boutons depuis la fin pour garder une ligne ; « Retour à la ligne » autorise plusieurs lignes ; « Défilement » garde une ligne défilable. En mode groupe de boutons, la rangée ne passe pas à la ligne : « Retour à la ligne » se comporte comme « Défilement ».',
        'manager.collapseEntry': 'Bouton replier',
        'manager.collapseEntryShow': 'Afficher',
        'manager.collapseEntryHide': 'Masquer',
        'manager.collapseEntryHint': 'Contrôle le bouton replier en fin de rangée. Masqué, le repli automatique reste actif quand le champ contient du texte.',
        'manager.resetSettings': 'Réinitialiser tous les réglages',
        'manager.resetSettingsConfirm': 'Cliquez à nouveau pour réinitialiser',
        'manager.clear': 'Vider les phrases',
        'manager.clearConfirm': 'Cliquez à nouveau pour vider',
        'manager.hide': 'Masquer cette phrase',
        'manager.show': 'Afficher cette phrase',
        'manager.hiddenBadge': 'Masquée',
        'manager.pin': 'Toujours afficher',
        'manager.unpin': 'Ne plus toujours afficher',
        'manager.pinnedBadge': 'Toujours affiché',
        'manager.pinHint': 'Les phrases toujours affichées restent visibles même si la limite d’affichage ou une ligne étroite les masquerait ; c’est exclusif avec Masquer.',
        'manager.copyToGlobal': 'Copier vers global',
        'manager.copyToProject': 'Copier vers le projet',
        'manager.moveToGlobal': 'Déplacer vers global',
        'manager.moveToProject': 'Déplacer vers le projet',
        'manager.copiedToGlobal': 'Copié vers global',
        'manager.copiedToProject': 'Copié vers le projet',
        'manager.movedToGlobal': 'Déplacé vers global',
        'manager.movedToProject': 'Déplacé vers le projet',
        'manager.label': 'Nom affiché',
        'manager.text': 'Texte envoyé',
        'manager.labelPlaceholder': 'Texte du bouton, ex. : Valider',
        'manager.textPlaceholder': 'Ce que le bouton insère, ex. : Valider les modifications et pousser vers le dépôt distant',
        'manager.icon': 'Icône du bouton',
        'manager.iconShort': 'Icône',
        'manager.iconNone': 'Aucune icône',
        'manager.iconHint': 'L’icône ne change que l’apparence du bouton : les icônes intégrées suivent le thème et un emoji collé fonctionne aussi. Avec une icône, le bouton n’affiche que l’icône ; le texte complet reste dans l’infobulle.',
        'manager.iconEmojiPlaceholder': 'Coller un emoji',
        'manager.iconGroupFlow': 'Flux',
        'manager.iconGroupShip': 'Livraison',
        'manager.iconGroupVersion': 'Versions',
        'manager.iconGroupDevelop': 'Développement',
        'manager.iconGroupCollaborate': 'Collaboration',
        'manager.iconGroupOperate': 'Exploitation',
        'manager.iconPlay': 'Continuer',
        'manager.iconStop': 'Arrêter',
        'manager.iconCheck': 'Terminé',
        'manager.iconHandoff': 'Passation',
        'manager.iconRollback': 'Rollback',
        'manager.iconTag': 'Version',
        'manager.iconDeploy': 'Déployer',
        'manager.iconSend': 'Publier',
        'manager.iconFlame': 'Correctif',
        'manager.iconBranch': 'Branche',
        'manager.iconCommit': 'Commit',
        'manager.iconPush': 'Push',
        'manager.iconPull': 'Pull',
        'manager.iconMerge': 'Fusionner',
        'manager.iconBug': 'Corriger',
        'manager.iconFlask': 'Tester',
        'manager.iconWrench': 'Refactorer',
        'manager.iconPackage': 'Compiler',
        'manager.iconBook': 'Docs',
        'manager.iconTerminal': 'Terminal',
        'manager.iconCode': 'Code',
        'manager.iconConfig': 'Config',
        'manager.iconSearch': 'Rechercher',
        'manager.iconTodo': 'À faire',
        'manager.iconEye': 'Réviser',
        'manager.iconDiscuss': 'Discuter',
        'manager.iconServer': 'Serveur',
        'manager.iconDatabase': 'Base de données',
        'manager.iconShield': 'Sécurité',
        'manager.iconAlert': 'Alerte',
        'manager.empty': 'La liste est vide. Ajoutez une phrase pour commencer.',
        'manager.savedHint': 'Les modifications sont enregistrées et appliquées immédiatement.',
        'manager.saveFailed': 'Échec de l’enregistrement : le stockage du navigateur est indisponible ou plein ; la modification n’a pas été appliquée.',
        'manager.tip': 'Glissez la poignée ou utilisez ↑↓ pour réorganiser ; les modifications sont enregistrées automatiquement.',
        'default.continue.label': 'Continuer',
        'default.continue.text': 'Continuer',
        'default.commit.label': 'Valider',
        'default.commit.text': 'Valider les modifications et pousser vers le dépôt distant',
        'default.push.label': 'Pousser',
        'default.push.text': 'Pousser les commits locaux vers le dépôt distant',
        'default.release.label': 'Publier',
        'default.release.text': 'Fais un commit, pousse-le, publie la nouvelle version puis mets à jour en local',
        'manager.starHint': 'Utile au quotidien ? Ouvrez le lien et cliquez sur Star en haut à droite du dépôt :',
        'manager.starLink': 'Mettre une étoile',
      },
      de: {
        'section.title': 'Schnellphrasen',
        'section.description': 'Eine Reihe Phrasen-Schaltflächen neben dem Eingabefeld; Anzeigename, Sendetext, Position und Form werden getrennt bearbeitet.',
        'dock.manage': 'Verwalten',
        'dock.openFailed': 'In Einstellungen → Schnellphrasen verwalten',
        'dock.tooltip': 'In das Eingabefeld einfügen',
        'dock.collapseHint': 'Die Reihe zu einer kleinen Pille einklappen',
        'dock.expandHint': 'Schnellphrasen einblenden',
        'manager.add': 'Phrase hinzufügen',
        'manager.phrases': 'Phrasen',
        'manager.scope': 'Phrasenbereich',
        'manager.scopeGlobal': 'Global',
        'manager.scopeProject': 'Projekt',
        'manager.scopeProjectName': 'Aktuelles Projekt: {name}',
        'manager.scopeHint': 'Noch kein Projekt erkannt – öffnen Sie zuerst eine Sitzung mit Arbeitsverzeichnis.',
        'manager.projectMode': 'Modus des aktuellen Projekts',
        'manager.projectModeHint': 'Zusammenführen: Projektphrasen zuerst, globale Phrasen danach (Standard). Projekt zuerst: nur Projektphrasen; ist die Projektliste leer, werden globale Phrasen verwendet.',
        'manager.projectModeMerge': 'Zusammenführen',
        'manager.projectModeProject': 'Projekt zuerst',
        'manager.projectModeFallback': 'Die Projektliste ist leer; die Zeile zeigt derzeit globale Phrasen.',
        'manager.groupDisplay': 'Anzeige & Form',
        'manager.groupCapacity': 'Interaktion & Verhalten',
        'manager.settings': 'Anzeige & Verhalten',
        'manager.tabsLabel': 'Schnellphrasen-Einstellungen',
        'manager.tabPhrases': 'Phrasen',
        'manager.tabSettings': 'Anzeige & Verhalten',
        'manager.more': 'Weitere Einstellungen',
        'manager.moreEntry': 'Zugang',
        'manager.moreFold': 'Einklappen',
        'manager.moreMax': 'Max.',
        'manager.moreOverflow': 'Überlauf',
        'manager.helpShow': 'Erklärung anzeigen',
        'manager.resetOne': 'Zurücksetzen',
        'manager.changedCount': '{n} geändert',
        'manager.showBorder': 'Rahmen anzeigen',
        'manager.showManageEntry': 'Verwaltungszugang anzeigen',
        'manager.showCollapseEntry': 'Einklapp-Button anzeigen',
        'manager.autoFold': 'Beim Tippen einklappen',
        'manager.previewSimulate': 'Tippen simulieren',
        'manager.previewNote': 'Beispielhafte Vorschau; die echte Anordnung richtet sich nach der Feldbreite.',
        'manager.previewTitle': 'Zeilenvorschau',
        'manager.previewHidden': 'Die Phrasenzeile ist vollständig ausgeblendet',
        'manager.previewEmpty': 'Noch keine Phrasen zum Anzeigen',
        'manager.advanced': 'Erweiterte Einstellungen',
        'manager.advancedCount': '{n} Optionen',
        'manager.advancedCustom': '{n} angepasst',
        'manager.inactiveNotice': 'Einige Schaltflächen-Details wirken in der aktuellen Zeilenform nicht.',
        'manager.inactiveAction': 'Zurück zur vollen Zeile',
        'manager.maintenance': 'Wartung',
        'manager.count': '{n}',
        'manager.preview': 'Schaltflächenvorschau',
        'manager.untitled': 'Ohne Titel',
        'manager.chars': '{n} Zeichen',
        'manager.drag': 'Ziehen zum Sortieren',
        'manager.deleteConfirm': 'Diese Phrase löschen',
        'manager.deleteShort': 'Bestätigen',
        'manager.reset': 'Standardphrasen wiederherstellen',
        'manager.resetConfirm': 'Erneut klicken zum Bestätigen',
        'manager.delete': 'Löschen',
        'manager.moveUp': 'Nach oben',
        'manager.moveDown': 'Nach unten',
        'manager.placement': 'Position',
        'manager.placementDock': 'Unter dem Eingabefeld',
        'manager.placementTop': 'Über dem Eingabefeld',
        'manager.placementTool': 'Werkzeugleiste',
        'manager.placementHint': 'Die Reihe wechselt sofort die Position. In der schmalen Werkzeugleiste hängt der Umgang mit zu vielen Phrasen von „Bei Platzmangel“ ab.',
        'manager.clickMode': 'Bei Klick auf eine Phrase',
        'manager.clickSend': 'Direkt senden',
        'manager.clickInsert': 'In das Eingabefeld einfügen',
        'manager.clickHint': '„Direkt senden“ verschickt die Phrase mit einem Klick, solange das Feld leer ist; enthält es bereits Text oder Anhänge, wird die Phrase an der Cursorposition eingefügt, sodass nichts verloren geht.',
        'manager.rowMode': 'Darstellung der Reihe',
        'manager.rowModeFull': 'Ganze Reihe anzeigen',
        'manager.rowModePill': 'Zu einer Pille einklappen',
        'manager.rowModeHidden': 'Vollständig ausblenden',

        'manager.border': 'Rahmen',

        'manager.borderHint': 'Entfernt den Rahmen der Zeile. Mit „Ohne Rahmen“ unterscheiden sich die Schaltflächen durch ihre Füllung, Segmente einer Gruppe werden durch eine feine Linie getrennt, und der Tastatur-Fokusrahmen bleibt sichtbar.',

        'manager.borderLine': 'Mit Rahmen',

        'manager.borderNone': 'Ohne Rahmen',
        'manager.rowModeGroup': 'Schaltflächengruppe',
        'manager.rowModeHint': 'Steuert die Form der Reihe: „Schaltflächengruppe“ verbindet die Phrasen zu einem durchgehenden Streifen mit gemeinsamen Rändern – übersichtlicher und sparsamer in der Breite; „Zu einer Pille einklappen“ lässt nur eine kleine ausklappbare Pille übrig, „Vollständig ausblenden“ entfernt die ganze Reihe samt Pille. „Wenn das Eingabefeld Text enthält“ bestimmt, ob ein Entwurf sie automatisch einklappt.',
        'manager.rowModeHintOff': 'Die Reihe ist vollständig ausgeblendet: Es wird weder eine Schaltfläche noch eine Pille angezeigt. Wechseln Sie zurück zu „Ganze Reihe anzeigen“, „Schaltflächengruppe“ oder „Zu einer Pille einklappen“, ohne neu zu starten.',
        'manager.rowHiddenBadge': 'Reihe ausgeblendet',
        'manager.manageEntry': 'Verwaltungszugang',
        'manager.manageIcon': 'Zahnrad-Symbol',
        'manager.manageHidden': 'Ausgeblendet',
        'manager.manageHint': 'Der Zahnrad-Eintrag „Verwalten“ am Ende der Reihe. Wenn Sie ihn ausblenden, bleiben die Phrasenschaltflächen; diese Seite ist weiter unter Einstellungen → Kurzphrasen erreichbar.',
        'manager.autoHide': 'Wenn das Eingabefeld Text enthält',
        'manager.autoHideFold': 'Automatisch einklappen',
        'manager.autoHideKeep': 'Sichtbar lassen',
        'manager.autoHideHint': 'Klappt die Reihe zu einer kleinen Pille ein, solange das Feld Text oder Anhänge enthält; ein Klick auf die Pille klappt sie für den aktuellen Entwurf wieder aus.',
        'manager.density': 'Button-Dichte',
        'manager.densityStandard': 'Standard',
        'manager.densityCompact': 'Kompakt',
        'manager.densityComfortable': 'Komfortabel',
        'manager.densityHint': 'Ändert Höhe, Innenabstand und maximale Breite der Buttons gemeinsam; die Werkzeugleiste nutzt automatisch eine Stufe kleiner.',
        'manager.content': 'Button-Inhalt',
        'manager.contentText': 'Nur Text',
        'manager.contentIcon': 'Icon zuerst',
        'manager.contentBoth': 'Icon + Text',
        'manager.contentHint': '„Icon zuerst“ zeigt das Icon, wenn eines gesetzt ist, sonst den Namen; „Icon + Text“ zeigt beides; „Nur Text“ zeigt immer den Namen.',
        'manager.maxCount': 'Sichtbare Phrasen',
        'manager.maxCountAll': 'Alle',
        'manager.maxCountHint': 'Begrenzt, wie viele Phrasen in der Reihe erscheinen. Weitere bleiben in der Liste, werden aber nicht angezeigt.',
        'manager.overflow': 'Bei Platzmangel',
        'manager.overflowShed': 'Am Ende kürzen',
        'manager.overflowWrap': 'Umbruch',
        'manager.overflowScroll': 'Horizontal scrollen',
        'manager.overflowHint': '„Am Ende kürzen“ entfernt Buttons von hinten für eine Zeile; „Umbruch“ erlaubt mehrere Zeilen; „Horizontal scrollen“ hält eine scrollbare Zeile. Im Schaltflächengruppen-Modus bricht die Reihe nicht um, daher wirkt „Umbruch“ wie „Horizontal scrollen“.',
        'manager.collapseEntry': 'Einklapp-Button',
        'manager.collapseEntryShow': 'Anzeigen',
        'manager.collapseEntryHide': 'Ausblenden',
        'manager.collapseEntryHint': 'Steuert den Einklapp-Button am Reihenende. Ausgeblendet klappt die Reihe bei Inhalt im Feld weiterhin automatisch ein.',
        'manager.resetSettings': 'Alle Einstellungen zurücksetzen',
        'manager.resetSettingsConfirm': 'Erneut klicken, um Einstellungen zurückzusetzen',
        'manager.clear': 'Phrasen leeren',
        'manager.clearConfirm': 'Erneut klicken zum Leeren',
        'manager.hide': 'Diese Phrase ausblenden',
        'manager.show': 'Diese Phrase einblenden',
        'manager.hiddenBadge': 'Ausgeblendet',
        'manager.pin': 'Immer anzeigen',
        'manager.unpin': 'Nicht mehr immer anzeigen',
        'manager.pinnedBadge': 'Immer sichtbar',
        'manager.pinHint': 'Immer sichtbare Phrasen bleiben erhalten, auch wenn die sichtbare Anzahl oder eine schmale Zeile sie ausblenden würde; dies schließt Ausblenden aus.',
        'manager.copyToGlobal': 'Nach Global kopieren',
        'manager.copyToProject': 'Ins Projekt kopieren',
        'manager.moveToGlobal': 'Nach Global verschieben',
        'manager.moveToProject': 'Ins Projekt verschieben',
        'manager.copiedToGlobal': 'Nach Global kopiert',
        'manager.copiedToProject': 'Ins Projekt kopiert',
        'manager.movedToGlobal': 'Nach Global verschoben',
        'manager.movedToProject': 'Ins Projekt verschoben',
        'manager.label': 'Anzeigename',
        'manager.text': 'Gesendeter Text',
        'manager.labelPlaceholder': 'Beschriftung der Schaltfläche, z. B. Absenden',
        'manager.textPlaceholder': 'Was die Schaltfläche einfügt, z. B. Änderungen committen und zum Remote pushen',
        'manager.icon': 'Symbol der Schaltfläche',
        'manager.iconShort': 'Symbol',
        'manager.iconNone': 'Kein Symbol',
        'manager.iconHint': 'Das Symbol ändert nur das Aussehen: Eingebaute Symbole folgen dem Theme, ein eingefügtes Emoji funktioniert ebenfalls. Mit Symbol zeigt die Schaltfläche nur das Symbol – der volle Text bleibt im Tooltip.',
        'manager.iconEmojiPlaceholder': 'Emoji einfügen',
        'manager.iconGroupFlow': 'Ablauf',
        'manager.iconGroupShip': 'Auslieferung',
        'manager.iconGroupVersion': 'Versionen',
        'manager.iconGroupDevelop': 'Entwicklung',
        'manager.iconGroupCollaborate': 'Zusammenarbeit',
        'manager.iconGroupOperate': 'Betrieb',
        'manager.iconPlay': 'Weiter',
        'manager.iconStop': 'Beenden',
        'manager.iconCheck': 'Fertig',
        'manager.iconHandoff': 'Übergabe',
        'manager.iconRollback': 'Rollback',
        'manager.iconTag': 'Release',
        'manager.iconDeploy': 'Deployen',
        'manager.iconSend': 'Publizieren',
        'manager.iconFlame': 'Hotfix',
        'manager.iconBranch': 'Branch',
        'manager.iconCommit': 'Commit',
        'manager.iconPush': 'Push',
        'manager.iconPull': 'Pull',
        'manager.iconMerge': 'Mergen',
        'manager.iconBug': 'Beheben',
        'manager.iconFlask': 'Testen',
        'manager.iconWrench': 'Refactor',
        'manager.iconPackage': 'Bauen',
        'manager.iconBook': 'Doku',
        'manager.iconTerminal': 'Terminal',
        'manager.iconCode': 'Code',
        'manager.iconConfig': 'Konfig',
        'manager.iconSearch': 'Suchen',
        'manager.iconTodo': 'Aufgaben',
        'manager.iconEye': 'Prüfen',
        'manager.iconDiscuss': 'Besprechen',
        'manager.iconServer': 'Server',
        'manager.iconDatabase': 'Datenbank',
        'manager.iconShield': 'Sicherheit',
        'manager.iconAlert': 'Warnung',
        'manager.empty': 'Die Liste ist leer. Fügen Sie eine Phrase hinzu.',
        'manager.savedHint': 'Änderungen werden automatisch gespeichert und sofort übernommen.',
        'manager.saveFailed': 'Speichern fehlgeschlagen: Browser-Speicher nicht verfügbar oder voll; die Änderung wurde nicht übernommen.',
        'manager.tip': 'Ziehen Sie den Griff oder nutzen Sie ↑↓ zum Sortieren; Änderungen werden automatisch gespeichert.',
        'default.continue.label': 'Weiter',
        'default.continue.text': 'Weiter',
        'default.commit.label': 'Committen',
        'default.commit.text': 'Änderungen committen und zum Remote pushen',
        'default.push.label': 'Pushen',
        'default.push.text': 'Lokale Commits zum Remote pushen',
        'default.release.label': 'Release',
        'default.release.text': 'Committen, pushen, neue Version veröffentlichen und lokal aktualisieren',
        'manager.starHint': 'Gefällt dir die Erweiterung? Öffne den Link und klicke oben rechts im Repo auf Star:',
        'manager.starLink': 'Stern geben',
      },
      ru: {
        'section.title': 'Быстрые фразы',
        'section.description': 'Ряд кнопок быстрых фраз рядом с полем ввода; отображаемое имя, отправляемый текст, расположение и форма настраиваются отдельно.',
        'dock.manage': 'Управление',
        'dock.openFailed': 'Управляйте фразами в «Настройки → Быстрые фразы»',
        'dock.tooltip': 'Вставить в поле ввода',
        'dock.collapseHint': 'Свернуть ряд в небольшую пилюлю',
        'dock.expandHint': 'Показать быстрые фразы',
        'manager.add': 'Добавить фразу',
        'manager.phrases': 'Фразы',
        'manager.scope': 'Область фраз',
        'manager.scopeGlobal': 'Глобальные',
        'manager.scopeProject': 'Проект',
        'manager.scopeProjectName': 'Текущий проект: {name}',
        'manager.scopeHint': 'Проект ещё не определён — сначала откройте сессию с рабочей папкой.',
        'manager.projectMode': 'Режим текущего проекта',
        'manager.projectModeHint': 'Объединить: сначала фразы проекта, затем глобальные (по умолчанию). Сначала проект: только фразы проекта; если список проекта пуст, используются глобальные фразы.',
        'manager.projectModeMerge': 'Объединить',
        'manager.projectModeProject': 'Сначала проект',
        'manager.projectModeFallback': 'Список проекта пуст — строка сейчас показывает глобальные фразы.',
        'manager.groupDisplay': 'Вид и форма',
        'manager.groupCapacity': 'Взаимодействие и поведение',
        'manager.settings': 'Отображение и поведение',
        'manager.tabsLabel': 'Настройки быстрых фраз',
        'manager.tabPhrases': 'Фразы',
        'manager.tabSettings': 'Отображение и поведение',
        'manager.more': 'Дополнительные настройки',
        'manager.moreEntry': 'Доступ',
        'manager.moreFold': 'Сворачивание',
        'manager.moreMax': 'Максимум',
        'manager.moreOverflow': 'Переполнение',
        'manager.helpShow': 'Показать объяснение',
        'manager.resetOne': 'Сбросить',
        'manager.changedCount': 'Изменено: {n}',
        'manager.showBorder': 'Показывать рамку',
        'manager.showManageEntry': 'Показывать доступ к управлению',
        'manager.showCollapseEntry': 'Показывать кнопку сворачивания',
        'manager.autoFold': 'Сворачивать при вводе',
        'manager.previewSimulate': 'Имитировать ввод',
        'manager.previewNote': 'Наглядный предпросмотр; реальная раскладка зависит от ширины поля.',
        'manager.previewTitle': 'Предпросмотр строки',
        'manager.previewHidden': 'Строка фраз полностью скрыта',
        'manager.previewEmpty': 'Пока нет фраз для отображения',
        'manager.advanced': 'Дополнительные настройки',
        'manager.advancedCount': 'Параметров: {n}',
        'manager.advancedCustom': 'Изменено: {n}',
        'manager.inactiveNotice': 'Некоторые детали кнопок не действуют при текущей форме строки.',
        'manager.inactiveAction': 'Вернуть полную строку',
        'manager.maintenance': 'Обслуживание',
        'manager.count': '{n}',
        'manager.preview': 'Предпросмотр кнопки',
        'manager.untitled': 'Без названия',
        'manager.chars': '{n} символ.',
        'manager.drag': 'Перетащите, чтобы изменить порядок',
        'manager.deleteConfirm': 'Удалить эту фразу',
        'manager.deleteShort': 'Подтвердить',
        'manager.reset': 'Восстановить фразы по умолчанию',
        'manager.resetConfirm': 'Нажмите ещё раз для подтверждения',
        'manager.delete': 'Удалить',
        'manager.moveUp': 'Выше',
        'manager.moveDown': 'Ниже',
        'manager.placement': 'Расположение',
        'manager.placementDock': 'Под полем ввода',
        'manager.placementTop': 'Над полем ввода',
        'manager.placementTool': 'Панель инструментов',
        'manager.placementHint': 'Ряд перемещается сразу после переключения. На узкой панели инструментов способ обработки не поместившихся фраз задаётся параметром «При нехватке места».',
        'manager.clickMode': 'При нажатии на фразу',
        'manager.clickSend': 'Отправить сразу',
        'manager.clickInsert': 'Вставить в поле ввода',
        'manager.clickHint': '«Отправить сразу» отправляет фразу одним нажатием, когда поле пусто; если в нём уже есть текст или вложения, фраза вставляется в позицию курсора — написанное не теряется.',
        'manager.rowMode': 'Вид ряда',
        'manager.rowModeFull': 'Показывать весь ряд',
        'manager.rowModePill': 'Свернуть в пилюлю',
        'manager.rowModeHidden': 'Скрыть полностью',

        'manager.border': 'Рамка',

        'manager.borderHint': 'Убирает обводку у ряда. При выборе «Без рамки» кнопки различаются по фону, сегменты группы разделяются тонкой линией, а кольцо фокуса клавиатуры остаётся видимым.',

        'manager.borderLine': 'С рамкой',

        'manager.borderNone': 'Без рамки',
        'manager.rowModeGroup': 'Группа кнопок',
        'manager.rowModeHint': 'Задаёт вид ряда: «Группа кнопок» соединяет фразы в одну полосу кнопок с общими границами — читается чище и занимает меньше ширины; «Свернуть в пилюлю» оставляет одну небольшую раскрывающуюся пилюлю, а «Скрыть полностью» убирает весь ряд вместе с ней. «Когда в поле есть текст» определяет, сворачивать ли ряд автоматически при наличии черновика.',
        'manager.rowModeHintOff': 'Ряд полностью скрыт: кнопки и пилюля не отображаются. Верните «Показывать весь ряд», «Группа кнопок» или «Свернуть в пилюлю», чтобы восстановить его без перезапуска.',
        'manager.rowHiddenBadge': 'Ряд скрыт',
        'manager.manageEntry': 'Доступ к управлению',
        'manager.manageIcon': 'Значок шестерни',
        'manager.manageHidden': 'Скрыт',
        'manager.manageHint': 'Пункт «Управление» с шестерёнкой в конце строки. Если его скрыть, кнопки фраз останутся, а эта страница по-прежнему открывается через «Настройки → Быстрые фразы».',
        'manager.autoHide': 'Когда в поле есть текст',
        'manager.autoHideFold': 'Сворачивать автоматически',
        'manager.autoHideKeep': 'Оставлять видимым',
        'manager.autoHideHint': 'Сворачивает ряд в небольшую пилюлю, когда в поле есть текст или вложения; нажмите на пилюлю, чтобы временно раскрыть её, не мешая вводу.',
        'manager.density': 'Плотность кнопок',
        'manager.densityStandard': 'Стандартная',
        'manager.densityCompact': 'Компактная',
        'manager.densityComfortable': 'Просторная',
        'manager.densityHint': 'Меняет высоту, отступы и максимальную ширину кнопок; панель инструментов автоматически использует на шаг меньше.',
        'manager.content': 'Содержимое кнопок',
        'manager.contentText': 'Только текст',
        'manager.contentIcon': 'Сначала иконка',
        'manager.contentBoth': 'Иконка + текст',
        'manager.contentHint': '«Сначала иконка» показывает иконку, если она задана, иначе название; «Иконка + текст» показывает оба; «Только текст» всегда показывает название.',
        'manager.maxCount': 'Видимых фраз',
        'manager.maxCountAll': 'Все',
        'manager.maxCountHint': 'Ограничивает число фраз в ряду. Остальные остаются в списке, но не отображаются.',
        'manager.overflow': 'При нехватке места',
        'manager.overflowShed': 'Отбрасывать с конца',
        'manager.overflowWrap': 'Перенос',
        'manager.overflowScroll': 'Горизонтальная прокрутка',
        'manager.overflowHint': '«Отбрасывать с конца» убирает кнопки с конца, сохраняя одну строку; «Перенос» разрешает несколько строк; «Прокрутка» оставляет одну строку с прокруткой. В режиме группы кнопок ряд не переносится, поэтому «Перенос» работает как «Прокрутка».',
        'manager.collapseEntry': 'Кнопка сворачивания',
        'manager.collapseEntryShow': 'Показать',
        'manager.collapseEntryHide': 'Скрыть',
        'manager.collapseEntryHint': 'Управляет кнопкой сворачивания в конце ряда. Если скрыть её, ряд всё равно свернётся автоматически при тексте в поле.',
        'manager.resetSettings': 'Сбросить все настройки',
        'manager.resetSettingsConfirm': 'Нажмите ещё раз, чтобы сбросить настройки',
        'manager.clear': 'Очистить фразы',
        'manager.clearConfirm': 'Нажмите ещё раз, чтобы очистить',
        'manager.hide': 'Скрыть эту фразу',
        'manager.show': 'Показать эту фразу',
        'manager.hiddenBadge': 'Скрыта',
        'manager.pin': 'Всегда показывать',
        'manager.unpin': 'Не показывать всегда',
        'manager.pinnedBadge': 'Всегда видно',
        'manager.pinHint': 'Фразы с постоянным показом остаются, даже если ограничение количества или узкая строка скрыли бы их; это несовместимо со скрытием.',
        'manager.copyToGlobal': 'Копировать в глобальные',
        'manager.copyToProject': 'Копировать в проект',
        'manager.moveToGlobal': 'Переместить в глобальные',
        'manager.moveToProject': 'Переместить в проект',
        'manager.copiedToGlobal': 'Скопировано в глобальные',
        'manager.copiedToProject': 'Скопировано в проект',
        'manager.movedToGlobal': 'Перемещено в глобальные',
        'manager.movedToProject': 'Перемещено в проект',
        'manager.label': 'Отображаемое имя',
        'manager.text': 'Отправляемый текст',
        'manager.labelPlaceholder': 'Текст на кнопке, например: Отправить',
        'manager.textPlaceholder': 'Что вставляет кнопка, например: Закоммитить изменения и запушить в удалённый репозиторий',
        'manager.icon': 'Значок кнопки',
        'manager.iconShort': 'Значок',
        'manager.iconNone': 'Без значка',
        'manager.iconHint': 'Значок влияет только на внешний вид: встроенные значки следуют теме, а вставленный эмодзи тоже работает. Со значком кнопка показывает только его — полный текст остаётся в подсказке.',
        'manager.iconEmojiPlaceholder': 'Вставьте один эмодзи',
        'manager.iconGroupFlow': 'Процесс',
        'manager.iconGroupShip': 'Выпуск',
        'manager.iconGroupVersion': 'Версии',
        'manager.iconGroupDevelop': 'Разработка',
        'manager.iconGroupCollaborate': 'Команда',
        'manager.iconGroupOperate': 'Эксплуатация',
        'manager.iconPlay': 'Продолжить',
        'manager.iconStop': 'Стоп',
        'manager.iconCheck': 'Готово',
        'manager.iconHandoff': 'Передача',
        'manager.iconRollback': 'Откат',
        'manager.iconTag': 'Релиз',
        'manager.iconDeploy': 'Деплой',
        'manager.iconSend': 'Публикация',
        'manager.iconFlame': 'Хотфикс',
        'manager.iconBranch': 'Ветка',
        'manager.iconCommit': 'Коммит',
        'manager.iconPush': 'Пуш',
        'manager.iconPull': 'Пул',
        'manager.iconMerge': 'Слияние',
        'manager.iconBug': 'Фикс',
        'manager.iconFlask': 'Тест',
        'manager.iconWrench': 'Рефакторинг',
        'manager.iconPackage': 'Сборка',
        'manager.iconBook': 'Доки',
        'manager.iconTerminal': 'Терминал',
        'manager.iconCode': 'Код',
        'manager.iconConfig': 'Настройки',
        'manager.iconSearch': 'Поиск',
        'manager.iconTodo': 'Задачи',
        'manager.iconEye': 'Ревью',
        'manager.iconDiscuss': 'Обсудить',
        'manager.iconServer': 'Сервер',
        'manager.iconDatabase': 'БД',
        'manager.iconShield': 'Защита',
        'manager.iconAlert': 'Тревога',
        'manager.empty': 'Список пуст. Добавьте фразу, чтобы начать.',
        'manager.savedHint': 'Изменения сохраняются автоматически и применяются сразу.',
        'manager.saveFailed': 'Не удалось сохранить: хранилище браузера недоступно или переполнено; изменение не применено.',
        'manager.tip': 'Перетащите маркер или используйте ↑↓ для изменения порядка; изменения сохраняются автоматически.',
        'default.continue.label': 'Продолжить',
        'default.continue.text': 'Продолжить',
        'default.commit.label': 'Коммит',
        'default.commit.text': 'Закоммитить изменения и запушить в удалённый репозиторий',
        'default.push.label': 'Пуш',
        'default.push.text': 'Запушить локальные коммиты в удалённый репозиторий',
        'default.release.label': 'Релиз',
        'default.release.text': 'Закоммитить, запушить, опубликовать новую версию и обновить локальную копию',
        'manager.starHint': 'Полезно? Откройте ссылку и нажмите Star в правом верхнем углу репозитория:',
        'manager.starLink': 'Поставить звезду',
      },
      pt: {
        'section.title': 'Frases rápidas',
        'section.description': 'Uma linha de botões de frases ao lado do campo; nomes exibidos, texto enviado, posição e forma são editados separadamente.',
        'dock.manage': 'Gerenciar',
        'dock.openFailed': 'Gerencie em Configurações → Frases rápidas',
        'dock.tooltip': 'Inserir no campo de texto',
        'dock.collapseHint': 'Recolher a linha em uma pequena pílula',
        'dock.expandHint': 'Mostrar as frases rápidas',
        'manager.add': 'Adicionar frase',
        'manager.phrases': 'Frases',
        'manager.scope': 'Escopo das frases',
        'manager.scopeGlobal': 'Global',
        'manager.scopeProject': 'Projeto',
        'manager.scopeProjectName': 'Projeto atual: {name}',
        'manager.scopeHint': 'Nenhum projeto atual ainda — abra primeiro uma sessão com um diretório de trabalho.',
        'manager.projectMode': 'Modo do projeto atual',
        'manager.projectModeHint': 'Combinar: frases do projeto primeiro, globais depois (padrão). Projeto primeiro: apenas frases do projeto; se a lista do projeto estiver vazia, usa as globais.',
        'manager.projectModeMerge': 'Combinar',
        'manager.projectModeProject': 'Projeto primeiro',
        'manager.projectModeFallback': 'A lista do projeto está vazia; a linha mostra as frases globais.',
        'manager.groupDisplay': 'Exibição e forma',
        'manager.groupCapacity': 'Interação e comportamento',
        'manager.settings': 'Exibição e comportamento',
        'manager.tabsLabel': 'Ajustes de frases rápidas',
        'manager.tabPhrases': 'Frases',
        'manager.tabSettings': 'Exibição e comportamento',
        'manager.more': 'Mais ajustes',
        'manager.moreEntry': 'Acesso',
        'manager.moreFold': 'Recolher',
        'manager.moreMax': 'Máx.',
        'manager.moreOverflow': 'Excesso',
        'manager.helpShow': 'Ver explicação',
        'manager.resetOne': 'Redefinir',
        'manager.changedCount': '{n} alterados',
        'manager.showBorder': 'Mostrar borda',
        'manager.showManageEntry': 'Mostrar acesso à gestão',
        'manager.showCollapseEntry': 'Mostrar botão de recolher',
        'manager.autoFold': 'Recolher ao digitar',
        'manager.previewSimulate': 'Simular digitação',
        'manager.previewNote': 'Prévia ilustrativa; o layout real se ajusta à largura do campo.',
        'manager.previewTitle': 'Prévia da linha',
        'manager.previewHidden': 'A linha de frases está totalmente oculta',
        'manager.previewEmpty': 'Ainda não há frases para mostrar',
        'manager.advanced': 'Configurações avançadas',
        'manager.advancedCount': '{n} opções',
        'manager.advancedCustom': '{n} personalizadas',
        'manager.inactiveNotice': 'Alguns detalhes dos botões não têm efeito na forma atual da linha.',
        'manager.inactiveAction': 'Voltar à linha completa',
        'manager.maintenance': 'Manutenção',
        'manager.count': '{n}',
        'manager.preview': 'Prévia do botão',
        'manager.untitled': 'Sem título',
        'manager.chars': '{n} caracteres',
        'manager.drag': 'Arraste para reordenar',
        'manager.deleteConfirm': 'Excluir esta frase',
        'manager.deleteShort': 'Confirmar',
        'manager.reset': 'Restaurar frases padrão',
        'manager.resetConfirm': 'Clique novamente para confirmar',
        'manager.delete': 'Excluir',
        'manager.moveUp': 'Mover para cima',
        'manager.moveDown': 'Mover para baixo',
        'manager.placement': 'Posição',
        'manager.placementDock': 'Abaixo do campo de texto',
        'manager.placementTop': 'Acima do campo de texto',
        'manager.placementTool': 'Barra de ferramentas',
        'manager.placementHint': 'A linha se move assim que você troca a opção. A barra de ferramentas é estreita; como tratar frases que não cabem depende de "Quando faltar espaço".',
        'manager.clickMode': 'Ao clicar na frase',
        'manager.clickSend': 'Enviar diretamente',
        'manager.clickInsert': 'Inserir no campo de texto',
        'manager.clickHint': '«Enviar diretamente» envia a frase com um clique quando o campo está vazio; se já houver texto ou anexos, a frase é inserida no cursor, sem apagar nada do que você estava escrevendo.',
        'manager.rowMode': 'Exibição da linha',
        'manager.rowModeFull': 'Mostrar a linha completa',
        'manager.rowModePill': 'Recolher em pílula',
        'manager.rowModeHidden': 'Ocultar completamente',

        'manager.border': 'Borda',

        'manager.borderHint': 'Remove o contorno da linha. Com «Sem borda», os botões se distinguem pelo preenchimento, os segmentos de um grupo são separados por uma linha fina e o anel de foco do teclado continua visível.',

        'manager.borderLine': 'Com borda',

        'manager.borderNone': 'Sem borda',
        'manager.rowModeGroup': 'Grupo de botões',
        'manager.rowModeHint': 'Controla a forma da linha: «Grupo de botões» une as frases numa única faixa de botões com bordas compartilhadas, mais limpa e com menos largura; «Recolher em pílula» deixa apenas uma pequena pílula expansível, enquanto «Ocultar completamente» remove toda a linha, inclusive a pílula. «Quando o campo tem texto» decide se um rascunho a recolhe automaticamente.',
        'manager.rowModeHintOff': 'A linha está completamente oculta: nenhum botão ou pílula aparece. Volte para «Mostrar a linha completa», «Grupo de botões» ou «Recolher em pílula» para restaurá-la, sem reiniciar.',
        'manager.rowHiddenBadge': 'Linha oculta',
        'manager.manageEntry': 'Acesso à gestão',
        'manager.manageIcon': 'Ícone de engrenagem',
        'manager.manageHidden': 'Oculto',
        'manager.manageHint': 'O acesso «Gerenciar» com engrenagem no fim da linha. Se você o ocultar, os botões de frases continuam e esta página segue acessível em Configurações → Frases rápidas.',
        'manager.autoHide': 'Quando o campo tem texto',
        'manager.autoHideFold': 'Recolher automaticamente',
        'manager.autoHideKeep': 'Manter visível',
        'manager.autoHideHint': 'Recolhe a linha em uma pequena pílula enquanto o campo contém texto ou anexos; clique na pílula para expandi-la sem atrapalhar o que você está escrevendo.',
        'manager.density': 'Densidade dos botões',
        'manager.densityStandard': 'Padrão',
        'manager.densityCompact': 'Compacta',
        'manager.densityComfortable': 'Confortável',
        'manager.densityHint': 'Altera juntos a altura, o preenchimento e a largura máxima dos botões; a barra de ferramentas usa um nível menor.',
        'manager.content': 'Conteúdo dos botões',
        'manager.contentText': 'Apenas texto',
        'manager.contentIcon': 'Ícone primeiro',
        'manager.contentBoth': 'Ícone + texto',
        'manager.contentHint': '“Ícone primeiro” mostra o ícone quando existe e o nome caso contrário; “Ícone + texto” mostra os dois; “Apenas texto” mostra sempre o nome.',
        'manager.maxCount': 'Frases visíveis',
        'manager.maxCountAll': 'Todas',
        'manager.maxCountHint': 'Limita quantas frases aparecem na linha. As demais continuam na lista, apenas não são exibidas.',
        'manager.overflow': 'Quando faltar espaço',
        'manager.overflowShed': 'Descartar do fim',
        'manager.overflowWrap': 'Quebrar linha',
        'manager.overflowScroll': 'Rolagem horizontal',
        'manager.overflowHint': '“Descartar do fim” remove botões do final para manter uma linha; “Quebrar linha” permite várias; “Rolagem” mantém uma linha rolável. No modo de grupo de botões a linha não quebra, então “Quebrar linha” funciona como “Rolagem horizontal”.',
        'manager.collapseEntry': 'Botão de recolher',
        'manager.collapseEntryShow': 'Mostrar',
        'manager.collapseEntryHide': 'Ocultar',
        'manager.collapseEntryHint': 'Controla o botão de recolher no fim da linha. Se oculto, a linha ainda recolhe automaticamente quando o campo tem conteúdo.',
        'manager.resetSettings': 'Restaurar todas as configurações',
        'manager.resetSettingsConfirm': 'Clique novamente para restaurar as configurações',
        'manager.clear': 'Limpar frases',
        'manager.clearConfirm': 'Clique novamente para limpar',
        'manager.hide': 'Ocultar esta frase',
        'manager.show': 'Mostrar esta frase',
        'manager.hiddenBadge': 'Oculta',
        'manager.pin': 'Mostrar sempre',
        'manager.unpin': 'Deixar de mostrar sempre',
        'manager.pinnedBadge': 'Sempre visível',
        'manager.pinHint': 'As frases marcadas como sempre visíveis permanecem mesmo quando o limite visível ou uma linha estreita as ocultaria; é exclusivo com Ocultar.',
        'manager.copyToGlobal': 'Copiar para global',
        'manager.copyToProject': 'Copiar para o projeto',
        'manager.moveToGlobal': 'Mover para global',
        'manager.moveToProject': 'Mover para o projeto',
        'manager.copiedToGlobal': 'Copiado para global',
        'manager.copiedToProject': 'Copiado para o projeto',
        'manager.movedToGlobal': 'Movido para global',
        'manager.movedToProject': 'Movido para o projeto',
        'manager.label': 'Nome de exibição',
        'manager.text': 'Texto enviado',
        'manager.labelPlaceholder': 'Texto do botão, ex.: Enviar',
        'manager.textPlaceholder': 'O que o botão insere, ex.: Fazer commit das alterações e enviar ao remoto',
        'manager.icon': 'Ícone do botão',
        'manager.iconShort': 'Ícone',
        'manager.iconNone': 'Sem ícone',
        'manager.iconHint': 'O ícone só muda a aparência do botão: os ícones integrados seguem o tema e um emoji colado também funciona. Com ícone, o botão mostra apenas o ícone; o texto completo continua na dica.',
        'manager.iconEmojiPlaceholder': 'Cole um emoji',
        'manager.iconGroupFlow': 'Fluxo',
        'manager.iconGroupShip': 'Entrega',
        'manager.iconGroupVersion': 'Versões',
        'manager.iconGroupDevelop': 'Desenvolvimento',
        'manager.iconGroupCollaborate': 'Colaboração',
        'manager.iconGroupOperate': 'Operação',
        'manager.iconPlay': 'Continuar',
        'manager.iconStop': 'Parar',
        'manager.iconCheck': 'Concluído',
        'manager.iconHandoff': 'Passagem',
        'manager.iconRollback': 'Reverter',
        'manager.iconTag': 'Versão',
        'manager.iconDeploy': 'Implantar',
        'manager.iconSend': 'Publicar',
        'manager.iconFlame': 'Hotfix',
        'manager.iconBranch': 'Branch',
        'manager.iconCommit': 'Commit',
        'manager.iconPush': 'Push',
        'manager.iconPull': 'Pull',
        'manager.iconMerge': 'Mesclar',
        'manager.iconBug': 'Corrigir',
        'manager.iconFlask': 'Testar',
        'manager.iconWrench': 'Refatorar',
        'manager.iconPackage': 'Compilar',
        'manager.iconBook': 'Docs',
        'manager.iconTerminal': 'Terminal',
        'manager.iconCode': 'Código',
        'manager.iconConfig': 'Ajustes',
        'manager.iconSearch': 'Pesquisar',
        'manager.iconTodo': 'Pendências',
        'manager.iconEye': 'Revisar',
        'manager.iconDiscuss': 'Discutir',
        'manager.iconServer': 'Servidor',
        'manager.iconDatabase': 'Banco de dados',
        'manager.iconShield': 'Segurança',
        'manager.iconAlert': 'Alerta',
        'manager.empty': 'A lista está vazia. Adicione uma frase para começar.',
        'manager.savedHint': 'As alterações são salvas automaticamente e entram em vigor na hora.',
        'manager.saveFailed': 'Não foi possível salvar: o armazenamento do navegador está indisponível ou cheio; a alteração não foi aplicada.',
        'manager.tip': 'Arraste a alça ou use ↑↓ para reordenar; as alterações são salvas automaticamente.',
        'default.continue.label': 'Continuar',
        'default.continue.text': 'Continuar',
        'default.commit.label': 'Commit',
        'default.commit.text': 'Fazer commit das alterações e enviar ao remoto',
        'default.push.label': 'Push',
        'default.push.text': 'Enviar commits locais ao remoto',
        'default.release.label': 'Publicar',
        'default.release.text': 'Commite, dê push, publique a nova versão e atualize localmente',
        'manager.starHint': 'Gostou? Abra o link e clique em Star no canto superior direito do repositório:',
        'manager.starLink': 'Dar uma estrela',
      },
    }

    var DEFAULT_SPECS = [
      { id: 'continue', label: 'default.continue.label', text: 'default.continue.text' },
      { id: 'release', label: 'default.release.label', text: 'default.release.text' },
    ]

    /* ------------------------------------------------------------------ *
     * Phrase store: module-level state shared by the dock and the manager.
     * ------------------------------------------------------------------ */

    var state = null
    var placement = null
    var clickMode = null
    var listeners = new Set()
    // Set by readStorage() when the stored JSON could not be parsed, so a
    // corrupt value is not mistaken for "no data" and overwritten.
    var storageReadFailed = false

    function uniqueId() {
      return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    }

    function normalize(item, index, idPrefix) {
      if (item === null || typeof item !== 'object') return null
      var label = typeof item.label === 'string' ? item.label : ''
      var text = typeof item.text === 'string' ? item.text : ''
      var icon = typeof item.icon === 'string' ? item.icon : ''
      // An entry with no caption, no sent text and no icon carries no user
      // data; keep it out so a focus/storage refresh does not resurrect junk.
      // A row with an icon survives even while it is still empty.
      if (label === '' && text === '' && icon === '') return null
      var fallbackId = (typeof idPrefix === 'string' ? idPrefix : '') + 'p' + index
      var id = typeof item.id === 'string' && item.id !== '' ? item.id : fallbackId
      // `icon` is a built-in icon name or one emoji/pictograph; old records
      // predate it and simply carry an empty string (text-only chip).
      // `pinned` (always show) and `hidden` are mutually exclusive: a hidden
      // phrase is never pinned, so a stale hand-edited pair cannot conflict.
      var hidden = item.hidden === true
      return {
        id: id,
        label: label,
        text: text,
        icon: icon,
        hidden: hidden,
        pinned: !hidden && item.pinned === true,
      }
    }

    function readStorage() {
      storageReadFailed = false
      try {
        var raw = window.localStorage.getItem(STORAGE_KEY)
        if (raw === null) return null
        var parsed = JSON.parse(raw)
        if (!Array.isArray(parsed)) return null
        var out = []
        var seen = new Set()
        parsed.forEach(function (item, index) {
          var next = normalize(item, index)
          // One id per row: duplicates would collide as React keys and make
          // row-scoped actions (delete confirm, icon picker) hit two rows.
          if (next === null || seen.has(next.id)) return
          seen.add(next.id)
          out.push(next)
        })
        return out
      } catch (error) {
        console.warn('[quick-phrases] could not read stored phrases', error)
        storageReadFailed = true
        return null
      }
    }

    function writeStoredPhrases(next) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        return true
      } catch (error) {
        console.warn('[quick-phrases] could not persist phrases', error)
        return false
      }
    }

    function samePhraseList(left, right) {
      if (!Array.isArray(left) || !Array.isArray(right)) return left === right
      if (left.length !== right.length) return false
      for (var i = 0; i < left.length; i += 1) {
        var a = left[i]
        var b = right[i]
        if (a === null || b === null || a === undefined || b === undefined) return false
        if (a.id !== b.id || a.label !== b.label || a.text !== b.text ||
          a.icon !== b.icon || a.hidden !== b.hidden || a.pinned !== b.pinned) return false
      }
      return true
    }

    function sameProjectMap(left, right) {
      if (left === right) return true
      if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false
      var leftKeys = Object.keys(left)
      var rightKeys = Object.keys(right)
      if (leftKeys.length !== rightKeys.length) return false
      for (var i = 0; i < leftKeys.length; i += 1) {
        var key = leftKeys[i]
        if (!Object.prototype.hasOwnProperty.call(right, key)) return false
        if (!samePhraseList(left[key], right[key])) return false
      }
      return true
    }

    function emit() {
      listeners.forEach(function (listener) {
        try {
          listener()
        } catch (error) {
          console.warn('[quick-phrases] listener failed', error)
        }
      })
    }

    function seededPhrases(t) {
      return DEFAULT_SPECS.map(function (spec) {
        return { id: spec.id, label: t(spec.label), text: t(spec.text), icon: '', hidden: false, pinned: false }
      })
    }

    /** Seeds on first use: stored list wins, otherwise localized defaults. */
    function ensureSeeded(t) {
      if (state !== null) return state
      var stored = readStorage()
      if (stored === null && storageReadFailed) {
        // Unreadable stored value: render the built-in list from memory and
        // leave the raw value untouched so it can still be recovered by hand.
        state = seededPhrases(t)
        return state
      }
      state = stored === null ? seededPhrases(t) : stored
      return state
    }

    function replacePhrases(next) {
      if (!writeStoredPhrases(next)) return false
      state = next
      emit()
      return true
    }

    function updatedPhraseList(list, index, patch) {
      if (!Array.isArray(list) || list[index] === undefined || list[index] === null) return null
      var current = list[index]
      var next = list.slice()
      var nextHidden = typeof patch.hidden === 'boolean' ? patch.hidden : current.hidden === true
      var nextPinned = typeof patch.pinned === 'boolean' ? patch.pinned : current.pinned === true
      // Hide and always-show are mutually exclusive; an explicit patch wins
      // over the inherited value of the other field.
      if (typeof patch.hidden === 'boolean' && patch.hidden) nextPinned = false
      if (typeof patch.pinned === 'boolean' && patch.pinned) nextHidden = false
      if (nextHidden) nextPinned = false
      if (nextPinned) nextHidden = false
      next[index] = {
        id: current.id,
        label: typeof patch.label === 'string' ? patch.label : current.label,
        text: typeof patch.text === 'string' ? patch.text : current.text,
        // Rebuilt field by field, so the icon must be carried explicitly or a
        // rename would silently drop it.
        icon: typeof patch.icon === 'string' ? patch.icon : current.icon,
        hidden: nextHidden,
        pinned: nextPinned,
      }
      return next
    }

    function insertedPhraseList(list) {
      var id = uniqueId()
      return {
        id: id,
        list: (Array.isArray(list) ? list : []).concat([{ id: id, label: '', text: '', icon: '', hidden: false, pinned: false }]),
      }
    }

    function removedPhraseList(list, index) {
      if (!Array.isArray(list) || list[index] === undefined) return null
      return list.filter(function (_item, at) { return at !== index })
    }

    function movedPhraseList(list, index, delta) {
      if (!Array.isArray(list) || list[index] === undefined) return null
      var target = index + delta
      if (target < 0 || target >= list.length) return null
      var next = list.slice()
      var moved = next[index]
      next[index] = next[target]
      next[target] = moved
      return next
    }

    function movedPhraseListTo(list, from, to) {
      if (!Array.isArray(list)) return null
      if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return null
      var next = list.slice()
      var moved = next.splice(from, 1)[0]
      next.splice(to, 0, moved)
      return next
    }

    function updatePhrase(index, patch) {
      if (state === null) return false
      var next = updatedPhraseList(state, index, patch)
      if (next === null) return false
      return replacePhrases(next)
    }

    function insertPhrase() {
      if (state === null) return null
      var result = insertedPhraseList(state)
      return replacePhrases(result.list) ? result.id : null
    }

    function removePhrase(index) {
      if (state === null) return
      var next = removedPhraseList(state, index)
      if (next === null) return
      replacePhrases(next)
    }

    function movePhrase(index, delta) {
      if (state === null) return
      var next = movedPhraseList(state, index, delta)
      if (next === null) return
      replacePhrases(next)
    }

    /** Drag-and-drop reorder: pull one entry out and drop it at `to`. */
    function movePhraseTo(from, to) {
      if (state === null) return
      var next = movedPhraseListTo(state, from, to)
      if (next === null) return
      replacePhrases(next)
    }

    function resetPhrases(t) {
      replacePhrases(seededPhrases(t))
    }

    function subscribe(listener) {
      listeners.add(listener)
      return function () {
        listeners.delete(listener)
      }
    }

    /** Subscribes this component to the shared list and returns the current one. */
    function usePhrases(t) {
      var tick = React.useState(0)
      var setTick = tick[1]
      var current = ensureSeeded(t)
      React.useEffect(function () {
        var unsubscribe = subscribe(function () {
          setTick(function (value) { return value + 1 })
        })
        function refresh() {
          var result = reloadStoresFromStorage()
          if (result.changed) {
            emit()
            return
          }
          if (state !== current) {
            setTick(function (value) { return value + 1 })
          }
        }
        function onStorage(event) {
          if (event === null || event === undefined) return
          if (event.key !== null && event.key !== STORAGE_KEY && event.key !== PROJECTS_KEY && event.key !== PROJECT_MODES_KEY) return
          if (reloadStoresFromStorage().changed) emit()
        }
        function onVisibility() {
          if (typeof document !== 'undefined' && document !== null && document.visibilityState === 'visible') refresh()
        }
        if (typeof window.addEventListener === 'function') {
          window.addEventListener('storage', onStorage)
          window.addEventListener('focus', refresh)
        }
        if (typeof document !== 'undefined' && document !== null && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', onVisibility)
        }
        // Persist the seeded defaults from the effect, never during render;
        // an unreadable stored value still exists, so it is left untouched.
        if (state !== null && !hasStored(STORAGE_KEY)) writeStoredPhrases(state)
        refresh()
        return function () {
          unsubscribe()
          if (typeof window.removeEventListener === 'function') {
            window.removeEventListener('storage', onStorage)
            window.removeEventListener('focus', refresh)
          }
          if (typeof document !== 'undefined' && document !== null && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', onVisibility)
          }
        }
      }, [])
      return current
    }

    /* ------------------------------------------------------------------ *
     * Project phrases: one normalized project path -> phrase list map under
     * PROJECTS_KEY. The global v1 list is never migrated or rewritten; only
     * non-empty project arrays are persisted and stored entries are validated
     * with the same normalize() as the global list.
     * ------------------------------------------------------------------ */

    var projectState = null
    var projectRegistrations = []
    var projectListeners = new Set()
    var activeProjectCache = null
    // Set by readProjectsStorage() on a parse failure, so a corrupt map is
    // neither discarded from memory nor overwritten by the next edit.
    var projectsReadFailed = false

    function readProjectsStorage() {
      projectsReadFailed = false
      try {
        var raw = window.localStorage.getItem(PROJECTS_KEY)
        if (raw === null) return {}
        var parsed = JSON.parse(raw)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
        // Null-prototype map: a project path named "__proto__" must stay an
        // ordinary key instead of hitting the Object prototype setter.
        var out = Object.create(null)
        var seenByKey = Object.create(null)
        Object.keys(parsed).forEach(function (rawKey) {
          if (!Array.isArray(parsed[rawKey])) return
          var key = normalizeProjectPath(rawKey)
          if (key === '') return
          var list = []
          parsed[rawKey].forEach(function (item, index) {
            // Fallback ids are namespaced so they never collide with the
            // global list's ids.
            var next = normalize(item, index, 'project:')
            if (next !== null) list.push(next)
          })
          if (list.length === 0) return
          if (!Array.isArray(out[key])) out[key] = []
          if (seenByKey[key] === undefined) seenByKey[key] = new Set()
          for (var i = 0; i < list.length; i += 1) {
            if (seenByKey[key].has(list[i].id)) continue
            seenByKey[key].add(list[i].id)
            out[key].push(list[i])
          }
        })
        return out
      } catch (error) {
        console.warn('[quick-phrases] could not read stored project phrases', error)
        projectsReadFailed = true
        return {}
      }
    }

    /** Re-reads both stores and reports whether the in-memory caches changed. */
    function reloadStoresFromStorage() {
      var phrasesChanged = false
      var projectsChanged = false
      var modesChanged = false
      var stored = readStorage()
      if (stored === null) {
        if (state !== null) {
          state = null
          phrasesChanged = true
        }
      } else if (!samePhraseList(state, stored)) {
        state = stored
        phrasesChanged = true
      }
      var projects = readProjectsStorage()
      if (projectState === null) {
        projectState = projects
      } else if (!projectsReadFailed && !sameProjectMap(projectState, projects)) {
        projectState = projects
        projectsChanged = true
      }
      var modes = readProjectModesStorage()
      if (projectModesState === null) {
        projectModesState = modes
      } else if (!projectModesReadFailed && !sameProjectModeMap(projectModesState, modes)) {
        projectModesState = modes
        modesChanged = true
      }
      return {
        changed: phrasesChanged || projectsChanged || modesChanged,
        phrases: phrasesChanged,
        projects: projectsChanged,
        modes: modesChanged,
      }
    }

    function ensureProjects() {
      if (projectState === null) projectState = readProjectsStorage()
      return projectState
    }

    function projectPhrases(key) {
      if (typeof key !== 'string' || key === '') return []
      var list = ensureProjects()[key]
      return Array.isArray(list) ? list : []
    }

    function writeStoredProjects(projects) {
      try {
        window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects))
        return true
      } catch (error) {
        console.warn('[quick-phrases] could not persist project phrases', error)
        return false
      }
    }

    function replaceProjectPhrases(key, next) {
      if (typeof key !== 'string' || key === '') return false
      if (projectsReadFailed) {
        // Writing now would rebuild the map from an empty fallback and wipe
        // every other project's phrases; keep the corrupt value for recovery.
        console.warn('[quick-phrases] stored project phrases are unreadable; refusing to overwrite them')
        return false
      }
      var all = ensureProjects()
      var out = Object.create(null)
      Object.keys(all).forEach(function (name) {
        if (Array.isArray(all[name]) && all[name].length > 0) out[name] = all[name]
      })
      if (Array.isArray(next) && next.length > 0) out[key] = next
      else delete out[key]
      if (!writeStoredProjects(out)) return false
      projectState = out
      emit()
      return true
    }

    function updateProjectPhrase(key, index, patch) {
      if (typeof key !== 'string' || key === '') return false
      var next = updatedPhraseList(projectPhrases(key), index, patch)
      if (next === null) return false
      return replaceProjectPhrases(key, next)
    }

    function insertProjectPhrase(key) {
      if (typeof key !== 'string' || key === '') return null
      var result = insertedPhraseList(projectPhrases(key))
      return replaceProjectPhrases(key, result.list) ? result.id : null
    }

    function removeProjectPhrase(key, index) {
      if (typeof key !== 'string' || key === '') return
      var next = removedPhraseList(projectPhrases(key), index)
      if (next === null) return
      replaceProjectPhrases(key, next)
    }

    function moveProjectPhrase(key, index, delta) {
      if (typeof key !== 'string' || key === '') return
      var next = movedPhraseList(projectPhrases(key), index, delta)
      if (next === null) return
      replaceProjectPhrases(key, next)
    }

    function moveProjectPhraseTo(key, from, to) {
      if (typeof key !== 'string' || key === '') return
      var next = movedPhraseListTo(projectPhrases(key), from, to)
      if (next === null) return
      replaceProjectPhrases(key, next)
    }

    /* ------------------------------------------------------------------ *
     * Per-phrase copy / transfer between the global and project scopes.
     * A copy always gets a fresh id; a transfer keeps the id unless the
     * target already uses it. Both append to the target list and preserve
     * every phrase field (label, text, icon, hidden, pinned). A transfer
     * writes the target first and rolls it back if the source write fails.
     * ------------------------------------------------------------------ */

    function clonePhraseWithId(phrase, id) {
      return {
        id: id,
        label: phrase.label,
        text: phrase.text,
        icon: phrase.icon,
        hidden: phrase.hidden === true,
        pinned: phrase.pinned === true,
      }
    }

    function uniquePhraseId(list) {
      var id = uniqueId()
      function exists(candidate) {
        for (var i = 0; i < list.length; i += 1) {
          if (list[i].id === candidate) return true
        }
        return false
      }
      while (exists(id)) id = uniqueId()
      return id
    }

    /** Copies one phrase from `scope` to the other scope; returns whether it persisted. */
    function copyPhraseToOtherScope(scope, index, projectKey) {
      if (scope === 'project') {
        if (typeof projectKey !== 'string' || projectKey === '') return false
        var source = projectPhrases(projectKey)[index]
        if (source === undefined) return false
        // Never rebuild the global list from an empty fallback: that would
        // wipe phrases the store has not loaded yet.
        if (state === null) return false
        var globals = state
        var copy = clonePhraseWithId(source, uniquePhraseId(globals))
        return replacePhrases(globals.concat([copy]))
      }
      if (scope !== 'global') return false
      if (typeof projectKey !== 'string' || projectKey === '') return false
      if (state === null || state[index] === undefined) return false
      var projectList = projectPhrases(projectKey)
      var projectCopy = clonePhraseWithId(state[index], uniquePhraseId(projectList))
      return replaceProjectPhrases(projectKey, projectList.concat([projectCopy]))
    }

    /** Moves one phrase from `scope` to the other scope; returns whether it persisted. */
    function movePhraseToOtherScope(scope, index, projectKey) {
      if (scope === 'project') {
        if (typeof projectKey !== 'string' || projectKey === '') return false
        var sourceList = projectPhrases(projectKey)
        var source = sourceList[index]
        if (source === undefined) return false
        if (state === null) return false
        var globals = state
        var moved = clonePhraseWithId(source, uniquePhraseId(globals))
        if (!replacePhrases(globals.concat([moved]))) return false
        var nextProject = removedPhraseList(sourceList, index)
        if (nextProject === null) return false
        if (!replaceProjectPhrases(projectKey, nextProject)) {
          // The target write succeeded; restore it so a failed transfer does
          // not leave the phrase in both scopes.
          replacePhrases(globals)
          return false
        }
        return true
      }
      if (scope !== 'global') return false
      if (typeof projectKey !== 'string' || projectKey === '') return false
      if (state === null || state[index] === undefined) return false
      var globalList = state
      var projectList = projectPhrases(projectKey)
      var movedProject = clonePhraseWithId(globalList[index], uniquePhraseId(projectList))
      if (!replaceProjectPhrases(projectKey, projectList.concat([movedProject]))) return false
      var nextGlobal = removedPhraseList(globalList, index)
      if (nextGlobal === null) return false
      if (!replacePhrases(nextGlobal)) {
        replaceProjectPhrases(projectKey, projectList)
        return false
      }
      return true
    }

    /** Subscribes a component to the project store and returns one project's list. */
    function useProjectPhrases(projectKey) {
      var tick = React.useState(0)
      var setTick = tick[1]
      var current = projectPhrases(projectKey)
      React.useEffect(function () {
        var unsubscribe = subscribe(function () {
          setTick(function (value) { return value + 1 })
        })
        function refresh() {
          var result = reloadStoresFromStorage()
          if (result.changed) {
            emit()
            return
          }
          if (!samePhraseList(projectPhrases(projectKey), current)) {
            setTick(function (value) { return value + 1 })
          }
        }
        function onStorage(event) {
          if (event === null || event === undefined) return
          if (event.key !== null && event.key !== STORAGE_KEY && event.key !== PROJECTS_KEY && event.key !== PROJECT_MODES_KEY) return
          if (reloadStoresFromStorage().changed) emit()
        }
        function onVisibility() {
          if (typeof document !== 'undefined' && document !== null && document.visibilityState === 'visible') refresh()
        }
        if (typeof window.addEventListener === 'function') {
          window.addEventListener('storage', onStorage)
          window.addEventListener('focus', refresh)
        }
        if (typeof document !== 'undefined' && document !== null && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', onVisibility)
        }
        refresh()
        return function () {
          unsubscribe()
          if (typeof window.removeEventListener === 'function') {
            window.removeEventListener('storage', onStorage)
            window.removeEventListener('focus', refresh)
          }
          if (typeof document !== 'undefined' && document !== null && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', onVisibility)
          }
        }
      }, [projectKey])
      return projectPhrases(projectKey)
    }

    /* ------------------------------------------------------------------ *
     * Project effective mode: per-project phrase resolution. The default
     * (`merge`) keeps the historical project-first + global-after list; the
     * `project` mode shows only project phrases and falls back to global when
     * the project list is empty. Only non-default values are persisted.
     * ------------------------------------------------------------------ */

    var projectModesState = null
    var projectModesReadFailed = false

    function readProjectModesStorage() {
      projectModesReadFailed = false
      try {
        var raw = window.localStorage.getItem(PROJECT_MODES_KEY)
        if (raw === null) return Object.create(null)
        var parsed = JSON.parse(raw)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return Object.create(null)
        var out = Object.create(null)
        Object.keys(parsed).forEach(function (rawKey) {
          var key = normalizeProjectPath(rawKey)
          if (key === '') return
          // `merge` is the default and is never persisted; an explicit merge
          // entry from an older/hand-edited value is simply ignored.
          if (parsed[rawKey] !== 'project') return
          out[key] = 'project'
        })
        return out
      } catch (error) {
        console.warn('[quick-phrases] could not read stored project modes', error)
        projectModesReadFailed = true
        return Object.create(null)
      }
    }

    function sameProjectModeMap(left, right) {
      if (left === right) return true
      if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false
      var leftKeys = Object.keys(left)
      var rightKeys = Object.keys(right)
      if (leftKeys.length !== rightKeys.length) return false
      for (var i = 0; i < leftKeys.length; i += 1) {
        var key = leftKeys[i]
        if (right[key] !== left[key]) return false
      }
      return true
    }

    function ensureProjectModes() {
      if (projectModesState === null) projectModesState = readProjectModesStorage()
      return projectModesState
    }

    function projectModeOf(key) {
      if (typeof key !== 'string' || key === '') return DEFAULT_PROJECT_MODE
      var mode = ensureProjectModes()[key]
      return mode === 'project' ? 'project' : DEFAULT_PROJECT_MODE
    }

    function writeStoredProjectModes(modes) {
      try {
        if (Object.keys(modes).length === 0) window.localStorage.removeItem(PROJECT_MODES_KEY)
        else window.localStorage.setItem(PROJECT_MODES_KEY, JSON.stringify(modes))
        return true
      } catch (error) {
        console.warn('[quick-phrases] could not persist project modes', error)
        return false
      }
    }

    function setProjectMode(key, mode) {
      if (typeof key !== 'string' || key === '') return false
      if (PROJECT_MODES.indexOf(mode) < 0) return false
      if (projectModesReadFailed) {
        // Writing now would rebuild the map from an empty fallback and wipe
        // every other project's mode; keep the corrupt value for recovery.
        console.warn('[quick-phrases] stored project modes are unreadable; refusing to overwrite them')
        return false
      }
      var all = ensureProjectModes()
      var out = Object.create(null)
      Object.keys(all).forEach(function (name) {
        if (all[name] === 'project') out[name] = 'project'
      })
      if (mode === 'project') out[key] = 'project'
      else delete out[key]
      if (!writeStoredProjectModes(out)) return false
      projectModesState = out
      emit()
      return true
    }

    /** Subscribes a component to the project-mode store and returns one project's mode. */
    function useProjectMode(projectKey) {
      var tick = React.useState(0)
      var setTick = tick[1]
      React.useEffect(function () {
        var unsubscribe = subscribe(function () {
          setTick(function (value) { return value + 1 })
        })
        function refresh() {
          var result = reloadStoresFromStorage()
          if (result.changed) {
            emit()
            return
          }
          setTick(function (value) { return value + 1 })
        }
        function onStorage(event) {
          if (event === null || event === undefined) return
          if (event.key !== null && event.key !== PROJECT_MODES_KEY) return
          if (reloadStoresFromStorage().changed) emit()
        }
        function onVisibility() {
          if (typeof document !== 'undefined' && document !== null && document.visibilityState === 'visible') refresh()
        }
        if (typeof window.addEventListener === 'function') {
          window.addEventListener('storage', onStorage)
          window.addEventListener('focus', refresh)
        }
        if (typeof document !== 'undefined' && document !== null && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', onVisibility)
        }
        refresh()
        return function () {
          unsubscribe()
          if (typeof window.removeEventListener === 'function') {
            window.removeEventListener('storage', onStorage)
            window.removeEventListener('focus', refresh)
          }
          if (typeof document !== 'undefined' && document !== null && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', onVisibility)
          }
        }
      }, [projectKey])
      return projectModeOf(projectKey)
    }

    /**
     * Identity of a displayed option: caption, icon and sent text. Ids differ
     * across scopes (copying a phrase mints a new id), so they are not part of
     * the identity; two entries sharing it are the same option to the user.
     */
    function phraseSignature(phrase) {
      return phrase.label + '\u0000' + phrase.text + '\u0000' + phrase.icon
    }

    /**
     * Picks the visible phrase entries for a project. `merge` keeps the
     * historical project-first + global-after order; `project` uses only the
     * project list and falls back to global when that list is empty (checked
     * on the raw list, before visibility filtering). Text-less and hidden
     * phrases are dropped before duplicate merging, so a hidden copy never
     * suppresses the one that would actually show. In merge mode a global
     * phrase identical to a shown project phrase collapses into it — one
     * option, not two — and the surviving project chip is pinned when either
     * copy is pinned. Entries keep their origin so project rows and global
     * rows never share a width cache slot.
     */
    function resolveScope(projectPhrases, globalPhrases, mode) {
      var projectOnly = mode === 'project' && projectPhrases.length > 0
      var fallbackGlobal = mode === 'project' && projectPhrases.length === 0
      var projectEntries = []
      var globalEntries = []
      if (!fallbackGlobal) {
        projectPhrases.forEach(function (phrase) {
          if (phrase.text.trim() === '' || phrase.hidden === true) return
          projectEntries.push({ phrase: phrase, cacheId: 'project:' + phrase.id, project: true })
        })
      }
      if (!projectOnly) {
        globalPhrases.forEach(function (phrase) {
          if (phrase.text.trim() === '' || phrase.hidden === true) return
          globalEntries.push({ phrase: phrase, cacheId: phrase.id, project: false })
        })
      }
      var projectAtBySignature = Object.create(null)
      var out = projectEntries.slice()
      projectEntries.forEach(function (entry, at) {
        var signature = phraseSignature(entry.phrase)
        if (projectAtBySignature[signature] === undefined) projectAtBySignature[signature] = at
      })
      globalEntries.forEach(function (entry) {
        var at = projectAtBySignature[phraseSignature(entry.phrase)]
        if (at === undefined) {
          out.push(entry)
          return
        }
        if (entry.phrase.pinned === true && out[at].phrase.pinned !== true) {
          var kept = out[at]
          out[at] = {
            phrase: Object.assign({}, kept.phrase, { pinned: true }),
            cacheId: kept.cacheId,
            project: kept.project,
          }
        }
      })
      return out
    }

    /**
     * Applies the visible-phrase cap while keeping every pinned phrase. Pinned
     * phrases consume slots first; unpinned phrases fill the remaining budget
     * in list order. When pinned phrases alone exceed the cap, all of them are
     * kept (the cap is a preference, not a reason to hide an always-shown
     * phrase). `limit === null` means no cap.
     */
    function limitByPinned(items, limit, isPinned) {
      if (limit === null) return items.slice()
      var pinnedCount = 0
      for (var i = 0; i < items.length; i += 1) {
        if (isPinned(items[i])) pinnedCount += 1
      }
      var budget = Math.max(0, limit - pinnedCount)
      var out = []
      var unpinned = 0
      for (var j = 0; j < items.length; j += 1) {
        if (isPinned(items[j])) {
          out.push(items[j])
          continue
        }
        if (unpinned < budget) {
          out.push(items[j])
          unpinned += 1
        }
      }
      return out
    }

    /**
     * Canonical project key. POSIX paths keep their case and only drop trailing
     * slashes (`/` stays `/`); Windows drive paths lowercase to `c:/...` with
     * drive roots as `c:/`; UNC paths lowercase to `//server/share`.
     */
    function normalizeProjectPath(raw) {
      if (typeof raw !== 'string') return ''
      var value = raw.trim()
      if (value === '') return ''
      if (/^[A-Za-z]:/.test(value)) {
        var drive = value.charAt(0).toLowerCase() + ':'
        var rest = value.slice(2).replace(/\\/g, '/').toLowerCase()
        while (rest.length > 1 && rest.charAt(rest.length - 1) === '/') rest = rest.slice(0, -1)
        if (rest === '') return drive + '/'
        if (rest.charAt(0) !== '/') rest = '/' + rest
        return drive + rest
      }
      if (value.indexOf('\\\\') === 0 || value.indexOf('//') === 0) {
        var unc = value.replace(/\\/g, '/').toLowerCase()
        while (unc.length > 2 && unc.charAt(unc.length - 1) === '/') unc = unc.slice(0, -1)
        return unc
      }
      while (value.length > 1) {
        var last = value.charAt(value.length - 1)
        if (last !== '/') break
        value = value.slice(0, -1)
      }
      return value
    }

    function projectBasename(path) {
      if (typeof path !== 'string') return ''
      var value = path.trim()
      if (value === '') return ''
      while (value.length > 1) {
        var last = value.charAt(value.length - 1)
        if (last !== '/' && last !== '\\') break
        var stem = value.slice(0, -1)
        if (stem === '' || /^[A-Za-z]:$/.test(stem)) break
        value = stem
      }
      if (value === '/' || value === '\\' || /^[A-Za-z]:[\\/]?$/.test(value)) return value
      var cut = Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\'))
      return cut >= 0 ? value.slice(cut + 1) : value
    }

    /**
     * Canonical source path for one session, highest priority first. DSH 0.4
     * projects the session's *current* working directory separately from the
     * original `cwd` in the session list; a session can move to another project
     * without a new session id, so the projection must win over the original
     * directory and the workspace's main folder.
     */
    function resolveProject(workingDirectory, sessionCwd, workspacePath, workspaceTitle) {
      var source = ''
      var candidates = [workingDirectory, sessionCwd, workspacePath]
      for (var i = 0; i < candidates.length; i += 1) {
        if (typeof candidates[i] === 'string' && candidates[i].trim() !== '') {
          source = candidates[i]
          break
        }
      }
      var key = normalizeProjectPath(source)
      if (key === '') return null
      var title = typeof workspaceTitle === 'string' ? workspaceTitle.trim() : ''
      var name = title !== '' ? title : projectBasename(source)
      return { key: key, name: name !== '' ? name : key }
    }

    function sameProjectValue(left, right) {
      if (left === null || left === undefined) return right === null || right === undefined
      if (right === null || right === undefined) return false
      return left.key === right.key && left.name === right.name
    }

    function deriveActiveProject() {
      if (projectRegistrations.length === 0) return null
      var project = projectRegistrations[projectRegistrations.length - 1].project
      return project === null || project === undefined ? null : project
    }

    function refreshActiveProject() {
      var next = deriveActiveProject()
      if (sameProjectValue(activeProjectCache, next)) return
      activeProjectCache = next
      projectListeners.forEach(function (listener) {
        try {
          listener()
        } catch (error) {
          console.warn('[quick-phrases] project listener failed', error)
        }
      })
    }

    /** Registers one mounted Chips row's project; later registrations win. */
    function registerProject(token, project) {
      for (var i = projectRegistrations.length - 1; i >= 0; i -= 1) {
        if (projectRegistrations[i].token === token) projectRegistrations.splice(i, 1)
      }
      projectRegistrations.push({ token: token, project: project })
      refreshActiveProject()
    }

    function unregisterProject(token) {
      var removed = false
      for (var i = projectRegistrations.length - 1; i >= 0; i -= 1) {
        if (projectRegistrations[i].token === token) {
          projectRegistrations.splice(i, 1)
          removed = true
        }
      }
      if (removed) refreshActiveProject()
    }

    /** Moves this Chips token to the end (the gear's project wins); no-op notifications skipped. */
    function touchProject(token, project) {
      for (var i = projectRegistrations.length - 1; i >= 0; i -= 1) {
        if (projectRegistrations[i].token === token) projectRegistrations.splice(i, 1)
      }
      projectRegistrations.push({ token: token, project: project })
      refreshActiveProject()
    }

    function subscribeActiveProject(listener) {
      projectListeners.add(listener)
      return function () {
        projectListeners.delete(listener)
      }
    }

    /** Subscribes the manager page to the last registered mounted Chips project. */
    function useActiveProject() {
      var state = React.useState(function () { return activeProjectCache })
      var project = state[0]
      var setProject = state[1]
      React.useEffect(function () {
        setProject(activeProjectCache)
        return subscribeActiveProject(function () {
          setProject(activeProjectCache)
        })
      }, [])
      return project
    }

    /* ------------------------------------------------------------------ *
     * Placement store: which composer slot the row lives in.
     * ------------------------------------------------------------------ */

    function isPlacement(value) {
      for (var i = 0; i < PLACEMENTS.length; i += 1) {
        if (PLACEMENTS[i].value === value) return true
      }
      return false
    }

    function readPlacement() {
      try {
        var raw = window.localStorage.getItem(PLACEMENT_KEY)
        if (raw !== null && isPlacement(raw)) return raw
      } catch (error) {
        console.warn('[quick-phrases] could not read the stored placement', error)
      }
      return DEFAULT_PLACEMENT
    }

    function ensurePlacement() {
      if (placement !== null) return placement
      placement = readPlacement()
      return placement
    }

    function setPlacement(next) {
      if (!isPlacement(next) || next === ensurePlacement()) return
      try {
        window.localStorage.setItem(PLACEMENT_KEY, next)
      } catch (error) {
        console.warn('[quick-phrases] could not persist the placement', error)
        return
      }
      placement = next
      emit()
    }

    function resetPlacement(next) {
      placement = isPlacement(next) ? next : DEFAULT_PLACEMENT
      try {
        window.localStorage.removeItem(PLACEMENT_KEY)
      } catch (error) {
        console.warn('[quick-phrases] could not clear the placement', error)
      }
      emit()
    }

    /** In-memory Host default; the stored key stays absent. */
    function seedPlacement(next) {
      if (!isPlacement(next) || next === ensurePlacement()) return
      placement = next
      emit()
    }

    /** Subscribes a component to the shared placement and returns the current one. */
    function usePlacement() {
      var tick = React.useState(0)
      var setTick = tick[1]
      React.useEffect(function () {
        var unsubscribe = subscribe(function () {
          setTick(function (value) { return value + 1 })
        })
        function onStorage(event) {
          if (event.key !== PLACEMENT_KEY) return
          placement = readPlacement()
          setTick(function (value) { return value + 1 })
        }
        window.addEventListener('storage', onStorage)
        return function () {
          unsubscribe()
          window.removeEventListener('storage', onStorage)
        }
      }, [])
      return ensurePlacement()
    }

    /* ------------------------------------------------------------------ *
     * Click store: send the phrase at once, or only fill it in.
     * ------------------------------------------------------------------ */

    function isClickMode(value) {
      return CLICK_MODES.indexOf(value) >= 0
    }

    function readClickMode() {
      try {
        var raw = window.localStorage.getItem(CLICK_KEY)
        if (raw !== null && isClickMode(raw)) return raw
      } catch (error) {
        console.warn('[quick-phrases] could not read the stored click mode', error)
      }
      return DEFAULT_CLICK
    }

    function ensureClickMode() {
      if (clickMode !== null) return clickMode
      clickMode = readClickMode()
      return clickMode
    }

    function setClickMode(next) {
      if (!isClickMode(next) || next === ensureClickMode()) return
      try {
        window.localStorage.setItem(CLICK_KEY, next)
      } catch (error) {
        console.warn('[quick-phrases] could not persist the click mode', error)
        return
      }
      clickMode = next
      emit()
    }

    function resetClickMode(next) {
      clickMode = isClickMode(next) ? next : DEFAULT_CLICK
      try {
        window.localStorage.removeItem(CLICK_KEY)
      } catch (error) {
        console.warn('[quick-phrases] could not clear the click mode', error)
      }
      emit()
    }

    /** In-memory Host default; the stored key stays absent. */
    function seedClickMode(next) {
      if (!isClickMode(next) || next === ensureClickMode()) return
      clickMode = next
      emit()
    }

    /** Subscribes a component to the shared click mode and returns the current one. */
    function useClickMode() {
      var tick = React.useState(0)
      var setTick = tick[1]
      React.useEffect(function () {
        var unsubscribe = subscribe(function () {
          setTick(function (value) { return value + 1 })
        })
        function onStorage(event) {
          if (event.key !== CLICK_KEY) return
          clickMode = readClickMode()
          setTick(function (value) { return value + 1 })
        }
        window.addEventListener('storage', onStorage)
        return function () {
          unsubscribe()
          window.removeEventListener('storage', onStorage)
        }
      }, [])
      return ensureClickMode()
    }

    /* ------------------------------------------------------------------ *
     * Visibility: the row folds into a pill, and the manager can hide it
     * entirely (no pill, nothing rendered; only Settings brings it back).
     * ------------------------------------------------------------------ */

    /**
     * One localStorage-backed string toggle shared by the dock and the manager.
     * `values` is the whitelist, so a hand-edited storage entry can never put a
     * component into a state it does not know how to render.
     */
    function makeEnumStore(key, values, fallback, label) {
      var current = null

      function isValue(value) {
        return values.indexOf(value) >= 0
      }

      function read() {
        try {
          var raw = window.localStorage.getItem(key)
          if (raw !== null && isValue(raw)) return raw
        } catch (error) {
          console.warn('[quick-phrases] could not read the stored ' + label, error)
        }
        return fallback
      }

      function ensure() {
        if (current !== null) return current
        current = read()
        return current
      }

      function set(next) {
        if (!isValue(next) || next === ensure()) return
        try {
          window.localStorage.setItem(key, next)
        } catch (error) {
          console.warn('[quick-phrases] could not persist the ' + label, error)
          return
        }
        current = next
        emit()
      }

      /**
       * Applies a Host Config default in memory without writing localStorage,
       * so a later Host edit still takes effect until the user picks a value
       * in Settings.
       */
      function seed(next) {
        if (!isValue(next) || next === ensure()) return
        current = next
        emit()
      }

      /**
       * Returns to `next` (or the built-in fallback) and drops the stored key,
       * so the Host Config default applies again on the next start.
       */
      function reset(next) {
        var value = isValue(next) ? next : fallback
        current = value
        try {
          window.localStorage.removeItem(key)
        } catch (error) {
          console.warn('[quick-phrases] could not clear the ' + label, error)
        }
        emit()
      }

      /** Subscribes a component to this toggle and returns the current value. */
      function use() {
        var tick = React.useState(0)
        var setTick = tick[1]
        React.useEffect(function () {
          var unsubscribe = subscribe(function () {
            setTick(function (value) { return value + 1 })
          })
          function onStorage(event) {
            if (event.key !== key) return
            current = read()
            setTick(function (value) { return value + 1 })
          }
          window.addEventListener('storage', onStorage)
          return function () {
            unsubscribe()
            window.removeEventListener('storage', onStorage)
          }
        }, [])
        return ensure()
      }

      return { read: read, set: set, seed: seed, reset: reset, use: use }
    }

    var collapseStore = makeEnumStore(COLLAPSE_KEY, ['0', '1'], '0', 'collapsed state')
    var autoHideStore = makeEnumStore(AUTOHIDE_KEY, AUTO_HIDE_MODES, DEFAULT_AUTO_HIDE, 'auto-hide mode')
    var hiddenStore = makeEnumStore(HIDDEN_KEY, ['0', '1'], '0', 'row hidden state')
    var manageStore = makeEnumStore(MANAGE_KEY, MANAGE_MODES, DEFAULT_MANAGE, 'manage entry mode')
    var rowStyleStore = makeEnumStore(ROW_STYLE_KEY, ROW_STYLES, DEFAULT_ROW_STYLE, 'row style')
    var borderStore = makeEnumStore(BORDER_KEY, BORDER_MODES, DEFAULT_BORDER, 'chip border style')
    var densityStore = makeEnumStore(DENSITY_KEY, DENSITY_MODES, DEFAULT_DENSITY, 'chip density')
    var contentStore = makeEnumStore(CONTENT_KEY, CONTENT_MODES, DEFAULT_CONTENT, 'chip content')
    var maxCountStore = makeEnumStore(MAX_COUNT_KEY, MAX_COUNT_MODES, DEFAULT_MAX_COUNT, 'visible chip count')
    var overflowStore = makeEnumStore(OVERFLOW_KEY, OVERFLOW_MODES, DEFAULT_OVERFLOW, 'overflow mode')
    var collapseEntryStore = makeEnumStore(COLLAPSE_ENTRY_KEY, COLLAPSE_ENTRY_MODES, DEFAULT_COLLAPSE_ENTRY, 'collapse entry')

    function useCollapsed() {
      return collapseStore.use() === '1'
    }

    function setCollapsed(value) {
      collapseStore.set(value ? '1' : '0')
    }

    function useAutoHide() {
      return autoHideStore.use()
    }

    function setAutoHide(value) {
      autoHideStore.set(value)
    }

    /** `true` while the manager keeps the whole row out of the UI. */
    function useHidden() {
      return hiddenStore.use() === '1'
    }

    function setHidden(value) {
      hiddenStore.set(value ? '1' : '0')
    }

    /** `text` | `icon` | `hidden`, default `text`. */
    function useManageEntry() {
      return manageStore.use()
    }

    function setManageEntry(value) {
      manageStore.set(value)
    }

    /** `row` | `group`, default `row`. */
    function useRowStyle() {
      return rowStyleStore.use()
    }

    function setRowStyle(value) {
      rowStyleStore.set(value)
    }

    /** `line` | `none`, default `line`. */
    function useChipBorder() {
      return borderStore.use()
    }

    function setChipBorder(value) {
      borderStore.set(value)
    }

    /** `standard` | `compact` | `comfortable`, default `standard`. */
    function useChipDensity() {
      return densityStore.use()
    }

    function setChipDensity(value) {
      densityStore.set(value)
    }

    /** `text` | `icon` | `both`, default `icon` (icon wins when present). */
    function useChipContent() {
      return contentStore.use()
    }

    function setChipContent(value) {
      contentStore.set(value)
    }

    /** `all` | `3` | `5` | `8` | `12`, default `all`. */
    function useMaxCount() {
      return maxCountStore.use()
    }

    function setMaxCount(value) {
      maxCountStore.set(value)
    }

    /** `shed` | `wrap` | `scroll`, default `shed` (current behaviour). */
    function useOverflowMode() {
      return overflowStore.use()
    }

    function setOverflowMode(value) {
      overflowStore.set(value)
    }

    /** `show` | `hide`, default `show`. */
    function useCollapseEntry() {
      return collapseEntryStore.use()
    }

    function setCollapseEntry(value) {
      collapseEntryStore.set(value)
    }

    /* ------------------------------------------------------------------ *
     * Host Config bridge. The Host half (index.js) serves its current row
     * config at /plugins/dsh-quick-phrases/config; this module only uses it
     * to seed keys the user has never written. Local Settings always win, and
     * “restore all settings” drops the local keys so the Host values apply
     * again.
     * ------------------------------------------------------------------ */

    var HOST_CONFIG_PATH = '/plugins/dsh-quick-phrases/config'
    var hostDefaults = null
    var hostDefaultsWatchers = new Set()

    /** Notifies the manager page when the Host defaults arrive mid-session. */
    function subscribeHostDefaults(listener) {
      hostDefaultsWatchers.add(listener)
      return function () { hostDefaultsWatchers.delete(listener) }
    }

    function hasStored(key) {
      try {
        return window.localStorage.getItem(key) !== null
      } catch (error) {
        // Unreadable storage: treat the key as absent so Host defaults still
        // seed into memory (seeding never writes storage itself).
        console.warn('[quick-phrases] could not inspect stored settings', error)
        return false
      }
    }

    function pickMode(value, values) {
      return typeof value === 'string' && values.indexOf(value) >= 0 ? value : null
    }

    /** Shape-check the Host payload; unknown fields and values are ignored. */
    function normalizeHostConfig(raw) {
      if (raw === null || typeof raw !== 'object') return null
      var out = {}
      if (isPlacement(raw.placement)) out.placement = raw.placement
      if (isClickMode(raw.click)) out.click = raw.click
      if (pickMode(raw.rowMode, ROW_MODES) !== null) out.rowMode = raw.rowMode
      if (pickMode(raw.border, BORDER_MODES) !== null) out.border = raw.border
      if (pickMode(raw.manage, MANAGE_MODES) !== null) out.manage = raw.manage
      if (pickMode(raw.autoHide, AUTO_HIDE_MODES) !== null) out.autoHide = raw.autoHide
      if (pickMode(raw.density, DENSITY_MODES) !== null) out.density = raw.density
      if (pickMode(raw.content, CONTENT_MODES) !== null) out.content = raw.content
      if (pickMode(raw.maxCount, MAX_COUNT_MODES) !== null) out.maxCount = raw.maxCount
      if (pickMode(raw.overflow, OVERFLOW_MODES) !== null) out.overflow = raw.overflow
      if (pickMode(raw.collapse, COLLAPSE_ENTRY_MODES) !== null) out.collapse = raw.collapse
      return out
    }

    function seedEnum(key, store, value) {
      if (value === null || value === undefined || hasStored(key)) return
      store.seed(value)
    }

    /**
     * Host row config drives only keys that have never been written. The three
     * row-mode keys are seeded from the Host's single `rowMode` value without
     * touching keys the user already owns.
     */
    function applyHostDefaults(raw) {
      var config = normalizeHostConfig(raw)
      if (config === null) return
      hostDefaults = config
      if (config.placement !== undefined && !hasStored(PLACEMENT_KEY)) seedPlacement(config.placement)
      if (config.click !== undefined && !hasStored(CLICK_KEY)) seedClickMode(config.click)
      seedEnum(BORDER_KEY, borderStore, config.border)
      seedEnum(MANAGE_KEY, manageStore, config.manage)
      seedEnum(AUTOHIDE_KEY, autoHideStore, config.autoHide)
      seedEnum(DENSITY_KEY, densityStore, config.density)
      seedEnum(CONTENT_KEY, contentStore, config.content)
      seedEnum(MAX_COUNT_KEY, maxCountStore, config.maxCount)
      seedEnum(OVERFLOW_KEY, overflowStore, config.overflow)
      seedEnum(COLLAPSE_ENTRY_KEY, collapseEntryStore, config.collapse)
      var rowMode = config.rowMode
      if (rowMode !== undefined) {
        seedEnum(HIDDEN_KEY, hiddenStore, rowMode === 'hidden' ? '1' : '0')
        seedEnum(COLLAPSE_KEY, collapseStore, rowMode === 'pill' ? '1' : '0')
        seedEnum(ROW_STYLE_KEY, rowStyleStore, rowMode === 'group' ? 'group' : 'row')
      }
      hostDefaultsWatchers.forEach(function (listener) { listener() })
    }

    /** Effective defaults: Host Config when present, built-in otherwise. */
    function effectiveDefaults() {
      var config = hostDefaults || {}
      return {
        placement: isPlacement(config.placement) ? config.placement : DEFAULT_PLACEMENT,
        click: isClickMode(config.click) ? config.click : DEFAULT_CLICK,
        rowMode: pickMode(config.rowMode, ROW_MODES) || 'full',
        border: pickMode(config.border, BORDER_MODES) || DEFAULT_BORDER,
        manage: config.manage === 'hidden' ? 'hidden' : 'icon',
        autoHide: pickMode(config.autoHide, AUTO_HIDE_MODES) || DEFAULT_AUTO_HIDE,
        density: pickMode(config.density, DENSITY_MODES) || DEFAULT_DENSITY,
        content: pickMode(config.content, CONTENT_MODES) || DEFAULT_CONTENT,
        maxCount: pickMode(config.maxCount, MAX_COUNT_MODES) || DEFAULT_MAX_COUNT,
        overflow: pickMode(config.overflow, OVERFLOW_MODES) || DEFAULT_OVERFLOW,
        collapse: pickMode(config.collapse, COLLAPSE_ENTRY_MODES) || DEFAULT_COLLAPSE_ENTRY,
      }
    }

    /** Resets the three stored keys behind the single row-mode choice. */
    function resetRowModeSetting() {
      var config = hostDefaults || {}
      var mode = pickMode(config.rowMode, ROW_MODES) || 'full'
      hiddenStore.reset(mode === 'hidden' ? '1' : '0')
      collapseStore.reset(mode === 'pill' ? '1' : '0')
      rowStyleStore.reset(mode === 'group' ? 'group' : 'row')
    }

    /** Resets one of the eleven settings to its effective default. */
    function resetOneSetting(setting) {
      var config = hostDefaults || {}
      var defaults = effectiveDefaults()
      if (setting === 'placement') {
        resetPlacement(defaults.placement)
        return
      }
      if (setting === 'click') {
        resetClickMode(defaults.click)
        return
      }
      if (setting === 'rowMode') {
        resetRowModeSetting()
        return
      }
      if (setting === 'border') borderStore.reset(defaults.border)
      else if (setting === 'density') densityStore.reset(defaults.density)
      else if (setting === 'content') contentStore.reset(defaults.content)
      else if (setting === 'maxCount') maxCountStore.reset(defaults.maxCount)
      else if (setting === 'overflow') overflowStore.reset(defaults.overflow)
      else if (setting === 'collapse') collapseEntryStore.reset(defaults.collapse)
      else if (setting === 'autoHide') autoHideStore.reset(defaults.autoHide)
      else if (setting === 'manage') manageStore.reset(config.manage)
    }

    /** Restores every setting to its Host Config value (or built-in default). */
    function resetAllSettings() {
      var config = hostDefaults || {}
      resetPlacement(config.placement)
      resetClickMode(config.click)
      autoHideStore.reset(config.autoHide)
      manageStore.reset(config.manage)
      borderStore.reset(config.border)
      densityStore.reset(config.density)
      contentStore.reset(config.content)
      maxCountStore.reset(config.maxCount)
      overflowStore.reset(config.overflow)
      collapseEntryStore.reset(config.collapse)
      resetRowModeSetting()
    }

    function loadHostDefaults() {
      if (typeof fetch !== 'function') return Promise.resolve(null)
      return fetch(HOST_CONFIG_PATH, {
        method: 'GET',
        headers: { accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
      }).then(function (response) {
        if (!response || !response.ok) return null
        return response.json()
      }).then(function (body) {
        return body !== null && typeof body === 'object' ? body.config : null
      }).catch(function () {
        return null
      })
    }

    /**
     * Derives the row-mode choice value. Hidden wins over a leftover fold, a
     * fold wins over the button-group style, and `group` only shows when the row
     * is actually visible — otherwise the same control would claim two states.
     */
    function rowModeOf(hidden, collapsed, style) {
      if (hidden) return 'hidden'
      if (collapsed) return 'pill'
      if (style === 'group') return 'group'
      return 'full'
    }

    /**
     * Writes the stored toggles instead of adding a mode key. `full`, `group`
     * and `pill` clear the hidden flag first; `group` and `full` also unfold,
     * while every non-group mode resets the row style so the classic list comes
     * back. `hidden` leaves the other values alone so a folded row cannot
     * reappear as a pill while it is hidden.
     */
    function setRowMode(mode) {
      if (mode === 'hidden') {
        setHidden(true)
        return
      }
      if (mode === 'pill') {
        setHidden(false)
        setCollapsed(true)
        setRowStyle('row')
        return
      }
      if (mode === 'group') {
        setHidden(false)
        setCollapsed(false)
        setRowStyle('group')
        return
      }
      if (mode !== 'full') return
      setHidden(false)
      setCollapsed(false)
      setRowStyle('row')
    }

    /* ------------------------------------------------------------------ *
     * Width fitting: shed the least important chips first. Driven by the
     * row's real content width (ResizeObserver), never by a fixed px
     * breakpoint, so short and long captions both degrade correctly.
     * ------------------------------------------------------------------ */

    var CHIP_GAP = 6
    var JOINED_OVERLAP = 0.5
    var FIT_TOLERANCE = 0.25

    function finitePx(value) {
      return typeof value === 'number' && isFinite(value) ? value : null
    }

    function widthOf(value) {
      var px = finitePx(value)
      return px === null || px < 0 ? 0 : px
    }

    /**
     * Content-box width of the row as a decimal CSS-pixel value. Prefer the
     * fractional `getBoundingClientRect().width`, subtracting computed
     * horizontal padding (needed by `.dqp-dock-inset` and any padded row);
     * fall back to `clientWidth` when the rect is unavailable/zero, and to the
     * measured width when computed style is missing or padding is unparseable.
     */
    function contentWidthOf(node) {
      var width = null
      try {
        if (node !== null && node !== undefined && typeof node.getBoundingClientRect === 'function') {
          var rect = node.getBoundingClientRect()
          if (rect !== null && rect !== undefined && typeof rect.width === 'number' &&
            isFinite(rect.width) && rect.width > 0) {
            width = rect.width
          }
        }
      } catch (error) {
        width = null
      }
      if (width === null) width = finitePx(node.clientWidth)
      if (width === null) return null
      if (width <= 0) return width
      try {
        if (typeof window.getComputedStyle === 'function') {
          var style = window.getComputedStyle(node)
          if (style !== null && style !== undefined) {
            var left = parseFloat(style.paddingLeft)
            var right = parseFloat(style.paddingRight)
            if (isFinite(left) && isFinite(right)) {
              var content = width - left - right
              if (content >= 0) return content
            }
          }
        }
      } catch (error) {
        // Hosts without style access fall back to the measured width below.
      }
      return width
    }

    /**
     * Pure, DOM-free fitter. Return the chips that survive at `available` px.
     * Priority: collapse (least important) -> manage -> phrase chips from the
     * end. The first usable phrase chip is never dropped; with no phrase at
     * all both trailing controls stay reachable. When `pinned` is supplied,
     * pinned phrases (and the first phrase) are protected: unpinned phrases
     * are shed first, and the fitter stops when only protected phrases remain
     * (the row may then overflow/wrap rather than hide an always-shown phrase).
     *
     * options: { phraseWidths, collapseWidth, manageWidth, collapse, manage, gap, joined, pinned }
     * returns: { phraseCount, collapse, manage } or, with `pinned`,
     *          { phraseCount, collapse, manage, keep }
     */
    function fitRowToWidth(available, options) {
      var opts = options && typeof options === 'object' ? options : {}
      var widths = Array.isArray(opts.phraseWidths) ? opts.phraseWidths : []
      var pinned = Array.isArray(opts.pinned) ? opts.pinned : null
      var gap = widthOf(opts.gap)
      if (gap === 0) gap = CHIP_GAP
      // A joined (button-group) row puts every segment — phrases and trailing
      // controls alike — in one `.dqp-group` box; CSS gives each chip after the
      // first `margin-left:-.5px`, so adjacent segments overlap by half a pixel.
      var joined = opts.joined === true
      var collapseWidth = widthOf(opts.collapseWidth)
      var manageWidth = widthOf(opts.manageWidth)
      // A segmented row has no collapse chip at all, so it must not reserve one.
      var collapse = opts.collapse !== false
      var manage = opts.manage !== false
      var keep = null
      if (pinned !== null) {
        keep = []
        for (var k = 0; k < widths.length; k += 1) keep.push(true)
      }
      var plan = { phraseCount: widths.length, collapse: collapse, manage: manage }
      if (keep !== null) plan.keep = keep
      var px = finitePx(available)

      if (px === null || px <= 0 || widths.length === 0) return plan

      function used(candidate) {
        var total = 0
        var count = 0
        for (var i = 0; i < widths.length; i += 1) {
          if (keep !== null) {
            if (!keep[i]) continue
          } else if (i >= candidate.phraseCount) continue
          total += widthOf(widths[i])
          count += 1
        }
        if (candidate.collapse) { total += collapseWidth; count += 1 }
        if (candidate.manage) { total += manageWidth; count += 1 }
        if (joined) {
          total -= JOINED_OVERLAP * Math.max(0, count - 1)
        } else if (count > 1) {
          total += gap * (count - 1)
        }
        return total
      }

      // Subpixel layout widths can differ from the sum of measured chips by a
      // fraction of a pixel; the slack is kept well below 0.5px so real
      // overflow cannot appear.
      while (used(plan) > px + FIT_TOLERANCE) {
        if (plan.collapse) plan.collapse = false
        else if (plan.manage) plan.manage = false
        else if (keep !== null) {
          var dropped = false
          for (var i = widths.length - 1; i >= 0; i -= 1) {
            if (!keep[i]) continue
            if (i === 0 || pinned[i] === true) continue
            keep[i] = false
            dropped = true
            break
          }
          if (!dropped) break
        }
        else if (plan.phraseCount > 1) plan.phraseCount -= 1
        else break
      }
      if (keep !== null) {
        var kept = 0
        for (var j = 0; j < keep.length; j += 1) if (keep[j]) kept += 1
        plan.phraseCount = kept
      }
      return plan
    }

    /**
     * Test seam: the smoke-test sandbox has no DOM / ResizeObserver, so it can
     * pin the available width and the per-chip measured widths here. It is
     * inert until a test explicitly opts in (any setter flips `enabled`), so a
     * production render never consults a stale global left by another session.
     * `reset()` turns it off again and restores real DOM measurement.
     */
    var widthFitProbe = {
      enabled: false,
      available: null,
      phrases: null,
      collapseWidth: null,
      manageWidth: null,
    }

    function probeIsActive() {
      return widthFitProbe.enabled === true
    }

    window.__DQP_WIDTH_FIT__ = {
      fit: fitRowToWidth,
      // Explicit opt-in helpers; the setters below also opt in so existing
      // probe-driven tests keep working without a separate enable() call.
      enable: function () { widthFitProbe.enabled = true },
      disable: function () { widthFitProbe.enabled = false },
      setAvailableWidth: function (value) {
        widthFitProbe.enabled = true
        widthFitProbe.available = finitePx(value)
      },
      setChipWidths: function (widths) {
        widthFitProbe.enabled = true
        widthFitProbe.phrases = Array.isArray(widths) ? widths.slice() : null
      },
      setTrailingWidths: function (collapse, manage) {
        widthFitProbe.enabled = true
        widthFitProbe.collapseWidth = finitePx(collapse)
        widthFitProbe.manageWidth = finitePx(manage)
      },
      reset: function () {
        widthFitProbe.enabled = false
        widthFitProbe.available = null
        widthFitProbe.phrases = null
        widthFitProbe.collapseWidth = null
        widthFitProbe.manageWidth = null
      },
    }

    /* ------------------------------------------------------------------ *
     * Styles: local to each component, removed on unmount.
     * ------------------------------------------------------------------ */

    var DOCK_CSS =
      '.dqp-dock{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0;font-size:12px;line-height:18px;font-family:inherit}' +
      '.dqp-dock-tool{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;max-width:min(50vw,460px);scrollbar-width:none;padding-bottom:1px}' +
      '.dqp-dock-tool::-webkit-scrollbar{display:none}' +
      '.dqp-chip{box-sizing:border-box;display:inline-flex;align-items:center;flex:0 0 auto;height:24px;max-width:200px;padding:0 10px;' +
      'border:.5px solid var(--dsw-alias-border-l2,#494949);border-radius:999px;background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.04));' +
      'color:var(--dsw-alias-label-secondary,#b9b9b9);font:inherit;font-size:12px;line-height:1;cursor:pointer;white-space:nowrap;' +
      'overflow:hidden;text-overflow:ellipsis;transition:background-color .12s ease,color .12s ease,border-color .12s ease}' +
      '.dqp-dock-tool .dqp-chip{height:22px;padding:0 8px;font-size:11px;max-width:130px}' +
      // Same geometry as the host dock cards above the composer (QueueDock /
      // TodoPanel): only the above-composer `input.dock` row lives directly in
      // the stretching composer stack, so it matches the card inset geometry.
      '.dqp-dock-inset{box-sizing:border-box;width:calc(100% - var(--dsh-composer-side-clearance,16px) - var(--dsh-composer-side-clearance,16px) - var(--dsh-composer-dock-inset,8px) - var(--dsh-composer-dock-inset,8px));' +
      'max-width:calc(var(--dsh-composer-card-max-width,952px) - var(--dsh-composer-dock-inset,8px) - var(--dsh-composer-dock-inset,8px));' +
      'margin:0 auto;padding:0 var(--dsh-composer-dock-inset,8px)}' +
      '.dqp-chip:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));color:var(--dsw-alias-label-primary,#eee);' +
      'border-color:var(--dsw-alias-border-l3,#5a5a5a)}' +
      '.dqp-chip:active{background:var(--dsw-alias-interactive-bg-hover-solid,rgba(255,255,255,.12))}' +
      '.dqp-chip:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:2px}' +
      '.dqp-chip-manage{color:var(--dsw-alias-label-tertiary,#9a9a9a);border-style:dashed;background:transparent}' +
      '.dqp-chip-manage svg{display:block}' +
      '.dqp-chip-collapse{color:var(--dsw-alias-label-caption,#7d7d7d);border-style:dashed;background:transparent}' +
      '.dqp-chip-collapse:hover{color:var(--dsw-alias-label-secondary,#b9b9b9)}' +
      '.dqp-pill{gap:4px;color:var(--dsw-alias-label-tertiary,#9a9a9a);border-style:dashed;background:transparent}' +
      '.dqp-pill:hover{color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-chip-icon{justify-content:center;width:24px;padding:0;gap:0;border-style:solid;' +
      'border-color:var(--dsw-alias-border-l1,#3f3f3f);background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.05))}' +
      '.dqp-chip-icon:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));' +
      'border-color:var(--dsw-alias-border-l3,#5a5a5a)}' +
      '.dqp-chip-icon svg{display:block;flex:0 0 auto}' +
      '.dqp-chip-icon:active svg{transform:scale(.9)}' +
      '.dqp-dock-tool .dqp-chip-icon{width:22px;height:22px}' +
      '.dqp-chip-icon svg,.dqp-dock-tool .dqp-chip-icon svg{transition:transform .12s ease}' +
      // Segmented (button-group) row: one contiguous control. The group is a
      // single flex child so the row keeps exactly one gap before the trailing
      // controls; segments cancel the gap with a -.5px overlap, which also
      // collapses the doubled hairline between neighbours into one border.
      '.dqp-group{display:inline-flex;align-items:stretch;gap:0;flex:0 0 auto;min-width:0}' +
      '.dqp-group .dqp-chip{border-radius:0;margin-left:-.5px}' +
      '.dqp-group .dqp-chip:first-child{margin-left:0;border-top-left-radius:999px;border-bottom-left-radius:999px}' +
      '.dqp-group .dqp-chip:last-child{border-top-right-radius:999px;border-bottom-right-radius:999px}' +
      '.dqp-group .dqp-chip:only-child{border-radius:999px}' +
      '.dqp-group .dqp-chip:hover,.dqp-group .dqp-chip:focus-visible{position:relative;z-index:1}' +
      '.dqp-group .dqp-seg-icon{justify-content:center;width:26px;padding:0;gap:0}' +
      '.dqp-dock-tool .dqp-group .dqp-seg-icon{width:22px}' +
      '.dqp-group .dqp-chip-collapse,.dqp-group .dqp-chip-manage{border-style:solid;background:transparent;width:26px;padding:0;gap:0;justify-content:center}' +
      '.dqp-dock-tool .dqp-group .dqp-chip-collapse,.dqp-dock-tool .dqp-group .dqp-chip-manage{width:22px}' +
      // Flat (no-border) look: driven by a container class so every visible mode
      // (full row, button group, folded pill) can opt out of outlines while keeping
      // the keyboard focus ring intact for :focus-visible.
      '.dqp-flat .dqp-chip{border-color:transparent}' +
      '.dqp-flat .dqp-chip-manage,.dqp-flat .dqp-chip-collapse,.dqp-flat .dqp-pill{border-color:transparent;background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06))}' +
      '.dqp-flat .dqp-group .dqp-chip-manage,.dqp-flat .dqp-group .dqp-chip-collapse{background:transparent}' +
      '.dqp-flat .dqp-group .dqp-chip{margin-left:0}' +
      '.dqp-flat .dqp-group .dqp-chip:not(:last-child){box-shadow:inset -1px 0 0 var(--dsw-alias-border-l2,#494949)}' +
      // Density: one container class changes chip height, padding and maximum
      // width together, and the same numbers feed the DOM-free width estimate.
      '.dqp-density-compact{gap:4px}' +
      '.dqp-density-comfortable{gap:8px}' +
      '.dqp-density-compact .dqp-chip{height:22px;max-width:160px;padding:0 8px;font-size:11px}' +
      '.dqp-density-compact.dqp-dock-tool .dqp-chip{height:20px;max-width:110px;padding:0 7px}' +
      '.dqp-density-comfortable .dqp-chip{height:28px;max-width:240px;padding:0 12px;font-size:12px}' +
      '.dqp-density-comfortable.dqp-dock-tool .dqp-chip{height:24px;max-width:160px;padding:0 10px}' +
      '.dqp-density-compact .dqp-chip-icon{width:22px}' +
      '.dqp-density-compact.dqp-dock-tool .dqp-chip-icon{width:20px;height:20px}' +
      '.dqp-density-comfortable .dqp-chip-icon{width:26px}' +
      '.dqp-density-comfortable.dqp-dock-tool .dqp-chip-icon{width:24px;height:24px}' +
      '.dqp-density-compact .dqp-group .dqp-seg-icon{width:22px}' +
      '.dqp-density-compact.dqp-dock-tool .dqp-group .dqp-seg-icon{width:20px}' +
      '.dqp-density-comfortable .dqp-group .dqp-seg-icon{width:26px}' +
      '.dqp-density-comfortable.dqp-dock-tool .dqp-group .dqp-seg-icon{width:24px}' +
      '.dqp-density-compact .dqp-group .dqp-chip-collapse,.dqp-density-compact .dqp-group .dqp-chip-manage{width:22px}' +
      '.dqp-density-compact.dqp-dock-tool .dqp-group .dqp-chip-collapse,.dqp-density-compact.dqp-dock-tool .dqp-group .dqp-chip-manage{width:20px}' +
      '.dqp-density-comfortable .dqp-group .dqp-chip-collapse,.dqp-density-comfortable .dqp-group .dqp-chip-manage{width:26px}' +
      '.dqp-density-comfortable.dqp-dock-tool .dqp-group .dqp-chip-collapse,.dqp-density-comfortable.dqp-dock-tool .dqp-group .dqp-chip-manage{width:24px}' +
      // Overflow: shed keeps the fitted row, wrap lets the flex container wrap,
      // scroll keeps one line and gives the row its own scrollbar (hidden).
      '.dqp-overflow-wrap{flex-wrap:wrap}' +
      '.dqp-dock-tool.dqp-overflow-wrap{flex-wrap:wrap;overflow:visible;max-width:min(50vw,460px)}' +
      '.dqp-overflow-scroll{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;padding-bottom:1px}' +
      '.dqp-overflow-scroll::-webkit-scrollbar{display:none}' +
      // Icon + label content: the label keeps the ellipsis contract.
      '.dqp-chip-both{gap:5px;max-width:280px}' +
      '.dqp-dock-tool .dqp-chip-both{max-width:180px}' +
      '.dqp-chip-mark{display:inline-flex;flex:0 0 auto}' +
      '.dqp-chip-label{min-width:0;overflow:hidden;text-overflow:ellipsis}' +
      '.dqp-emoji{display:block;font-size:13px;line-height:1;font-family:var(--dsw-font-family-emoji,inherit)}' +
      '.dqp-hint{color:var(--dsw-alias-state-warn-primary,#e0a33a);white-space:nowrap}'

    var MANAGER_CSS =
      /* ------------------------------------------------------------------ *
       * MANAGER PAGE — two labelled setting groups over one phrases panel:
       * control beside its label, explanation beneath, hairline dividers and
       * a single accent. The host's settings .options cell owns scrolling;
       * this page must stay naturally growing (min-width:0; min-height:100%
       * — never height:100%/overflow).
       * ------------------------------------------------------------------ */
      '.dqp-page{box-sizing:border-box;min-width:0;min-height:100%;display:flex;justify-content:center;' +
      'padding:10px clamp(4px,1.5vw,12px) 16px;font-family:inherit;color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-inner{width:100%;max-width:760px;display:flex;flex-direction:column;gap:10px}' +
      /* Masthead: rule, title, description — the count moved down to the
         phrases panel it actually measures. */
      '.dqp-head{display:flex;align-items:flex-start;gap:10px;position:relative;padding:0 0 0 10px}' +
      '.dqp-head::before{content:"";position:absolute;left:0;top:3px;bottom:3px;width:2px;' +
      'border-radius:2px;background:var(--dsw-alias-brand-primary,#4c6fff)}' +
      '.dqp-head-text{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px}' +
      '.dqp-title{margin:0;font-size:16px;line-height:22px;font-weight:650;letter-spacing:.01em}' +
      '.dqp-desc{max-width:88ch;font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary,#b9b9b9)}' +
      '.dqp-badge{flex:0 0 auto;display:inline-flex;align-items:center;height:18px;padding:0 7px;border-radius:5px;' +
      'border:.5px solid var(--dsw-alias-border-l2,#494949);' +
      'background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.05));color:var(--dsw-alias-label-tertiary,#9a9a9a);' +
      'font-size:11px;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}' +
      /* Live preview: the dock's own chip vocabulary on a quiet inset stage.
         The row is read-only (pointer-events:none) so it never competes with
         the real controls around it. */
      /* Sticky head: tabs + live preview, so the controls below never lose
         their feedback; the block paints the host's own panel colour. */
      '.dqp-sticky{position:sticky;top:0;z-index:4;display:flex;flex-direction:column;gap:8px;padding:0 0 8px;' +
      'background:var(--dsw-alias-bg-layer-2,#1b1b1b)}' +
      '.dqp-tabs{position:relative;box-sizing:border-box;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px;' +
      'padding:3px;border-radius:10px;background:var(--dsw-alias-bg-module-platform,rgba(255,255,255,.04))}' +
      '.dqp-tab-thumb{position:absolute;top:3px;left:3px;bottom:3px;width:calc((100% - 8px)/2);' +
      'border:.5px solid var(--dsw-alias-border-l3,#5a5a5a);border-radius:8px;' +
      'background:var(--dsw-alias-bg-layer-3,rgba(255,255,255,.1));' +
      'transition:transform .18s ease;pointer-events:none}' +
      '.dqp-tabs[data-tab="settings"] .dqp-tab-thumb{transform:translateX(calc(100% + 2px))}' +
      '.dqp-tab{position:relative;z-index:1;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;' +
      'height:32px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#b9b9b9);' +
      'font:inherit;font-size:13px;line-height:1;font-weight:500;white-space:nowrap;min-width:0;cursor:pointer;transition:color .14s ease}' +
      '.dqp-tab:hover:not([aria-selected="true"]){color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-tab[aria-selected="true"]{color:var(--dsw-alias-label-primary,#eee);font-weight:600}' +
      '.dqp-tab:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:-2px}' +
      /* Live preview: a skeletal composer gives placement a referent; the
         actual row stays read-only and reuses the dock's chip vocabulary. */
      '.dqp-preview-card{display:flex;flex-direction:column;gap:6px;padding:8px 10px 10px;' +
      'border:.5px solid var(--dsw-alias-border-l2,#494949);border-radius:12px;' +
      'background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-1,rgba(255,255,255,.02)))}' +
      '.dqp-preview-head{display:flex;align-items:center;gap:8px;min-width:0}' +
      '.dqp-preview-title{flex:0 0 auto;font-size:10px;line-height:14px;font-weight:650;letter-spacing:.06em;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-preview-mode{flex:1 1 auto;min-width:0;text-align:right;font-size:10px;line-height:14px;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.dqp-preview-sim{box-sizing:border-box;display:inline-flex;flex:0 0 auto;align-items:center;gap:5px;min-height:24px;' +
      'padding:0 2px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary,#9a9a9a);' +
      'font:inherit;font-size:11px;line-height:1;white-space:nowrap;cursor:pointer}' +
      '.dqp-preview-sim:hover{color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-preview-sim:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-preview-stage{display:flex;flex-direction:column;gap:8px;min-width:0;padding:10px 12px;overflow:hidden;' +
      'border:.5px solid var(--dsw-alias-border-l1,#3a3a3a);border-radius:9px;' +
      'background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.025))}' +
      '.dqp-mock{display:flex;flex-direction:column;gap:6px;min-width:0;width:100%}' +
      '.dqp-mock-stack{display:flex;flex-direction:column;gap:8px;min-width:0;width:100%}' +
      '.dqp-mock-card{display:flex;flex-direction:column;gap:6px;min-width:0;padding:8px 10px 7px;' +
      'border:.5px solid var(--dsw-alias-border-l2,#494949);border-radius:10px;' +
      'background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.035));transition:border-color .14s ease}' +
      '.dqp-mock-typing .dqp-mock-card{border-color:var(--dsw-alias-border-l3,#5a5a5a)}' +
      '.dqp-mock-input{display:flex;align-items:center;gap:6px;min-height:22px}' +
      '.dqp-mock-line{display:block;width:42%;height:6px;border-radius:3px;' +
      'background:var(--dsw-alias-border-l2,#494949);opacity:.75;transition:width .16s ease}' +
      '.dqp-mock-caret{display:block;width:1.5px;height:14px;border-radius:1px;' +
      'background:var(--dsw-alias-label-tertiary,#9a9a9a);opacity:0;transition:opacity .14s ease}' +
      '.dqp-mock-typing .dqp-mock-line{width:27%}' +
      '.dqp-mock-typing .dqp-mock-caret{opacity:1}' +
      '.dqp-mock-tools{display:flex;align-items:center;justify-content:flex-end;gap:5px;min-height:16px;min-width:0}' +
      '.dqp-mock-dot{display:block;width:5px;height:5px;border-radius:2px;background:var(--dsw-alias-border-l2,#494949)}' +
      '.dqp-mock-spacer{flex:1 1 auto}' +
      '.dqp-mock-row{display:flex;align-items:center;min-width:0;max-width:100%}' +
      '.dqp-mock-row > .dqp-preview-row{flex:1 1 auto;min-width:0}' +
      '.dqp-mock-tools .dqp-mock-row{flex:1 1 auto;justify-content:flex-end;overflow:hidden}' +
      '.dqp-preview-row{flex:1 1 auto;min-width:0;max-width:100%;flex-wrap:nowrap;pointer-events:none}' +
      '.dqp-preview-row.dqp-dock-tool{max-width:100%}' +
      '.dqp-preview-row.dqp-overflow-wrap{flex-wrap:wrap}' +
      '.dqp-preview-row.dqp-overflow-scroll{overflow-x:auto}' +
      '.dqp-preview-row .dqp-chip{cursor:default}' +
      '.dqp-preview-more{flex:0 0 auto;padding:0 4px;font-size:10px;line-height:1;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-preview-off{display:flex;align-items:center;gap:6px;font-size:11px;line-height:16px;' +
      'color:var(--dsw-alias-label-tertiary,#9a9a9a)}' +
      '.dqp-preview-empty{margin:0;font-size:11px;line-height:15px;color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      /* Settings: one quiet surface, group captions as the only chrome. Each
         row rests as label + control; ⓘ opens the explanation in place. */
      '.dqp-panel{display:flex;flex-direction:column;gap:8px;min-width:0}' +
      '.dqp-panel[hidden]{display:none}' +
      '.dqp-settings-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;padding:0 2px}' +
      '.dqp-settings-changed{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,#9a9a9a);font-variant-numeric:tabular-nums}' +
      '.dqp-settings-bar .dqp-linkbtn{min-height:24px;font-size:11px}' +
      '.dqp-settings-card{display:flex;flex-direction:column;min-width:0;border:.5px solid var(--dsw-alias-border-l2,#494949);' +
      'border-radius:12px;background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-1,rgba(255,255,255,.02)));overflow:hidden}' +
      '.dqp-block{display:flex;flex-direction:column;min-width:0}' +
      '.dqp-block + .dqp-block{border-top:.5px solid var(--dsw-alias-border-l2,#494949)}' +
      '.dqp-block-title{margin:0;padding:11px 14px 3px;font-size:11px;line-height:15px;font-weight:600;letter-spacing:.05em;' +
      'color:var(--dsw-alias-label-tertiary,#9a9a9a)}' +
      '.dqp-field{display:flex;flex-direction:column;gap:0;min-width:0;padding:0 14px}' +
      '.dqp-field + .dqp-field{border-top:.5px solid var(--dsw-alias-border-l1,#3a3a3a)}' +
      '.dqp-field-head{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;min-height:44px;min-width:0}' +
      '.dqp-field-label-group{display:flex;align-items:center;gap:3px;flex:1 1 auto;min-width:0}' +
      '.dqp-field-label{min-width:0;display:inline-flex;align-items:center;flex-wrap:wrap;gap:5px;font-size:13px;line-height:18px;' +
      'font-weight:500;letter-spacing:.005em;color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-field-control{display:flex;align-items:center;justify-content:flex-end;flex:0 1 auto;min-width:0}' +
      '.dqp-field-disabled .dqp-field-label,.dqp-field-disabled .dqp-field-control{opacity:.5}' +
      '.dqp-field-disabled .dqp-choice{cursor:default}' +
      '.dqp-info{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:24px;height:24px;' +
      'padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-caption,#7d7d7d);cursor:pointer;' +
      'transition:background-color .14s ease,color .14s ease}' +
      '.dqp-info:hover,.dqp-info-open{background:var(--dsw-alias-bg-layer-3,rgba(255,255,255,.06));color:var(--dsw-alias-label-secondary,#b9b9b9)}' +
      '.dqp-info:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-info-warn{color:var(--dsw-alias-state-warn-primary,#e0a33a)}' +
      '.dqp-changed-dot{flex:0 0 auto;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-brand-primary,#4c6fff)}' +
      '.dqp-reset{flex:0 0 auto;min-height:24px;padding:0 4px;border:0;border-radius:5px;background:transparent;' +
      'color:var(--dsw-alias-label-secondary,#b9b9b9);font:inherit;font-size:11px;line-height:1;cursor:pointer;' +
      'transition:background-color .14s ease,color .14s ease}' +
      '.dqp-reset:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06));color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-reset:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-help{margin:0 0 10px;padding:9px 11px;border:.5px solid var(--dsw-alias-border-l1,#3a3a3a);border-radius:8px;' +
      'background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.025));font-size:12px;line-height:1.6;' +
      'color:var(--dsw-alias-label-secondary,#b9b9b9);overflow-wrap:anywhere}' +
      '.dqp-help[hidden]{display:none}' +
      '.dqp-help-static{margin:0 0 8px;padding:0;border:0;border-radius:0;background:transparent;' +
      'font-size:11px;line-height:16px;color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-choices{display:inline-flex;align-items:center;flex-wrap:wrap;gap:2px;flex:0 1 auto;max-width:100%;box-sizing:border-box;padding:2px;' +
      'border:.5px solid var(--dsw-alias-border-l2,#494949);border-radius:9px;background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.025))}' +
      '.dqp-choice{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:26px;padding:0 9px;' +
      'border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#b9b9b9);' +
      'font:inherit;font-size:12px;line-height:1;font-weight:500;white-space:nowrap;cursor:pointer;' +
      'transition:background-color .14s ease,color .14s ease,box-shadow .14s ease}' +
      '.dqp-choice:hover:not(:disabled):not(.dqp-choice-on){color:var(--dsw-alias-label-primary,#eee);' +
      'background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08))}' +
      '.dqp-choice:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-choice-on,.dqp-choice-on:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.1));' +
      'color:var(--dsw-alias-label-primary,#eee);font-weight:600;' +
      'box-shadow:0 0 0 .5px var(--dsw-alias-border-l3,#5a5a5a),0 1px 2px var(--dsw-alias-bg-mask-2,rgba(0,0,0,.25))}' +
      '.dqp-choice:disabled{cursor:default}' +
      '.dqp-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;' +
      'background:var(--dsw-alias-border-l3,#5a5a5a);cursor:pointer;transition:background-color .14s ease}' +
      '.dqp-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary,#4c6fff)}' +
      '.dqp-switch:disabled{cursor:default}' +
      '.dqp-switch:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:2px}' +
      '.dqp-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground,#fff);' +
      'transition:transform .14s ease,background-color .14s ease}' +
      '.dqp-switch[aria-checked="false"] .dqp-switch-thumb{background:var(--dsw-alias-switch-thumb,var(--dsw-alias-label-primary-foreground,#fff))}' +
      '.dqp-switch[aria-checked="true"] .dqp-switch-thumb{transform:translateX(16px)}' +
      '.dqp-switch-sm{width:28px;height:16px;padding:2px;flex:0 0 auto}' +
      '.dqp-switch-sm .dqp-switch-thumb{width:12px;height:12px}' +
      '.dqp-switch-sm[aria-checked="true"] .dqp-switch-thumb{transform:translateX(12px)}' +
      '.dqp-chevron{flex:0 0 auto;width:5px;height:5px;margin-right:1px;border-right:1.4px solid currentColor;border-bottom:1.4px solid currentColor;' +
      'transform:rotate(-45deg);transition:transform .16s ease;color:var(--dsw-alias-label-tertiary,#9a9a9a)}' +
      '.dqp-chevron-on{transform:rotate(45deg)}' +
      '.dqp-more-toggle{box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;min-height:42px;padding:8px 14px;' +
      'border:0;background:transparent;color:var(--dsw-alias-label-primary,#eee);font:inherit;text-align:left;cursor:pointer;' +
      'transition:background-color .14s ease}' +
      '.dqp-more-toggle:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.04))}' +
      '.dqp-more-toggle:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:-2px}' +
      '.dqp-more-title{flex:0 0 auto;font-size:13px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-more-summary{flex:1 1 auto;min-width:0;text-align:right;font-size:11px;line-height:16px;' +
      'color:var(--dsw-alias-label-tertiary,#9a9a9a);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}' +
      '.dqp-more-body{display:flex;flex-direction:column;min-width:0;border-top:.5px solid var(--dsw-alias-border-l1,#3a3a3a)}' +
      '.dqp-more-body[hidden]{display:none}' +
      '.dqp-row-muted .dqp-body{opacity:.55}' +
      '.dqp-badge-hidden{margin-left:2px;border:.5px solid var(--dsw-alias-state-warn-primary,#e0a33a);' +
      'background:transparent;color:var(--dsw-alias-state-warn-primary,#e0a33a)}' +
      '.dqp-badge-row-hidden{margin-left:0;padding:1px 7px;border:.5px solid var(--dsw-alias-state-warn-primary,#e0a33a);' +
      'background:transparent;color:var(--dsw-alias-state-warn-primary,#e0a33a)}' +
      '.dqp-eye-off{color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-eye-off:hover:not(:disabled){color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-badge-pin{margin-left:2px;border:.5px solid var(--dsw-alias-brand-primary,#4c6fff);' +
      'background:transparent;color:var(--dsw-alias-brand-text,var(--dsw-alias-brand-primary,#4c6fff))}' +
      '.dqp-pin-on{color:var(--dsw-alias-brand-text,var(--dsw-alias-brand-primary,#4c6fff));' +
      'background:var(--dsw-alias-interactive-bg-hover-accent,rgba(76,111,255,.14))}' +
      '.dqp-pin-on:hover:not(:disabled){color:var(--dsw-alias-brand-primary,#4c6fff);' +
      'background:var(--dsw-alias-interactive-bg-hover-accent,rgba(76,111,255,.2))}' +
      '.dqp-status{margin:0;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary,#9a9a9a);' +
      'overflow-wrap:anywhere}' +
      '.dqp-error{margin:0;font-size:11px;line-height:16px;color:var(--dsw-alias-state-error-primary,#e35d5d);' +
      'overflow-wrap:anywhere}' +
      /* Phrase section: title with count and actions, then one panel of
         hairline-divided editor rows. */
      '.dqp-section{display:flex;flex-direction:column;gap:5px;min-width:0}' +
      /* Scope switch: a raised segmented control on an inset track, with the
         current project label beside it (or the no-project hint in its place). */
      '.dqp-scope{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}' +
      '.dqp-scope-tabs{display:inline-flex;align-items:center;gap:2px;padding:2px;flex:0 0 auto;' +
      'border:.5px solid var(--dsw-alias-border-l2,#494949);border-radius:9px;' +
      'background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.03))}' +
      '.dqp-scope-tab{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:24px;' +
      'padding:0 12px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary,#b9b9b9);' +
      'font:inherit;font-size:11px;line-height:1;font-weight:600;letter-spacing:.01em;white-space:nowrap;cursor:pointer;' +
      'transition:background-color .14s ease,color .14s ease,box-shadow .14s ease}' +
      '.dqp-scope-tab:hover:not(:disabled){color:var(--dsw-alias-label-primary,#eee);' +
      'background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08))}' +
      '.dqp-scope-tab:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-scope-tab-on,.dqp-scope-tab-on:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.1));' +
      'color:var(--dsw-alias-label-primary,#eee);' +
      'box-shadow:0 0 0 .5px var(--dsw-alias-border-l3,#5a5a5a),0 1px 2px var(--dsw-alias-bg-mask-2,rgba(0,0,0,.25))}' +
      '.dqp-scope-tab:disabled{opacity:.45;cursor:default}' +
      '.dqp-scope-label{flex:1 1 180px;min-width:0;font-size:11px;line-height:16px;' +
      'color:var(--dsw-alias-label-tertiary,#9a9a9a);overflow-wrap:anywhere}' +
      '.dqp-mode-card{min-width:0;border:.5px solid var(--dsw-alias-border-l2,#494949);' +
      'border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.02));overflow:hidden}' +
      '.dqp-section-head{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-height:26px;' +
      'padding-bottom:4px;border-bottom:.5px solid var(--dsw-alias-border-l2,#494949)}' +
      '.dqp-section-label{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:7px}' +
      '.dqp-section-title{flex:0 1 auto;margin:0;font-size:13px;line-height:18px;font-weight:650;letter-spacing:.02em}' +
      '.dqp-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:26px;padding:0 11px;' +
      'border:.5px solid var(--dsw-alias-border-l2,#494949);border-radius:var(--dsw-radius-sm,8px);' +
      'background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.04));color:var(--dsw-alias-label-primary,#eee);' +
      'font:inherit;font-size:12px;line-height:1;cursor:pointer;' +
      'transition:background-color .14s ease,border-color .14s ease,color .14s ease,transform .14s ease}' +
      '.dqp-btn:not(.dqp-btn-primary):hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));' +
      'border-color:var(--dsw-alias-border-l3,#5a5a5a)}' +
      '.dqp-btn:active:not(:disabled){transform:translateY(1px)}' +
      '.dqp-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:2px}' +
      '.dqp-btn-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill,#4c6fff);' +
      'color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:600;' +
      'box-shadow:0 1px 2px var(--dsw-alias-bg-mask-2,rgba(0,0,0,.25))}' +
      '.dqp-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,#3f5fe0)}' +
      '.dqp-btn-warn{color:var(--dsw-alias-state-warn-primary,#e0a33a);border-color:var(--dsw-alias-state-warn-primary,#e0a33a)}' +
      '.dqp-btn:disabled{opacity:.45;cursor:default}' +
      /* Dependency notice: one honest sentence plus the way out, instead of
         leaving the disabled fields to explain themselves. */
      '.dqp-notice{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;padding:6px 10px;' +
      'border:.5px solid var(--dsw-alias-state-warn-primary,#e0a33a);' +
      'border-radius:var(--dsw-radius-sm,8px);background:transparent}' +
      '.dqp-notice-text{flex:1 1 auto;min-width:0;font-size:11px;line-height:15px;' +
      'color:var(--dsw-alias-state-warn-primary,#e0a33a);overflow-wrap:anywhere}' +
      '.dqp-notice-action{flex:0 0 auto;min-height:22px;padding:2px 9px;' +
      'border:.5px solid var(--dsw-alias-state-warn-primary,#e0a33a);border-radius:5px;background:transparent;' +
      'color:var(--dsw-alias-state-warn-primary,#e0a33a);font:inherit;font-size:11px;line-height:1;cursor:pointer;' +
      'transition:background-color .14s ease,color .14s ease}' +
      '.dqp-notice-action:hover{background:var(--dsw-alias-state-warn-primary,#e0a33a);' +
      'color:var(--dsw-alias-label-on-color,#fff)}' +
      '.dqp-linkbtn{appearance:none;border:0;background:transparent;min-height:22px;padding:2px 4px;border-radius:4px;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d);font:inherit;font-size:10px;line-height:14px;cursor:pointer}' +
      '.dqp-linkbtn:hover{color:var(--dsw-alias-label-primary,#eee);background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06))}' +
      '.dqp-linkbtn-warn{color:var(--dsw-alias-state-warn-primary,#e0a33a)}' +
      '.dqp-linkbtn:disabled{opacity:.45;cursor:default;background:transparent;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      /* Maintenance strip: the destructive actions live with the list they
         act on, not beside the primary "add" button. */
      '.dqp-list-foot{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;padding:4px 10px;' +
      'border-top:.5px solid var(--dsw-alias-border-l1,#3a3a3a);' +
      'background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.02))}' +
      '.dqp-list-foot-label{flex:0 0 auto;font-size:10px;line-height:14px;letter-spacing:.04em;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-list{display:flex;flex-direction:column;min-width:0;border:.5px solid var(--dsw-alias-border-l2,#494949);' +
      'border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-settings-card-fill,transparent);overflow:hidden}' +
      /* Each row: handle, editable body, hairline divider. Hover/focus light up
         the leading rule; drop target uses the brand accent as a single signal. */
      '.dqp-row{display:flex;align-items:flex-start;gap:6px;min-width:0;padding:6px 10px 6px 3px;' +
      'border-top:.5px solid var(--dsw-alias-border-l1,#3a3a3a);' +
      'transition:box-shadow .14s ease,opacity .14s ease,background-color .14s ease}' +
      '.dqp-row:first-child{border-top:0}' +
      '.dqp-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.04));' +
      'box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary,#4c6fff)}' +
      '.dqp-row:focus-within{box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary,#4c6fff)}' +
      '.dqp-row-dragging{opacity:.45}' +
      '.dqp-row-over{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06));' +
      'box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary,#4c6fff)}' +
      '.dqp-grip{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:20px;height:26px;padding:0;' +
      'border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-caption,#7d7d7d);' +
      'font:inherit;font-size:13px;line-height:1;letter-spacing:-1px;cursor:grab;user-select:none;' +
      'transition:background-color .14s ease,color .14s ease}' +
      '.dqp-grip:hover{color:var(--dsw-alias-label-primary,#eee);' +
      'background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06))}' +
      '.dqp-grip:active{cursor:grabbing}' +
      '.dqp-grip:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-body{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px}' +
      '.dqp-row-head{display:flex;align-items:center;flex-wrap:wrap;gap:5px;min-width:0}' +
      '.dqp-field-caption{flex:0 0 auto;font-size:10px;line-height:14px;font-weight:600;letter-spacing:.02em;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d);white-space:nowrap}' +
      '.dqp-name-wrap{display:flex;align-items:center;gap:6px;flex:1 1 160px;min-width:0}' +
      '.dqp-text-wrap{display:flex;align-items:flex-start;gap:6px;min-width:0}' +
      '.dqp-text-wrap .dqp-field-caption{padding-top:5px}' +
      '.dqp-name-wrap .dqp-label-input{flex:1 1 auto;min-width:0}' +
      '.dqp-label-input{box-sizing:border-box;flex:1 1 auto;min-width:0;height:26px;padding:0 8px;' +
      'border:.5px solid transparent;border-radius:var(--dsw-radius-sm,8px);background:transparent;' +
      'color:var(--dsw-alias-label-primary,#eee);font:inherit;font-size:13px;font-weight:600;letter-spacing:.01em;line-height:18px;' +
      'transition:background-color .14s ease,border-color .14s ease,box-shadow .14s ease}' +
      '.dqp-label-input:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.05))}' +
      '.dqp-label-input:focus{outline:none;background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.04));' +
      'border-color:var(--dsw-alias-brand-primary,#4c6fff);box-shadow:0 0 0 2px rgba(0,0,0,.12)}' +
      '.dqp-label-input::placeholder{color:var(--dsw-alias-label-caption,#7d7d7d);font-weight:400}' +
      '.dqp-row-actions{display:flex;align-items:center;gap:1px;flex:0 0 auto;margin-left:auto}' +
      '.dqp-actions-sep{flex:0 0 auto;width:.5px;height:14px;margin:0 2px;' +
      'background:var(--dsw-alias-border-l2,#494949)}' +
      '.dqp-icon{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;' +
      'border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary,#9a9a9a);' +
      'font:inherit;font-size:12px;line-height:1;cursor:pointer;transition:background-color .14s ease,color .14s ease,transform .14s ease}' +
      '.dqp-icon:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-icon:active:not(:disabled){transform:scale(.92)}' +
      '.dqp-icon:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-icon:disabled{opacity:.35;cursor:default}' +
      '.dqp-icon-danger:hover:not(:disabled){background:var(--dsw-alias-state-error-primary,#e35d5d);color:var(--dsw-alias-label-on-color,#fff)}' +
      '.dqp-icon-confirm{width:auto;padding:0 7px;font-size:11px;color:var(--dsw-alias-state-error-primary,#e35d5d);' +
      'background:transparent;box-shadow:inset 0 0 0 .5px var(--dsw-alias-state-error-primary,#e35d5d)}' +
      '.dqp-textarea{box-sizing:border-box;flex:1 1 auto;min-width:0;min-height:36px;padding:4px 8px;border:.5px solid var(--dsw-alias-border-l2,#494949);' +
      'border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.03));' +
      'color:var(--dsw-alias-label-primary,#eee);font:inherit;font-size:12px;line-height:17px;resize:vertical;' +
      'transition:border-color .14s ease,box-shadow .14s ease}' +
      '.dqp-textarea:hover{border-color:var(--dsw-alias-border-l3,#5a5a5a)}' +
      '.dqp-textarea:focus{outline:none;border-color:var(--dsw-alias-brand-primary,#4c6fff);box-shadow:0 0 0 2px rgba(0,0,0,.12)}' +
      '.dqp-textarea::placeholder{color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-row-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0;font-size:10px;line-height:14px;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d);font-variant-numeric:tabular-nums}' +
      '.dqp-preview{display:inline-flex;align-items:center;height:18px;max-width:240px;padding:0 8px;' +
      'border:.5px solid var(--dsw-alias-border-l2,#494949);border-radius:5px;' +
      'background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.04));color:var(--dsw-alias-label-secondary,#b9b9b9);' +
      'overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.dqp-preview-empty{opacity:.55}' +
      '.dqp-preview.dqp-density-compact{height:16px;max-width:190px;padding:0 7px;font-size:10px}' +
      '.dqp-preview.dqp-density-comfortable{height:20px;max-width:280px;padding:0 10px;font-size:11px}' +
      '.dqp-flat.dqp-preview{border-color:transparent}' +
      '.dqp-meta-grow{flex:1 1 auto}' +
      /* Icon slot and picker. The slot wears the chip's own face so the row
         previews what the dock will actually show; the picker is a quiet inset
         panel: a grid of built-in glyphs above one free-text emoji field. */
      '.dqp-preview-mark{gap:5px}' +
      '.dqp-preview-mark svg,.dqp-slot svg{display:block;flex:0 0 auto}' +
      /* The slot deliberately does not wear .dqp-icon: it opens a picker instead
         of acting on the phrase, so it keeps its own, quieter frame. */
      '.dqp-slot{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;flex:0 0 auto;' +
      'min-width:46px;height:26px;padding:0 7px;border:.5px solid var(--dsw-alias-border-l2,#494949);' +
      'border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.03));' +
      'color:var(--dsw-alias-label-secondary,#b9b9b9);font:inherit;line-height:1;cursor:pointer;' +
      'transition:background-color .14s ease,color .14s ease,border-color .14s ease}' +
      '.dqp-slot:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));' +
      'color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-slot:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-slot-glyph{display:inline-flex;align-items:center;justify-content:center;font-size:13px;line-height:1}' +
      '.dqp-slot-label{font-size:10px;line-height:1;letter-spacing:.02em}' +
      '.dqp-slot-empty{color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-slot-empty .dqp-slot-glyph{font-size:14px}' +
      '.dqp-slot-open{border-color:var(--dsw-alias-brand-primary,#4c6fff);' +
      'color:var(--dsw-alias-brand-text,var(--dsw-alias-brand-primary,#4c6fff))}' +
      '.dqp-icon-pop{display:flex;flex-direction:column;gap:8px;padding:8px 10px;min-width:0;' +
      'border:.5px solid var(--dsw-alias-border-l2,#494949);border-radius:var(--dsw-radius-sm,8px);' +
      'background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.02))}' +
      '.dqp-icon-group{display:flex;flex-direction:column;gap:3px;min-width:0}' +
      '.dqp-icon-group+.dqp-icon-group{padding-top:6px;border-top:.5px solid var(--dsw-alias-border-l1,#3a3a3a)}' +
      '.dqp-icon-group-label{font-size:10px;line-height:14px;font-weight:600;letter-spacing:.03em;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-icon-grid{display:flex;flex-wrap:wrap;gap:4px}' +
      '.dqp-icon-choice{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;' +
      'flex:0 0 auto;width:60px;height:52px;padding:4px 3px 3px;border:.5px solid transparent;border-radius:7px;' +
      'background:transparent;color:var(--dsw-alias-label-secondary,#b9b9b9);' +
      'font:inherit;font-size:10px;line-height:12px;cursor:pointer;' +
      'transition:background-color .14s ease,color .14s ease,border-color .14s ease}' +
      '.dqp-icon-choice svg{display:block;flex:0 0 auto;width:16px;height:16px}' +
      '.dqp-icon-choice-name{display:block;max-width:100%;max-height:24px;overflow:hidden;text-align:center;' +
      'overflow-wrap:anywhere}' +
      '.dqp-icon-choice:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));' +
      'color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-icon-choice:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-icon-choice-on{border-color:var(--dsw-alias-brand-primary,#4c6fff);' +
      'color:var(--dsw-alias-brand-text,var(--dsw-alias-brand-primary,#4c6fff))}' +
      '.dqp-icon-pop-foot{display:flex;align-items:center;gap:8px;min-width:0}' +
      '.dqp-icon-emoji{flex:1 1 auto;min-width:0;font-size:14px;line-height:22px}' +
      '.dqp-icon-clear{flex:0 0 auto;padding:5px 9px;border:.5px solid var(--dsw-alias-border-l2,#494949);' +
      'border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary,#b9b9b9);' +
      'font:inherit;font-size:11px;line-height:1;cursor:pointer;' +
      'transition:background-color .14s ease,color .14s ease}' +
      '.dqp-icon-clear:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));' +
      'color:var(--dsw-alias-label-primary,#eee)}' +
      '.dqp-icon-clear:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:1px}' +
      '.dqp-icon-hint{margin:0;font-size:10px;line-height:14px;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d);overflow-wrap:anywhere}' +
      /* Empty state: a quiet message inside the phrases panel. */
      '.dqp-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:26px 16px;' +
      'text-align:center;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#9a9a9a)}' +
      '.dqp-empty-glyph{display:inline-flex;color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-empty-text{margin:0;max-width:46ch;overflow-wrap:anywhere}' +
      /* Footer: top rule, caption type — a closing instrument label. */
      '.dqp-foot{margin:0;padding-top:6px;border-top:.5px solid var(--dsw-alias-border-l1,#3a3a3a);' +
      'font-size:10px;line-height:14px;color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      /* Support line: a small calibrated label; the star link is the one quiet
         accent in the otherwise caption-coloured closing block. */
      '.dqp-star{min-width:0;margin:0;font-size:10px;line-height:14px;' +
      'color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-star-link{display:inline-flex;align-items:center;gap:4px;margin-left:5px;' +
      'padding:3px 7px;min-height:24px;border-radius:5px;text-decoration:none;white-space:nowrap;' +
      'color:var(--dsw-alias-brand-text,var(--dsw-alias-brand-primary,#4c6fff));' +
      'font:inherit;font-variant-numeric:tabular-nums;font-weight:600;' +
      'transition:background-color .14s ease,color .14s ease,box-shadow .14s ease}' +
      '.dqp-star-link:hover{background:var(--dsw-alias-interactive-bg-hover-accent,rgba(76,111,255,.14));' +
      'color:var(--dsw-alias-brand-primary,#4c6fff)}' +
      '.dqp-star-link:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4c6fff));outline-offset:2px}' +
      '.dqp-star-glyph{font-size:10px;line-height:1}' +
      '.dqp-input{box-sizing:border-box;flex:1;min-width:0;width:100%;padding:5px 9px;border:.5px solid var(--dsw-alias-border-l2,#494949);' +
      'border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.03));' +
      'color:var(--dsw-alias-label-primary,#eee);font:inherit;font-size:12px;line-height:18px;resize:vertical;' +
      'transition:border-color .14s ease,box-shadow .14s ease}' +
      '.dqp-input::placeholder{color:var(--dsw-alias-label-caption,#7d7d7d)}' +
      '.dqp-input:focus{outline:none;border-color:var(--dsw-alias-brand-primary,#4c6fff);box-shadow:0 0 0 2px rgba(0,0,0,.12)}' +
      /* Narrow viewports. Nothing is shed: the two setting groups stack into
         one column, every field keeps its label, full explanation and control
         on a touch-sized row; phrase rows lift controls to 36px and wrap the
         preview instead of ellipsing it. */
      '@media (max-width:560px){' +
      '.dqp-page{padding:8px 0 14px}' +
      '.dqp-inner{gap:9px}' +
      '.dqp-head{flex-wrap:wrap;gap:8px;padding-left:8px}' +
      '.dqp-title{font-size:16px;line-height:22px}' +
      '.dqp-desc{overflow-wrap:anywhere}' +
      '.dqp-tab{height:auto;min-height:36px;padding:4px 8px;font-size:13px;line-height:1.2;white-space:normal;text-align:center;' +
      'overflow-wrap:anywhere}' +
      '.dqp-preview-card{border-radius:10px}' +
      '.dqp-preview-head{flex-wrap:wrap;gap:6px 8px}' +
      '.dqp-preview-mode{flex:1 1 100%;order:3;text-align:left;white-space:normal;overflow:visible}' +
      '.dqp-preview-sim{order:2;min-height:32px;margin-left:auto}' +
      '.dqp-preview-stage{padding:9px 10px}' +
      '.dqp-settings-card{border-radius:10px}' +
      '.dqp-settings-bar{flex-wrap:wrap;padding:0}' +
      '.dqp-settings-bar .dqp-linkbtn{min-height:36px;padding:0 10px;font-size:12px}' +
      '.dqp-block-title{padding:10px 12px 3px}' +
      '.dqp-field{padding:0 12px}' +
      '.dqp-field-head{flex-wrap:wrap;gap:6px 8px;min-height:0;padding:7px 0}' +
      '.dqp-field-label-group{flex:1 1 auto}' +
      '.dqp-field-control{order:3;flex:1 1 100%;justify-content:flex-start}' +
      '.dqp-reset{order:2;min-height:32px;padding:0 6px;font-size:12px}' +
      '.dqp-info{width:32px;height:32px}' +
      '.dqp-choices{display:flex;flex:1 1 100%;width:100%;min-width:0}' +
      '.dqp-choice{flex:1 1 auto;height:36px;padding:0 8px;font-size:12px}' +
      '.dqp-field-control .dqp-switch{width:44px;height:26px;padding:3px}' +
      '.dqp-field-control .dqp-switch-thumb{width:20px;height:20px}' +
      '.dqp-field-control .dqp-switch[aria-checked="true"] .dqp-switch-thumb{transform:translateX(18px)}' +
      '.dqp-more-toggle{min-height:44px;padding:9px 12px;flex-wrap:wrap;gap:4px 8px}' +
      '.dqp-more-summary{flex:1 1 100%;text-align:left;white-space:normal;overflow:visible}' +
      '.dqp-btn{height:auto;min-height:36px;padding:6px 12px;line-height:16px}' +
      '.dqp-section{gap:6px}' +
      '.dqp-scope{gap:6px}' +
      '.dqp-scope-tab{height:36px;padding:0 16px;font-size:12px}' +
      '.dqp-scope-label{flex:1 1 100%}' +
      '.dqp-section-head{gap:6px 8px}' +
      '.dqp-section-label{flex:1 1 100%;min-width:0}' +
      '.dqp-section-head .dqp-btn{flex:1 1 auto;min-width:0}' +
      '.dqp-list{border-radius:8px}' +
      '.dqp-row{gap:6px;padding:6px 8px 6px 2px;flex-wrap:nowrap;align-items:flex-start}' +
      '.dqp-grip{flex:0 0 28px;width:28px;height:36px}' +
      '.dqp-row-head{flex-wrap:wrap;gap:5px}' +
      '.dqp-name-wrap{flex:1 1 200px;min-width:0}' +
      '.dqp-field-caption{font-size:11px;line-height:16px}' +
      '.dqp-label-input{flex:1 1 auto;min-width:0;height:32px;font-size:14px}' +
      '.dqp-text-wrap .dqp-field-caption{padding-top:8px}' +
      '.dqp-row-actions{margin-left:auto;gap:4px;flex-wrap:wrap;justify-content:flex-end}' +
      '.dqp-icon{width:36px;height:36px}' +
      '.dqp-icon-confirm{width:auto;min-width:36px;padding:0 10px}' +
      '.dqp-textarea{min-height:44px;padding:5px 8px;font-size:13px;line-height:18px}' +
      '.dqp-row-meta{align-items:flex-start;gap:6px;line-height:15px}' +
      '.dqp-preview{display:block;flex:1 1 auto;min-width:0;max-width:none;height:auto;' +
      'min-height:20px;padding:2px 8px;overflow:visible;text-overflow:clip;' +
      'white-space:normal;overflow-wrap:anywhere}' +
      '.dqp-meta-grow{flex:1 1 4px;min-width:4px}' +
      '.dqp-row-meta>span:last-child{flex:0 0 auto;white-space:nowrap}' +
      '.dqp-preview-mark{gap:6px;align-items:center}' +
      '.dqp-slot{min-width:64px;height:36px;padding:0 10px}' +
      '.dqp-slot-label{font-size:11px}' +
      '.dqp-icon-pop{padding:8px}' +
      '.dqp-icon-choice{width:64px;height:56px;padding:5px 3px 4px;font-size:10px;line-height:12px}' +
      '.dqp-icon-choice svg{width:18px;height:18px}' +
      '.dqp-icon-pop-foot{flex-wrap:wrap;gap:6px}' +
      '.dqp-icon-clear{min-height:36px;padding:0 12px;font-size:12px}' +
      '.dqp-foot,.dqp-star{line-height:17px;overflow-wrap:anywhere}' +
      '.dqp-star-link{min-height:36px;padding:6px 10px}' +
      '.dqp-notice-action{min-height:36px;padding:0 12px;font-size:12px}' +
      '.dqp-list-foot{padding:6px 10px}' +
      '.dqp-list-foot .dqp-linkbtn{min-height:36px;padding:0 8px;font-size:11px}' +
      '.dqp-empty{padding:22px 12px}' +
      '}' +
      '@media (max-height:560px){.dqp-sticky{position:static}}' +
      '@media (prefers-reduced-motion:reduce){.dqp-page *{transition:none!important;animation:none!important}}'

    /* ------------------------------------------------------------------ *
     * Dock chips
     * ------------------------------------------------------------------ */

    var DICT_KEYS = ['zh', 'en', 'es', 'fr', 'de', 'ru', 'pt']

    /** Language of the last-resort dictionary when the host gives us no `t`. */
    function navigatorDictKey() {
      if (typeof navigator === 'undefined') return 'en'
      var raw = String(navigator.language || navigator.userLanguage || '').toLowerCase()
      var base = raw.replace(/_/g, '-').split('-')[0]
      for (var i = 0; i < DICT_KEYS.length; i += 1) {
        if (base === DICT_KEYS[i]) return DICT_KEYS[i]
      }
      return 'en'
    }

    /** The slot synthesizes `t` from the locale seat, already bound to the DSH
     * language; both seeded defaults and UI strings use that same source. A host
     * that drops the seat falls back to navigator.language across all seven
     * dictionaries instead of the old zh/en-only split. */
    function resolveT(props) {
      if (typeof props.t === 'function') return props.t
      var dict = DICTS[navigatorDictKey()] || DICTS.en
      return function (key) {
        return dict[key] !== undefined ? dict[key] : key
      }
    }

    function phraseCaption(phrase) {
      if (phrase.label !== '') return phrase.label
      var firstLine = phrase.text.split('\n')[0]
      // Count code points, not UTF-16 units: slicing a surrogate pair would
      // render a replacement character.
      var chars = Array.from(firstLine)
      return chars.length > 24 ? chars.slice(0, 24).join('') + '…' : firstLine
    }

    /** Inline 24px-grid glyphs — hairline strokes, square caps, no font dependency. */
    function dockIcon(name) {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: name === 'expand' ? 'm9 6 6 6-6 6'
            : name === 'collapse' ? 'm6 9 6 6 6-6'
              : 'M10.6 3.8a1.6 1.6 0 0 1 2.8 0l1 1.8c.2.3.5.5.9.5l2-.2a1.6 1.6 0 0 1 1.7 2.3l-1 1.8a1.7 1.7 0 0 0 0 1.6l1 1.8a1.6 1.6 0 0 1-1.7 2.3l-2-.2a1.7 1.7 0 0 0-.9.5l-1 1.8a1.6 1.6 0 0 1-2.8 0l-1-1.8a1.7 1.7 0 0 0-.9-.5l-2 .2a1.6 1.6 0 0 1-1.7-2.3l1-1.8a1.7 1.7 0 0 0 0-1.6l-1-1.8A1.6 1.6 0 0 1 6.7 6.2l2 .2c.4 0 .7-.2.9-.5l1-1.8Z',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        name === 'manage' ? h('circle', { cx: 12, cy: 12, r: 3, stroke: 'currentColor', strokeWidth: 1.6 }) : null)
    }

    /** Eye / eye-off glyph shared by the phrase row and the settings preview. */
    function eyeIcon(off) {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z', stroke: 'currentColor', strokeWidth: 1.7 }),
        h('circle', { cx: 12, cy: 12, r: 2.6, stroke: 'currentColor', strokeWidth: 1.7 }),
        off
          ? h('path', { d: 'M4 20 20 4', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' })
          : null)
    }

    /** Pushpin glyph for the per-phrase "always show" toggle. */
    function pinIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M9 3h6l-1 5 3 3v2H7v-2l3-3-1-5Z M12 13v7',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }))
    }

    /** Overlapping-sheets glyph for copying a phrase to the other scope. */
    function copyIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 8, y: 8, width: 11, height: 11, rx: 2, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', {
          d: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
        }))
    }

    /** Two opposing arrows for transferring a phrase to the other scope. */
    function transferIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }))
    }

    /** Empty-list illustration: a phrase card with a plus. */
    function emptyGlyph() {
      return h('svg', { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 3.5, y: 4.5, width: 17, height: 15, rx: 4, stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'M12 9v6M9 12h6', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }))
    }

    /**
     * Built-in phrase glyphs, chosen for the phrases developers keep at hand:
     * continue, finish, hand off, roll back, release, deploy, publish, branch,
     * commit, push, pull, merge, fix, test, review. Same 24px grid and hairline
     * stroke as dockIcon, so a phrase icon and a dock control never look like
     * two families. `id` is what a phrase stores in `icon`; a hand-typed emoji
     * is stored as the character itself and never collides with these ASCII
     * ids. The picker lists them by workflow stage, each with a localized name.
     *
     * Glyphs dropped from the picker stay in PHRASE_ICON_LEGACY below so a
     * phrase saved with one of those ids keeps rendering; only the selection
     * list is curated.
     */
    var PHRASE_ICON_GROUPS = [
      { id: 'flow', labelKey: 'manager.iconGroupFlow' },
      { id: 'ship', labelKey: 'manager.iconGroupShip' },
      { id: 'version', labelKey: 'manager.iconGroupVersion' },
      { id: 'develop', labelKey: 'manager.iconGroupDevelop' },
      { id: 'collaborate', labelKey: 'manager.iconGroupCollaborate' },
      { id: 'operate', labelKey: 'manager.iconGroupOperate' }
    ]

    var PHRASE_ICONS = [
      // Flow: what happens to a task as a whole.
      { id: 'play', group: 'flow', labelKey: 'manager.iconPlay', d: 'M8 5.5 19 12 8 18.5V5.5Z' },
      { id: 'stop', group: 'flow', labelKey: 'manager.iconStop', d: 'M6.5 6.5h11v11h-11z' },
      { id: 'check', group: 'flow', labelKey: 'manager.iconCheck', d: 'm4 12.5 5.2 5.2L20 6.8' },
      { id: 'handoff', group: 'flow', labelKey: 'manager.iconHandoff', d: 'M8 4 4 8l4 4 M4 8h14 M16 20l4-4-4-4 M20 16H6' },
      { id: 'rollback', group: 'flow', labelKey: 'manager.iconRollback', d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8 M3 3v5h5' },
      // Ship: getting a change out of the door.
      { id: 'tag', group: 'ship', labelKey: 'manager.iconTag', d: 'M4 4h7.2l8.8 8.8-7.2 7.2L4 11.2V4Z M7.5 7.5h.01' },
      { id: 'deploy', group: 'ship', labelKey: 'manager.iconDeploy', d: 'M6.5 18a4.5 4.5 0 0 1 0-9 6 6 0 0 1 11.6 1.6A3.8 3.8 0 0 1 17 18H6.5Z M12 16V10 M9.5 12.5 12 10l2.5 2.5' },
      { id: 'send', group: 'ship', labelKey: 'manager.iconSend', d: 'M21 3 11 13 M21 3l-7 18-4.5-8.5L1.5 8 21 3Z' },
      { id: 'flame', group: 'ship', labelKey: 'manager.iconFlame', d: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z' },
      // Version control: the verbs that move a change through Git.
      { id: 'branch', group: 'version', labelKey: 'manager.iconBranch', d: 'M18 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z M6 3v12 M6 15a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z M18 9v2a4 4 0 0 1-4 4H6' },
      { id: 'commit', group: 'version', labelKey: 'manager.iconCommit', d: 'M3 12h6 M15 12h6 M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z' },
      { id: 'push', group: 'version', labelKey: 'manager.iconPush', d: 'M12 15V4 M7.5 8.5 12 4l4.5 4.5 M5 20h14' },
      { id: 'pull', group: 'version', labelKey: 'manager.iconPull', d: 'M12 4v12 M7.5 11.5 12 16l4.5-4.5 M5 20h14' },
      { id: 'merge', group: 'version', labelKey: 'manager.iconMerge', d: 'M6 8.1V21 M6 3.5a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6Z M18 15.7a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6Z M6 11a7 7 0 0 0 7 7h3' },
      // Develop: everyday coding, debugging and configuration.
      { id: 'bug', group: 'develop', labelKey: 'manager.iconBug', d: 'M8.5 8h7v5.5a3.5 3.5 0 0 1-7 0V8Z M8.5 10.5H5 M15.5 10.5H19 M9 14l-2.5 2 M15 14l2.5 2 M12 8V4.5 M9.6 5.5 8 4 M14.4 5.5 16 4' },
      { id: 'flask', group: 'develop', labelKey: 'manager.iconFlask', d: 'M9 3h6 M10 3v6l-5 8.5A2 2 0 0 0 6.7 21h10.6a2 2 0 0 0 1.7-3.5L14 9V3 M7.5 15h9' },
      { id: 'wrench', group: 'develop', labelKey: 'manager.iconWrench', d: 'M20.4 5.3a5 5 0 0 1-6.5 6.5L6 19.7 4.3 18l7.9-7.9a5 5 0 0 1 6.5-6.5l-2.8 2.8 1.7 1.7 2.8-2.8Z' },
      { id: 'package', group: 'develop', labelKey: 'manager.iconPackage', d: 'M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Z M3 7.5 12 12l9-4.5 M12 12v9' },
      { id: 'book', group: 'develop', labelKey: 'manager.iconBook', d: 'M4 5.5h5.5A2.5 2.5 0 0 1 12 8v11a2.5 2.5 0 0 0-2.5-2.5H4v-11Zm16 0h-5.5A2.5 2.5 0 0 0 12 8v11a2.5 2.5 0 0 1 2.5-2.5H20v-11Z' },
      { id: 'terminal', group: 'develop', labelKey: 'manager.iconTerminal', d: 'M4 5h16v14H4V5Z m3.5 5 2.5 2.5L7 15 m4.5.5h5' },
      { id: 'code', group: 'develop', labelKey: 'manager.iconCode', d: 'm9 8-4 4 4 4 M15 8l4 4-4 4' },
      { id: 'config', group: 'develop', labelKey: 'manager.iconConfig', d: 'M4 6h8.8 M17.2 6H20 M4 12h.8 M9.2 12H20 M4 18h6.8 M15.2 18H20 M15 3.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z M7 9.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z M13 15.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z' },
      { id: 'search', group: 'develop', labelKey: 'manager.iconSearch', d: 'M10.8 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm5 12 4.7 4.7' },
      // Collaborate: what the agent is asked to check or hand back.
      { id: 'todo', group: 'collaborate', labelKey: 'manager.iconTodo', d: 'm4 6.5 1.7 1.7L8.8 5 M4 14.5l1.7 1.7 3.1-3.2 M11.5 6.5H20 M11.5 14.5H20' },
      { id: 'eye', group: 'collaborate', labelKey: 'manager.iconEye', d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z' },
      { id: 'discuss', group: 'collaborate', labelKey: 'manager.iconDiscuss', d: 'M4 5h16v11H8l-4 4V5Z' },
      // Operate: systems the change runs on.
      { id: 'server', group: 'operate', labelKey: 'manager.iconServer', d: 'M4 4h16v6H4z M4 14h16v6H4z M7 7h.01 M7 17h.01' },
      { id: 'database', group: 'operate', labelKey: 'manager.iconDatabase', d: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6' },
      { id: 'shield', group: 'operate', labelKey: 'manager.iconShield', d: 'M12 3 5 6v5c0 4 3 8 7 10 4-2 7-6 7-10V6l-7-3Z' },
      { id: 'alert', group: 'operate', labelKey: 'manager.iconAlert', d: 'M12 3.5 2.8 19.6h18.4L12 3.5Z M12 9.5v4.5 M12 17.2h.01' }
    ]

    /** Retired picker glyphs, kept so phrases that stored one still render. */
    var PHRASE_ICON_LEGACY = [
      { id: 'bolt', d: 'M13 2 5 13h5l-1 9 8-11h-5l1-9Z' },
      { id: 'rocket', d: 'M9.4 14.6 5 19m4.4-4.4 3.1 3.1c3.6-1.4 7.1-4.2 9.5-7.6-.7-2.8-2.4-5.2-5-6.4-3.5 3.9-6.2 7.4-7.6 10.9Zm4.4-4.4a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4Z' },
      { id: 'git', d: 'M7 2.6a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM7 6.6v8.2M7 18.6a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM17 6.4a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM17 10.4v2a3 3 0 0 1-3 3H7' },
      { id: 'sparkle', d: 'M12 3.5 13.8 9l5.5 1.8-5.5 1.8L12 18l-1.8-5.4L4.7 10.8 10.2 9 12 3.5Z' },
      { id: 'flag', d: 'M6 21V3.5h10.4l-1.9 4.2 1.9 4.3H6' },
      { id: 'braces', d: 'M9 4C7 4 7 6 7 8s-1 3-2 4c1 1 2 2 2 4s0 4 2 4 M15 4c2 0 2 2 2 4s1 3 2 4c-1 1-2 2-2 4s0 4-2 4' },
      { id: 'brackets', d: 'M9 4H5v16h4 M15 4h4v16h-4' },
      { id: 'cloud', d: 'M6.5 18a4.5 4.5 0 0 1 0-9 6 6 0 0 1 11.6 1.6A3.8 3.8 0 0 1 17 18H6.5Z' },
      { id: 'chip', d: 'M7 7h10v10H7z M10 10h4v4h-4z M9 3v4 M15 3v4 M9 17v4 M15 17v4 M3 9h4 M3 15h4 M17 9h4 M17 15h4' },
      { id: 'file-code', d: 'M6 3h8l4 4v14H6z M14 3v5h5 M10 11l-2 3 2 3 M14 11l2 3-2 3' },
      { id: 'folder', d: 'M3 6h5.5l2 2H21v11H3z' },
      { id: 'key', d: 'M9 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z M13 12h8 M18 12v3 M21 12v2' },
      { id: 'lock', d: 'M6 11h12v9H6z M9 11V8a3 3 0 0 1 6 0v3' },
      { id: 'link', d: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7' }
    ]

    /** Glyph path by stored icon id (current picker set first, then legacy). */
    function phraseIconPath(name) {
      var i
      for (i = 0; i < PHRASE_ICONS.length; i += 1) {
        if (PHRASE_ICONS[i].id === name) return PHRASE_ICONS[i].d
      }
      for (i = 0; i < PHRASE_ICON_LEGACY.length; i += 1) {
        if (PHRASE_ICON_LEGACY[i].id === name) return PHRASE_ICON_LEGACY[i].d
      }
      return null
    }

    /** Built-in glyph by id; null for an emoji (or anything outside the set). */
    function phraseIcon(name) {
      var d = phraseIconPath(name)
      if (d === null) return null
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: d,
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }))
    }

    /**
     * First grapheme cluster of a string. Emoji are usually several code
     * points (variation selectors, skin-tone modifiers, ZWJ sequences,
     * regional-indicator pairs, keycaps), so `Array.from(value)[0]` would
     * cut `❤️` down to `❤` and `🇨🇳` down to `🇨`. Intl.Segmenter does the
     * full Unicode segmentation; the fallback below covers the common emoji
     * shapes for runtimes without it.
     */
    var graphemeSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
      : null

    function isGraphemeExtend(ch) {
      var cp = ch.codePointAt(0)
      return cp === 0x200D /* ZWJ */ ||
        cp === 0x20E3 /* combining enclosing keycap */ ||
        cp === 0xFE0E || cp === 0xFE0F /* text / emoji presentation */ ||
        (cp >= 0x1F3FB && cp <= 0x1F3FF) /* skin tones */ ||
        (cp >= 0xE0020 && cp <= 0xE007F) /* tag characters (subdivision flags) */ ||
        /\p{M}/u.test(ch)
    }

    function isRegionalIndicator(ch) {
      var cp = ch.codePointAt(0)
      return cp >= 0x1F1E6 && cp <= 0x1F1FF
    }

    function firstGrapheme(value) {
      if (typeof value !== 'string' || value === '') return ''
      if (graphemeSegmenter !== null) {
        var first = graphemeSegmenter.segment(value)[Symbol.iterator]().next()
        return first.done ? '' : first.value.segment
      }
      var chars = Array.from(value)
      if (chars.length === 0) return ''
      var out = chars[0]
      var i = 1
      // A flag is a pair of regional indicators.
      if (isRegionalIndicator(out) && i < chars.length && isRegionalIndicator(chars[i])) {
        return out + chars[i]
      }
      while (i < chars.length) {
        var joined = out.charAt(out.length - 1) === '\u200D'
        if (!joined && !isGraphemeExtend(chars[i])) break
        out += chars[i]
        i += 1
      }
      return out
    }

    /** Whatever a phrase stores in `icon`: a built-in glyph, else one typed char. */
    function phraseMark(phrase) {
      var icon = phrase !== null && phrase !== undefined && typeof phrase.icon === 'string' ? phrase.icon : ''
      if (icon === '') return null
      var svg = phraseIcon(icon)
      if (svg !== null) return svg
      return h('span', { className: 'dqp-emoji', 'aria-hidden': true }, icon)
    }

    /**
     * DOM-free chip width estimate, used until a real measurement exists.
     * Shared by the dock's fitter and the settings preview so both agree on
     * what a chip of a given caption/density roughly costs.
     */
    function estimateChipWidth(phrase, chipContent, densitySpec, compact) {
      var mark = phraseMark(phrase)
      var iconPx = compact ? densitySpec.toolIcon : densitySpec.icon
      // Icon-only chips are fixed squares, not labels.
      if (mark !== null && chipContent === 'icon') return iconPx
      var caption = phraseCaption(phrase)
      var units = 0
      for (var i = 0; i < caption.length; i += 1) {
        units += caption.charCodeAt(i) > 255 ? 12 : 7
      }
      var extra = mark !== null && chipContent === 'both' ? iconPx + 6 : 0
      return Math.min(compact ? densitySpec.toolMax : densitySpec.chipMax, units + extra + densitySpec.pad)
    }

    /** Narrow selectors so the row only re-renders when these two change. */
    function draftOf(state) {
      return state === null || state === undefined || typeof state.draft !== 'string' ? '' : state.draft
    }

    function attachmentCountOf(state) {
      if (state === null || state === undefined || state.attachmentIds === null || state.attachmentIds === undefined) return 0
      return state.attachmentIds.length
    }

    /**
     * One chip row bound to one composer slot. All rows stay registered; the
     * placement store decides which one renders, so a switch is a re-render
     * instead of a re-registration.
     */
    function makeChips(spec) {
      return function Chips(props) {
        var t = resolveT(props)
        var inputActions = props.inputActions
        var openManager = props.openManager
        var phrases = usePhrases(t)
        var current = usePlacement()
        var mode = useClickMode()
        // `useInput` is part of the session slot kit; both calls sit here so the
        // hook order never depends on the phrase list or on the placement.
        var draft = typeof props.useInput === 'function' ? props.useInput(draftOf) : ''
        var attachments = typeof props.useInput === 'function' ? props.useInput(attachmentCountOf) : 0
        // Project resolution reads the slot's session/workspace/projection
        // hooks; they are part of the slot kit and stable for this component's
        // lifetime, and missing hooks silently fall back to global phrases.
        var sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
        var workingDirectory = typeof props.useProjection === 'function'
          ? props.useProjection('workingDirectory', function (value) {
              return typeof value === 'string' ? value : ''
            })
          : ''
        var sessionCwd = typeof props.useSessions === 'function'
          ? props.useSessions(function (state) {
              var byId = state && state.byId
              var session = byId && sessionId !== '' ? byId[sessionId] : null
              var projected = session && session.projectionValues && typeof session.projectionValues.workingDirectory === 'string'
                ? session.projectionValues.workingDirectory
                : ''
              if (projected.trim() !== '') return projected
              return session && typeof session.cwd === 'string' ? session.cwd : ''
            })
          : ''
        var workspacePath = typeof props.useWorkspaces === 'function'
          ? props.useWorkspaces(function (state) {
              var items = state && Array.isArray(state.items) ? state.items : []
              for (var i = 0; i < items.length; i += 1) {
                var workspace = items[i]
                if (workspace && sessionId !== '' && Array.isArray(workspace.sessionIds) && workspace.sessionIds.indexOf(sessionId) >= 0) {
                  return typeof workspace.path === 'string' ? workspace.path : ''
                }
              }
              return ''
            })
          : ''
        var workspaceTitle = typeof props.useWorkspaces === 'function'
          ? props.useWorkspaces(function (state) {
              var items = state && Array.isArray(state.items) ? state.items : []
              for (var i = 0; i < items.length; i += 1) {
                var workspace = items[i]
                if (workspace && sessionId !== '' && Array.isArray(workspace.sessionIds) && workspace.sessionIds.indexOf(sessionId) >= 0) {
                  return typeof workspace.title === 'string' ? workspace.title : ''
                }
              }
              return ''
            })
          : ''
        var project = resolveProject(workingDirectory, sessionCwd, workspacePath, workspaceTitle)
        var projectRegistrationRef = React.useRef(null)
        if (projectRegistrationRef.current === null) projectRegistrationRef.current = {}
        var projectRegistration = projectRegistrationRef.current
        var projectKeyForEffect = project === null ? '' : project.key
        var projectNameForEffect = project === null ? '' : project.name
        var projectPhrases = useProjectPhrases(project === null ? '' : project.key)
        var projectMode = useProjectMode(projectKeyForEffect)
        var collapsed = useCollapsed()
        var autoHide = useAutoHide()
        var hidden = useHidden()
        var rowStyle = useRowStyle()
        var manageEntry = useManageEntry()
        var chipDensity = useChipDensity()
        var chipContent = useChipContent()
        var maxCount = useMaxCount()
        var overflow = useOverflowMode()
        var collapseEntry = useCollapseEntry()
        var border = useChipBorder()
        var densitySpec = DENSITY_SPECS[chipDensity] || DENSITY_SPECS.standard
        var peekState = React.useState(false)
        var peeked = peekState[0]
        var setPeeked = peekState[1]
        var showHint = React.useState(false)
        var setShowHint = showHint[1]
        var hintTimer = React.useRef(null)
        // Width fitting state. These hooks are called in a fixed order so the
        // hook count never changes with placement, folded state or fit result.
        var widthTickState = React.useState(0)
        var bumpWidth = widthTickState[1]
        var rowRef = React.useRef(null)
        var measureRef = React.useRef(null)
        var metricsRef = React.useRef({ available: null, phrases: {}, signature: null })
        var hasDraft = draft.trim() !== '' || attachments > 0
        var folded = collapsed || (autoHide === 'fold' && hasDraft && !peeked)
        // Group look only exists on an open row: a folded row is a single pill,
        // so the style is preserved but not applied until it expands again.
        var groupMode = rowStyle === 'group' && !folded
        var effectiveOverflow = groupMode && overflow === 'wrap' ? 'scroll' : overflow
        var usable = resolveScope(projectPhrases, phrases, projectMode)
        // Width cache signature: density/content/shape/project and every usable
        // phrase's identifying content (including phrases currently shed), so
        // stale cached widths are cleared whenever a chip's size may change.
        var cacheSignature = chipDensity + '|' + chipContent + '|' + (spec.compact ? '1' : '0') + '|' +
          (groupMode ? '1' : '0') + '|' + projectKeyForEffect + '|' + projectMode + '|'
        for (var sigIndex = 0; sigIndex < usable.length; sigIndex += 1) {
          var sigEntry = usable[sigIndex]
          var sigPhrase = sigEntry.phrase
          cacheSignature += sigEntry.cacheId + '\u0001' + sigPhrase.label + '\u0001' +
            sigPhrase.icon + '\u0001' + sigPhrase.text + '\u0002'
        }
        if (metricsRef.current.signature !== cacheSignature) {
          metricsRef.current.signature = cacheSignature
          metricsRef.current.phrases = {}
        }

        // A peek only covers the draft that asked for it: once the composer is
        // empty again the row is back to its normal width on its own.
        React.useEffect(function () {
          if (!hasDraft) setPeeked(false)
        }, [hasDraft])

        React.useEffect(function () {
          return function () {
            if (hintTimer.current !== null) window.clearTimeout(hintTimer.current)
          }
        }, [])

        // Register this mounted row's project; unmount/project change removes
        // the token so the last mounted row always wins in registration order.
        React.useEffect(function () {
          registerProject(projectRegistration, project)
          return function () {
            unregisterProject(projectRegistration)
          }
        }, [projectKeyForEffect, projectNameForEffect])

        // Re-measure on every render so changes in caption/phrase list update
        // the fit. ResizeObserver adds a nudge when the container changes without
        // a React update. A first paint often reports clientWidth === 0 before
        // layout settles, so also schedule bounded deferred re-measures: a
        // static session must still descend from the full row even when no
        // ResizeObserver exists and no further React render happens.
        React.useEffect(function () {
          function measure() {
            var node = rowRef.current
            if (node === null || node === undefined) return
            var available = contentWidthOf(node)
            if (available === null) return
            // Shed chips must keep their cached widths; otherwise dropping one
            // would free an estimated 0px next render and make the row oscillate.
            // Cache is keyed by cache id (`project:<id>` for project rows, the
            // id for global rows), never by DOM index: a shed chip leaves a hole
            // in node.children, and the folded pill / trailing controls must
            // never be mistaken for a phrase.
            var phrases = {}
            for (var key in metricsRef.current.phrases) {
              if (Object.prototype.hasOwnProperty.call(metricsRef.current.phrases, key)) {
                phrases[key] = metricsRef.current.phrases[key]
              }
            }
            var collapseWidth = metricsRef.current.collapseWidth
            var manageWidth = metricsRef.current.manageWidth
            // Group mode nests the segments in a `.dqp-group` flex box, so the
            // measurement pass flattens one level: each segment still reports
            // its own width, keyed by phrase id like a standalone chip.
            var cells = []
            for (var pass = 0; pass < node.children.length; pass += 1) {
              var candidate = node.children[pass]
              if (candidate === null || candidate === undefined || typeof candidate.className !== 'string') continue
              if (candidate.className.indexOf('dqp-group') >= 0 && candidate.children) {
                for (var inner = 0; inner < candidate.children.length; inner += 1) cells.push(candidate.children[inner])
                continue
              }
              cells.push(candidate)
            }
            for (var i = 0; i < cells.length; i += 1) {
              var child = cells[i]
              if (child === null || child === undefined || typeof child.className !== 'string') continue
              var value = finitePx(child.getBoundingClientRect ? child.getBoundingClientRect().width : child.offsetWidth)
              if (value === null) continue
              var cls = child.className
              if (cls.indexOf('dqp-chip-collapse') >= 0) { collapseWidth = value; continue }
              if (cls.indexOf('dqp-chip-manage') >= 0) { manageWidth = value; continue }
              if (cls.indexOf('dqp-pill') >= 0 || cls.indexOf('dqp-chip') < 0) continue
              var cacheId = typeof child.getAttribute === 'function'
                ? child.getAttribute('data-dqp-cache-id')
                : null
              if (cacheId === null || cacheId === undefined || cacheId === '') {
                cacheId = typeof child.getAttribute === 'function'
                  ? child.getAttribute('data-dqp-phrase-id')
                  : null
              }
              if (cacheId === null || cacheId === undefined || cacheId === '') continue
              phrases[cacheId] = value
            }
            var prev = metricsRef.current
            var changed = prev.available !== available || prev.collapseWidth !== collapseWidth ||
              prev.manageWidth !== manageWidth
            if (!changed) {
              for (var nextKey in phrases) {
                if (Object.prototype.hasOwnProperty.call(phrases, nextKey) && prev.phrases[nextKey] !== phrases[nextKey]) {
                  changed = true
                  break
                }
              }
            }
            if (changed) {
              metricsRef.current = {
                available: available,
                phrases: phrases,
                collapseWidth: collapseWidth,
                manageWidth: manageWidth,
                signature: cacheSignature,
              }
              bumpWidth(function (value) { return value + 1 })
            }
          }
          measure()
          measureRef.current = measure
        })

        // The observer and the bounded first-paint chain only need rebuilding
        // when the row's shape or visibility changes; the synchronous measure
        // above still runs after every render.
        React.useEffect(function () {
          var node = rowRef.current
          if (node === null || node === undefined) return undefined
          function measureNow() {
            if (measureRef.current !== null) measureRef.current()
          }

          var disposed = false
          var deferredId = null
          var hasRaf = typeof window.requestAnimationFrame === 'function'
          function later() {
            if (disposed) return
            deferredId = null
            measureNow()
            scheduleDeferred()
          }
          function scheduleDeferred() {
            if (disposed || deferredId !== null) return
            // Only retry while the width is still unusable; a real width means
            // the synchronous measure already did its job. Bound the chain so a
            // permanently hidden/zero-width row cannot spin rAF forever.
            var width = finitePx(node.clientWidth)
            if (width !== null && width > 0) return
            if (deferredCount >= 3) return
            deferredCount += 1
            deferredId = hasRaf
              ? window.requestAnimationFrame(later)
              : window.setTimeout(later, 0)
          }
          var deferredCount = 0
          scheduleDeferred()

          var observer = null
          if (typeof window.ResizeObserver === 'function') {
            observer = new window.ResizeObserver(measureNow)
            observer.observe(node)
          }
          return function () {
            disposed = true
            if (deferredId !== null) {
              if (hasRaf && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(deferredId)
              else window.clearTimeout(deferredId)
            }
            if (observer !== null) observer.disconnect()
          }
        }, [current, hidden, folded, groupMode])

        if (current !== spec.value) return null

        // A completely hidden row leaves nothing on screen — no chips, no pill,
        // not even an empty wrapper. It wins over the folded state, so a row the
        // user hid while folded cannot come back as a pill on the next render.
        if (hidden) return null

        function insertIntoCaret(phrase) {
          if (typeof inputActions.captureInsertion === 'function' && typeof inputActions.insertText === 'function') {
            try {
              return inputActions.insertText(phrase.text, inputActions.captureInsertion()) === true
            } catch (error) {
              console.warn('[quick-phrases] could not insert the phrase at the caret', error)
            }
          }
          return false
        }

        function activate(phrase) {
          if (inputActions === null || typeof inputActions !== 'object') {
            console.warn('[quick-phrases] the slot did not provide inputActions')
            return
          }
          var sendNow = mode === 'send' && draft.trim() === '' && attachments === 0
          try {
            if (sendNow) {
              inputActions.setDraft(phrase.text)
              if (typeof inputActions.submit === 'function') {
                try {
                  inputActions.submit()
                } catch (error) {
                  // The draft is already written; reporting beats sending twice.
                  console.warn('[quick-phrases] could not send the phrase', error)
                }
              }
              return
            }
            // Fall back to setDraft only when there is nothing to lose: a
            // failed caret insertion must never replace what the user wrote.
            if (!insertIntoCaret(phrase)) {
              if (draft === '' && attachments === 0) inputActions.setDraft(phrase.text)
              else console.warn('[quick-phrases] caret insertion unavailable; keeping the existing draft')
            }
          } catch (error) {
            console.warn('[quick-phrases] could not use the phrase', error)
          }
        }

        function handleManage() {
          touchProject(projectRegistration, project)
          var opened = false
          try {
            opened = openManager()
          } catch (error) {
            console.warn('[quick-phrases] could not open the manager', error)
          }
          if (!opened) {
            setShowHint(true)
            if (hintTimer.current !== null) window.clearTimeout(hintTimer.current)
            hintTimer.current = window.setTimeout(function () { setShowHint(false) }, HINT_TIMEOUT_MS)
          }
        }

        var rowClass = 'dqp-dock dqp-density-' + chipDensity + ' dqp-overflow-' + effectiveOverflow
        if (spec.compact) rowClass += ' dqp-dock-tool'
        if (spec.inset) rowClass += ' dqp-dock-inset'
        if (border === 'none') rowClass += ' dqp-flat'

        // Available width comes from the real DOM measurement. The test probe is
        // only consulted when a test has explicitly enabled it, so a stale
        // global cannot change a production render in another session. Without
        // either measurement we render the full row — safe degradation.
        var probeActive = probeIsActive()
        var available = probeActive && widthFitProbe.available !== null
          ? widthFitProbe.available
          : finitePx(metricsRef.current.available)
        // Probe widths are an array indexed by usable position (test contract);
        // the DOM cache is keyed by phrase.id so shedding cannot shift indices.
        var measured = probeActive ? widthFitProbe.phrases : null
        var limit = maxCount === 'all' ? null : Math.max(0, Number(maxCount) || 0)
        var limited = limitByPinned(usable, limit, function (entry) { return entry.phrase.pinned === true })
        var pinnedFlags = limited.map(function (entry) { return entry.phrase.pinned === true })
        var hasPinned = pinnedFlags.indexOf(true) >= 0
        var phraseWidths = limited.map(function (entry, index) {
          var phrase = entry.phrase
          if (measured !== null && finitePx(measured[index]) !== null) return widthOf(measured[index])
          var fromDom = finitePx(metricsRef.current.phrases[entry.cacheId])
          if (fromDom !== null) return widthOf(fromDom)
          return estimateChipWidth(phrase, chipContent, densitySpec, spec.compact)
        })
        var collapseWidth = probeActive && widthFitProbe.collapseWidth !== null
          ? widthFitProbe.collapseWidth
          : widthOf(metricsRef.current.collapseWidth) || 24
        var manageWidth = probeActive && widthFitProbe.manageWidth !== null
          ? widthFitProbe.manageWidth
          : widthOf(metricsRef.current.manageWidth) || 24
        var collapseVisible = collapseEntry !== 'hide'
        var plan = effectiveOverflow === 'shed'
          ? fitRowToWidth(available, {
              phraseWidths: phraseWidths,
              collapseWidth: collapseWidth,
              manageWidth: manageWidth,
              // The collapse chip is part of the row only when the setting
              // allows it; when shown it sheds before any phrase.
              collapse: collapseVisible,
              manage: manageEntry !== 'hidden',
              gap: densitySpec.gap,
              joined: groupMode,
              // Pinned phrases are protected from width shedding; without any
              // pinned phrase the fitter keeps its historical return shape.
              pinned: hasPinned ? pinnedFlags : undefined,
            })
          // Wrap and scroll hand layout to CSS: keep every allowed phrase.
          // Button-group mode maps wrap to scroll so the group never splits.
          : { phraseCount: limited.length, collapse: collapseVisible, manage: manageEntry !== 'hidden' }
        var visibleEntries = plan.keep
          ? limited.filter(function (_entry, index) { return plan.keep[index] === true })
          : limited.slice(0, plan.phraseCount)

        var children = [h('style', { key: 'style' }, DOCK_CSS)]
        if (folded) {
          // One pill keeps the caret-insertion path reachable: opening it is a
          // single click that does not touch the draft being written.
          children.push(h('div', { key: 'row', className: rowClass },
            h('button', {
              key: 'expand',
              type: 'button',
              className: 'dqp-chip dqp-chip-icon dqp-pill',
              title: t('dock.expandHint'),
              'aria-label': t('dock.expandHint'),
              'aria-expanded': false,
              onClick: function () {
                setPeeked(true)
                setCollapsed(false)
              },
            }, dockIcon('expand')),
          ))
        } else {
          var segments = visibleEntries.map(function (entry, index) {
            var phrase = entry.phrase
            var mark = phraseMark(phrase)
            var segmentClass = 'dqp-chip'
            var caption = phraseCaption(phrase)
            // `icon` keeps the historical rule: an icon replaces the label when
            // present. `both` renders the two side by side; `text` never does.
            var showMark = mark !== null && chipContent !== 'text'
            var showLabel = chipContent !== 'icon' || mark === null
            if (showMark && showLabel) segmentClass += ' dqp-chip-both'
            // Standalone icon-only chips are fixed squares; group segments use
            // their own square rule below.
            if (showMark && !showLabel && !groupMode) segmentClass += ' dqp-chip-icon'
            // Segments share borders and only the two ends are rounded; the
            // standalone row keeps the pill shape it always had.
            if (groupMode) {
              segmentClass += ' dqp-seg'
              if (showMark && !showLabel) segmentClass += ' dqp-seg-icon'
            }
            var content = []
            if (showMark) content.push(h('span', { key: 'mark', className: 'dqp-chip-mark' }, mark))
            if (showLabel) content.push(h('span', { key: 'label', className: 'dqp-chip-label' }, caption))
            var segmentProps = {
              key: phrase.id + ':' + index,
              type: 'button',
              className: segmentClass,
              'data-dqp-phrase-id': phrase.id,
              title: phrase.text,
              'aria-label': phraseCaption(phrase) + ' — ' + t('dock.tooltip'),
              onClick: function () { activate(phrase) },
            }
            if (entry.project) segmentProps['data-dqp-cache-id'] = entry.cacheId
            return h('button', segmentProps, content)
          })
          var collapseNode = plan.collapse ? h('button', {
            key: 'collapse',
            type: 'button',
            className: 'dqp-chip dqp-chip-icon dqp-chip-collapse',
            title: t('dock.collapseHint'),
            'aria-label': t('dock.collapseHint'),
            'aria-expanded': true,
            onClick: function () {
              setPeeked(false)
              setCollapsed(true)
            },
          }, dockIcon('collapse')) : null
          var manageNode = plan.manage && manageEntry !== 'hidden' ? h('button', {
            key: 'manage',
            type: 'button',
            // `dqp-chip-manage-icon` is a legacy marker kept for the smoke
            // test (and any user CSS); the gear look itself comes from
            // `dqp-chip-icon`, so the two manage modes render identically.
            className: 'dqp-chip dqp-chip-manage dqp-chip-icon' + (manageEntry === 'text' ? ' dqp-chip-manage-icon' : ''),
            title: t('dock.manage'),
            'aria-label': t('dock.manage'),
            onClick: handleManage,
          }, dockIcon('manage')) : null
          var rowChildren = groupMode
            ? [h('div', { key: 'group', className: 'dqp-group' }, segments.concat(collapseNode ? [collapseNode] : []).concat(manageNode ? [manageNode] : []))]
            : segments.concat(collapseNode ? [collapseNode] : []).concat(manageNode ? [manageNode] : [])
          children.push(h('div', { key: 'row', ref: rowRef, className: rowClass }, rowChildren))
        }
        if (showHint[0]) {
          children.push(h('div', { key: 'hint', className: 'dqp-hint' }, t('dock.openFailed')))
        }
        return children
      }
    }

    /* ------------------------------------------------------------------ *
     * Settings page (the management surface)
     * ------------------------------------------------------------------ */

    /** Small circled “i” that opens a setting's explanation in place. */
    function infoIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 12, cy: 12, r: 9, stroke: 'currentColor', strokeWidth: 1.5 }),
        h('path', { d: 'M12 11v5', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
        h('circle', { cx: 12, cy: 7.8, r: 1.1, fill: 'currentColor' }),
      )
    }

    /** The one-click segmented options for a multi-state setting. */
    function segmentedControl(props) {
      return h('div', {
        id: props.id,
        className: 'dqp-choices',
        role: 'group',
        'aria-labelledby': props.id + '-label',
      }, props.options.map(function (item) {
        var checked = item.value === props.value
        return h('button', {
          key: item.value,
          type: 'button',
          className: 'dqp-choice' + (checked ? ' dqp-choice-on' : ''),
          'data-value': item.value,
          'aria-pressed': checked,
          disabled: props.disabled === true,
          onClick: function () {
            if (!checked && props.disabled !== true) props.onChange(item.value)
          },
        }, item.label)
      }))
    }

    /** A calm two-state toggle; the row label names the “on” meaning. */
    function switchControl(props) {
      return h('button', {
        id: props.id,
        type: 'button',
        role: 'switch',
        className: 'dqp-switch',
        'aria-checked': props.checked === true,
        'aria-labelledby': props.id + '-label',
        disabled: props.disabled === true,
        onClick: function () {
          if (props.disabled !== true) props.onChange(!(props.checked === true))
        },
      }, h('span', { className: 'dqp-switch-thumb' }))
    }

    /**
     * One compact settings row: label, optional info disclosure, control, and
     * a reset that appears only when the value differs from its effective
     * default. The explanation stays in the DOM and opens in place, so the
     * capability is never traded away for the quieter resting state.
     */
    function settingRow(props) {
      var helpId = props.id + '-help'
      var hasHelp = typeof props.hint === 'string' && props.hint !== ''
      var alwaysHint = props.hintAlways === true
      return h('div', {
        className: 'dqp-field' +
          (props.disabled ? ' dqp-field-disabled' : '') +
          (props.changed ? ' dqp-field-changed' : ''),
        'data-setting': props.setting,
      },
        h('div', { className: 'dqp-field-head' },
          h('div', { className: 'dqp-field-label-group' },
            h('span', { className: 'dqp-field-label', id: props.id + '-label' },
              props.label,
              props.changed
                ? h('span', { className: 'dqp-changed-dot', 'aria-hidden': true })
                : null,
              props.badge || null),
            hasHelp && !alwaysHint
              ? h('button', {
                  type: 'button',
                  className: 'dqp-info' + (props.infoOpen ? ' dqp-info-open' : '') + (props.warn ? ' dqp-info-warn' : ''),
                  'aria-label': props.helpLabel + ': ' + props.label,
                  title: props.helpLabel,
                  'aria-expanded': props.infoOpen === true,
                  'aria-controls': helpId,
                  onClick: props.onToggleInfo,
                }, infoIcon())
              : null,
          ),
          h('div', { className: 'dqp-field-control' }, props.control),
          props.changed
            ? h('button', {
                type: 'button',
                className: 'dqp-reset',
                'aria-label': props.resetLabel + ': ' + props.label,
                onClick: props.onReset,
              }, props.resetLabel)
            : null,
        ),
        hasHelp
          ? h('div', {
              id: helpId,
              className: 'dqp-help' + (alwaysHint ? ' dqp-help-static' : ''),
              hidden: !alwaysHint && props.infoOpen !== true,
            }, props.hint)
          : null,
      )
    }

    /**
     * One editable phrase row. Kept hook-free so both the page and the test
     * sandboxes can render it as a plain function, and memoized so typing in
     * one row does not reconcile every other row: untouched phrases keep
     * their object identity in the store, and every callback arrives through
     * a stable ref.
     */
    var PhraseRow = React.memo(function PhraseRow(props) {
      var phrase = props.phrase
      var index = props.index
      var t = props.tRef.current
      var ctxRef = props.ctxRef
      var mark = phraseMark(phrase)
      // The preview follows the live button-content setting so the manager
      // shows the same thing the dock will show.
      var previewShowsMark = mark !== null && props.content !== 'text'
      var previewShowsLabel = props.content !== 'icon' || mark === null
      // An emoji stays in the text field so it can be edited by hand again.
      var emojiValue = phrase.icon !== '' && phraseIcon(phrase.icon) === null ? phrase.icon : ''
      // Rough height hint: one row per line, plus one per ~72 characters.
      var textRows = phrase.text === ''
        ? 2
        : Math.min(8, Math.max(2, phrase.text.split('\n').length + Math.floor(phrase.text.length / 72)))

      return h('div', {
        className: 'dqp-row' + (props.dragging ? ' dqp-row-dragging' : '') + (props.dropTarget ? ' dqp-row-over' : '') +
          (phrase.hidden === true ? ' dqp-row-muted' : ''),
        onDragOver: function (event) {
          event.preventDefault()
          ctxRef.current.over(index)
        },
        onDragLeave: function () { ctxRef.current.leave(index) },
        onDrop: function (event) {
          event.preventDefault()
          ctxRef.current.drop(index)
        },
      },
        h('button', {
          type: 'button',
          className: 'dqp-grip',
          draggable: true,
          title: t('manager.drag'),
          'aria-label': t('manager.drag'),
          onDragStart: function (event) { ctxRef.current.startDrag(index, event) },
          onDragEnd: function () { ctxRef.current.endDrag() },
        }, '\u283f'),

        h('div', { className: 'dqp-body' },
          h('div', { className: 'dqp-row-head' },
            h('button', {
              type: 'button',
              className: 'dqp-slot' + (mark === null ? ' dqp-slot-empty' : '') +
                (props.picking ? ' dqp-slot-open' : ''),
              title: t('manager.icon'),
              'aria-label': t('manager.icon'),
              'aria-expanded': props.picking,
              onClick: function () { ctxRef.current.setIconPick(props.picking ? null : phrase.id) },
            }, h('span', { className: 'dqp-slot-glyph' }, mark === null ? '+' : mark),
            h('span', { className: 'dqp-slot-label' }, t('manager.iconShort'))),
            h('div', { className: 'dqp-name-wrap' },
              h('span', { className: 'dqp-field-caption' }, t('manager.label')),
              h('input', {
                type: 'text',
                className: 'dqp-label-input',
                value: phrase.label,
                placeholder: t('manager.labelPlaceholder'),
                'aria-label': t('manager.label'),
                spellCheck: false,
                autoFocus: props.focused,
                onChange: function (event) { ctxRef.current.update(index, { label: event.target.value }) },
              }),
            ),
            phrase.hidden === true
              ? h('span', { className: 'dqp-badge dqp-badge-hidden' }, t('manager.hiddenBadge'))
              : null,
            phrase.pinned === true
              ? h('span', { className: 'dqp-badge dqp-badge-pin' }, t('manager.pinnedBadge'))
              : null,
            h('div', { className: 'dqp-row-actions' },
              h('button', {
                type: 'button',
                className: 'dqp-icon dqp-eye' + (phrase.hidden === true ? ' dqp-eye-off' : ''),
                title: phrase.hidden === true ? t('manager.show') : t('manager.hide'),
                'aria-label': phrase.hidden === true ? t('manager.show') : t('manager.hide'),
                'aria-pressed': phrase.hidden === true,
                onClick: function () { ctxRef.current.update(index, { hidden: !(phrase.hidden === true) }) },
              }, eyeIcon(phrase.hidden === true)),
              h('button', {
                type: 'button',
                className: 'dqp-icon dqp-pin' + (phrase.pinned === true ? ' dqp-pin-on' : ''),
                title: phrase.pinned === true ? t('manager.unpin') : t('manager.pin'),
                'aria-label': phrase.pinned === true ? t('manager.unpin') : t('manager.pin'),
                'aria-pressed': phrase.pinned === true,
                onClick: function () { ctxRef.current.update(index, { pinned: !(phrase.pinned === true) }) },
              }, pinIcon()),
              h('button', {
                type: 'button',
                className: 'dqp-icon dqp-move-up',
                title: t('manager.moveUp'),
                'aria-label': t('manager.moveUp'),
                disabled: index === 0,
                onClick: function () { ctxRef.current.move(index, -1) },
              }, '\u2191'),
              h('button', {
                type: 'button',
                className: 'dqp-icon dqp-move-down',
                title: t('manager.moveDown'),
                'aria-label': t('manager.moveDown'),
                disabled: index === props.total - 1,
                onClick: function () { ctxRef.current.move(index, 1) },
              }, '\u2193'),
              h('button', {
                type: 'button',
                className: 'dqp-icon dqp-copy',
                title: props.targetAvailable
                  ? (props.targetScope === 'global' ? t('manager.copyToGlobal') : t('manager.copyToProject'))
                  : t('manager.scopeHint'),
                'aria-label': props.targetScope === 'global' ? t('manager.copyToGlobal') : t('manager.copyToProject'),
                disabled: props.targetAvailable !== true,
                onClick: function () { ctxRef.current.copy(index) },
              }, copyIcon()),
              h('button', {
                type: 'button',
                className: 'dqp-icon dqp-transfer',
                title: props.targetAvailable
                  ? (props.targetScope === 'global' ? t('manager.moveToGlobal') : t('manager.moveToProject'))
                  : t('manager.scopeHint'),
                'aria-label': props.targetScope === 'global' ? t('manager.moveToGlobal') : t('manager.moveToProject'),
                disabled: props.targetAvailable !== true,
                onClick: function () { ctxRef.current.transfer(index) },
              }, transferIcon()),
              h('span', { className: 'dqp-actions-sep', 'aria-hidden': true }),
              h('button', {
                type: 'button',
                className: 'dqp-icon dqp-icon-danger' + (props.deleting ? ' dqp-icon-confirm' : ''),
                title: props.deleting ? t('manager.deleteConfirm') : t('manager.delete'),
                'aria-label': props.deleting ? t('manager.deleteConfirm') : t('manager.delete'),
                onClick: function () {
                  if (!props.deleting) {
                    ctxRef.current.setPendingDelete(phrase.id)
                    return
                  }
                  ctxRef.current.setPendingDelete(null)
                  ctxRef.current.remove(index)
                },
              }, props.deleting ? t('manager.deleteShort') : '\u2715'),
            ),
          ),

          h('div', { className: 'dqp-text-wrap' },
            h('span', { className: 'dqp-field-caption' }, t('manager.text')),
            h('textarea', {
              className: 'dqp-textarea',
              value: phrase.text,
              rows: textRows,
              placeholder: t('manager.textPlaceholder'),
              'aria-label': t('manager.text'),
              spellCheck: false,
              onChange: function (event) { ctxRef.current.update(index, { text: event.target.value }) },
            }),
          ),

          h('div', { className: 'dqp-row-meta' },
            h('span', null, t('manager.preview')),
            h('span', {
              className: 'dqp-preview dqp-density-' + props.density +
                (previewShowsMark ? ' dqp-preview-mark' : '') +
                ((phraseCaption(phrase) === '' && !previewShowsMark) ? ' dqp-preview-empty' : '') +
                (props.border === 'none' ? ' dqp-flat' : ''),
              title: phrase.text,
            },
            previewShowsMark ? h('span', { key: 'mark', className: 'dqp-chip-mark' }, mark) : null,
            previewShowsLabel ? (phraseCaption(phrase) || t('manager.untitled')) : null),
            h('span', { className: 'dqp-meta-grow' }),
            // Count code points, not UTF-16 units: an emoji is one character
            // to the user even though it occupies a surrogate pair.
            h('span', null, t('manager.chars').replace('{n}', String(Array.from(phrase.text).length))),
          ),

          props.picking
            ? h('div', { className: 'dqp-icon-pop' },
                PHRASE_ICON_GROUPS.map(function (group) {
                  var items = PHRASE_ICONS.filter(function (item) { return item.group === group.id })
                  var groupName = t(group.labelKey)
                  return h('div', { key: group.id, className: 'dqp-icon-group', role: 'group', 'aria-label': groupName },
                    h('span', { className: 'dqp-icon-group-label' }, groupName),
                    h('div', { className: 'dqp-icon-grid' },
                      items.map(function (item) {
                        var chosen = phrase.icon === item.id
                        var iconName = t(item.labelKey)
                        return h('button', {
                          key: item.id,
                          type: 'button',
                          className: 'dqp-icon-choice' + (chosen ? ' dqp-icon-choice-on' : ''),
                          title: iconName,
                          'aria-label': iconName,
                          'aria-pressed': chosen,
                          'data-icon': item.id,
                          onClick: function () { ctxRef.current.update(index, { icon: item.id }) },
                        }, phraseIcon(item.id),
                        h('span', { className: 'dqp-icon-choice-name' }, iconName))
                      }),
                    ))
                }),
                h('div', { className: 'dqp-icon-pop-foot' },
                  h('input', {
                    type: 'text',
                    className: 'dqp-input dqp-icon-emoji',
                    value: emojiValue,
                    placeholder: t('manager.iconEmojiPlaceholder'),
                    'aria-label': t('manager.iconEmojiPlaceholder'),
                    spellCheck: false,
                    // Emoji are several code points long: keep the whole first
                    // glyph (grapheme), not just its first code point.
                    onChange: function (event) {
                      ctxRef.current.update(index, { icon: firstGrapheme(event.target.value) })
                    },
                  }),
                  h('button', {
                    type: 'button',
                    className: 'dqp-icon-clear',
                    onClick: function () { ctxRef.current.update(index, { icon: '' }) },
                  }, t('manager.iconNone')),
                ),
                h('p', { className: 'dqp-icon-hint' }, t('manager.iconHint')),
              )
            : null,
        ),
      )
    })

    function ManagerPage(props) {
      var t = resolveT(props)
      var globalPhrases = usePhrases(t)
      // The current project comes from the last mounted Chips registration
      // (the gear handler moves its own token to the end before opening this page).
      var liveProject = useActiveProject()
      var projectAvailable = liveProject !== null && typeof liveProject.key === 'string' && liveProject.key !== ''
      var projectKey = projectAvailable ? liveProject.key : ''
      var projectPhrases = useProjectPhrases(projectKey)
      var projectMode = useProjectMode(projectKey)
      var placementNow = usePlacement()
      var clickNow = useClickMode()
      var rowHidden = useHidden()
      var rowFolded = useCollapsed()
      var rowStyleNow = useRowStyle()
      var rowMode = rowModeOf(rowHidden, rowFolded, rowStyleNow)
      // Conflict guardrail: hidden and folded rows carry no phrase chips, so
      // chip-level options are visibly disabled instead of silently ignored.
      var chipsInactive = rowMode === 'hidden' || rowMode === 'pill'
      var manageNow = useManageEntry()
      var borderNow = useChipBorder()
      var autoHideNow = useAutoHide()
      var densityNow = useChipDensity()
      var contentNow = useChipContent()
      var maxCountNow = useMaxCount()
      var overflowNow = useOverflowMode()
      var collapseEntryNow = useCollapseEntry()
      var saveErrorState = React.useState(false)
      var saveError = saveErrorState[0]
      var setSaveError = saveErrorState[1]
      var statusState = React.useState(null)
      var status = statusState[0]
      var setStatus = statusState[1]

      var resetState = React.useState(null)
      var pendingAction = resetState[0]
      var setPendingAction = resetState[1]
      var deleteState = React.useState(null)
      var pendingDelete = deleteState[0]
      var setPendingDelete = deleteState[1]
      var dragState = React.useState(null)
      var dragFrom = dragState[0]
      var setDragFrom = dragState[1]
      // The drop handler must see the drag source even before React re-renders.
      var dragRef = React.useRef(null)
      var dropState = React.useState(null)
      var dragOver = dropState[0]
      var setDragOver = dropState[1]
      var focusState = React.useState(null)
      var focusId = focusState[0]
      var setFocusId = focusState[1]
      // Only one icon picker is open at a time; the id is enough to find the row.
      var iconPickState = React.useState(null)
      var iconPick = iconPickState[0]
      var setIconPick = iconPickState[1]
      // The page keeps its two jobs apart: phrase editing and the display
      // inspector. The first visit still lands on the phrases, as before.
      var tabState = React.useState('phrases')
      var tab = tabState[0]
      var setTab = tabState[1]
      // One explanation is open at a time; the help text stays mounted so the
      // info button always controls a real region.
      var helpState = React.useState(null)
      var helpOpen = helpState[0]
      var setHelpOpen = helpState[1]
      // The preview may pretend the composer has text so auto-fold is visible.
      var previewTypingState = React.useState(false)
      var previewTyping = previewTypingState[0]
      var setPreviewTyping = previewTypingState[1]
      // "More settings" stays collapsed; its summary always shows the values.
      var moreState = React.useState(false)
      var moreOpen = moreState[0]
      var setMoreOpen = moreState[1]
      // Host defaults can arrive after mount; re-render so the changed
      // markers compare against the values that will actually apply.
      var hostVersionState = React.useState(0)
      var setHostVersion = hostVersionState[1]
      var lastProjectKeyRef = React.useRef(projectKey)
      // Stable channels for the memoized rows: these refs never change
      // identity, their contents are refreshed on every render.
      var tRef = React.useRef(t)
      var rowCtxRef = React.useRef(null)
      tRef.current = t
      var scopeState = React.useState('global')
      var scope = scopeState[0]
      var setScope = scopeState[1]
      var effectiveScope = scope === 'project' && projectAvailable ? 'project' : 'global'
      var phrases = effectiveScope === 'project' ? projectPhrases : globalPhrases
      var projectName = projectAvailable ? liveProject.name : ''

      // A pending delete forgets itself so a stray click cannot remove a phrase later.
      React.useEffect(function () {
        if (pendingDelete === null) return undefined
        var timer = window.setTimeout(function () { setPendingDelete(null) }, CONFIRM_TIMEOUT_MS)
        return function () { window.clearTimeout(timer) }
      }, [pendingDelete])

      // The other two-step confirmations expire the same way.
      React.useEffect(function () {
        if (pendingAction === null) return undefined
        var timer = window.setTimeout(function () { setPendingAction(null) }, CONFIRM_TIMEOUT_MS)
        return function () { window.clearTimeout(timer) }
      }, [pendingAction])

      // Copy / transfer confirmations are transient: they clear themselves so
      // the phrase panel does not keep a stale "copied" line around.
      React.useEffect(function () {
        if (status === null) return undefined
        var timer = window.setTimeout(function () { setStatus(null) }, STATUS_TIMEOUT_MS)
        return function () { window.clearTimeout(timer) }
      }, [status])

      React.useEffect(function () {
        if (focusId !== null) setFocusId(null)
      }, [focusId])

      React.useEffect(function () {
        if (lastProjectKeyRef.current !== projectKey) {
          lastProjectKeyRef.current = projectKey
          resetTransientState()
        }
        if (scope === 'project' && !projectAvailable) {
          resetTransientState()
          setScope('global')
        }
      }, [scope, projectAvailable, projectKey])

      React.useEffect(function () {
        return subscribeHostDefaults(function () {
          setHostVersion(function (value) { return value + 1 })
        })
      }, [])

      function updateCurrentPhrase(index, patch) {
        var ok = effectiveScope === 'project'
          ? updateProjectPhrase(projectKey, index, patch)
          : updatePhrase(index, patch)
        // A blocked write rolls the controlled input back silently otherwise.
        if (!ok) setSaveError(true)
        else if (saveError) setSaveError(false)
        return ok
      }

      function changeProjectMode(next) {
        if (!projectAvailable) return
        var ok = setProjectMode(projectKey, next)
        if (!ok) setSaveError(true)
        else if (saveError) setSaveError(false)
      }

      function copyCurrentPhrase(index) {
        var ok = copyPhraseToOtherScope(effectiveScope, index, projectKey)
        if (!ok) {
          setSaveError(true)
          return
        }
        if (saveError) setSaveError(false)
        setStatus(t(effectiveScope === 'project' ? 'manager.copiedToGlobal' : 'manager.copiedToProject'))
      }

      function transferCurrentPhrase(index) {
        var ok = movePhraseToOtherScope(effectiveScope, index, projectKey)
        if (!ok) {
          setSaveError(true)
          return
        }
        if (saveError) setSaveError(false)
        resetTransientState()
        setStatus(t(effectiveScope === 'project' ? 'manager.movedToGlobal' : 'manager.movedToProject'))
      }

      function insertCurrentPhrase() {
        return effectiveScope === 'project' ? insertProjectPhrase(projectKey) : insertPhrase()
      }

      function removeCurrentPhrase(index) {
        if (effectiveScope === 'project') removeProjectPhrase(projectKey, index)
        else removePhrase(index)
      }

      function moveCurrentPhrase(index, delta) {
        if (effectiveScope === 'project') moveProjectPhrase(projectKey, index, delta)
        else movePhrase(index, delta)
      }

      function moveCurrentPhraseTo(from, to) {
        if (effectiveScope === 'project') moveProjectPhraseTo(projectKey, from, to)
        else movePhraseTo(from, to)
      }

      function replaceCurrentPhrases(next) {
        if (effectiveScope === 'project') replaceProjectPhrases(projectKey, next)
        else replacePhrases(next)
      }

      /** Two-step maintenance actions: arm on the first click, run on the second. */
      function runPending(action, run) {
        if (pendingAction !== action) {
          setPendingAction(action)
          return
        }
        setPendingAction(null)
        run()
      }

      function handleReset() {
        if (effectiveScope !== 'global') return
        runPending('phrases', function () { resetPhrases(t) })
      }

      function handleClear() {
        runPending('clear', function () {
          setIconPick(null)
          setPendingDelete(null)
          replaceCurrentPhrases([])
        })
      }

      function handleResetSettings() {
        runPending('settings', function () {
          resetAllSettings()
          focusSettingControl('dqp-placement')
        })
      }

      function handleAdd() {
        var id = insertCurrentPhrase()
        if (id !== null) setFocusId(id)
      }

      function handleDrop(index) {
        var from = dragRef.current
        if (from !== null) moveCurrentPhraseTo(from, index)
        endDrag()
      }

      function startDrag(index, event) {
        dragRef.current = index
        setDragFrom(index)
        if (event && event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move'
          // Firefox only starts a drag when the payload is set.
          try {
            event.dataTransfer.setData('text/plain', phrases[index].id)
          } catch (error) {
            console.warn('[quick-phrases] could not set the drag payload', error)
          }
        }
      }

      function endDrag() {
        dragRef.current = null
        setDragFrom(null)
        setDragOver(null)
      }

      function resetTransientState() {
        setPendingAction(null)
        setPendingDelete(null)
        setIconPick(null)
        setFocusId(null)
        setStatus(null)
        endDrag()
      }

      function switchScope(next) {
        if (next !== 'global' && next !== 'project') return
        if (next === 'project' && !projectAvailable) return
        if (next === scope && next === effectiveScope) return
        setScope(next)
        resetTransientState()
      }

      function switchTab(next) {
        if (next !== 'phrases' && next !== 'settings') return
        if (next === tab) return
        setTab(next)
        setHelpOpen(null)
        setPendingAction(null)
      }

      function onTabKeyDown(event, current) {
        var order = ['phrases', 'settings']
        var index = order.indexOf(current)
        var nextIndex = index
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % order.length
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + order.length) % order.length
        else if (event.key === 'Home') nextIndex = 0
        else if (event.key === 'End') nextIndex = order.length - 1
        else return
        if (typeof event.preventDefault === 'function') event.preventDefault()
        var next = order[nextIndex]
        if (next === tab) return
        switchTab(next)
        if (typeof document !== 'undefined') {
          var node = document.getElementById('dqp-tab-' + next)
          if (node !== null && typeof node.focus === 'function') node.focus()
        }
      }

      // Every callback the rows need, behind one stable ref so a row's props
      // stay referentially equal when nothing about that row changed.
      rowCtxRef.current = {
        update: updateCurrentPhrase,
        remove: removeCurrentPhrase,
        move: moveCurrentPhrase,
        copy: copyCurrentPhrase,
        transfer: transferCurrentPhrase,
        setPendingDelete: setPendingDelete,
        setIconPick: setIconPick,
        startDrag: startDrag,
        endDrag: endDrag,
        over: function (index) {
          if (dragFrom !== null) setDragOver(index)
        },
        leave: function (index) {
          if (dragOver === index) setDragOver(null)
        },
        drop: handleDrop,
      }

      var rows = phrases.map(function (phrase, index) {
        return h(PhraseRow, {
          key: phrase.id,
          phrase: phrase,
          index: index,
          total: phrases.length,
          density: densityNow,
          content: contentNow,
          border: borderNow,
          dragging: dragFrom === index,
          dropTarget: dragOver === index && dragFrom !== null && dragFrom !== index,
          deleting: pendingDelete === phrase.id,
          picking: iconPick === phrase.id,
          focused: focusId === phrase.id,
          targetScope: effectiveScope === 'project' ? 'global' : 'project',
          targetAvailable: effectiveScope === 'project' ? true : projectAvailable,
          tRef: tRef,
          ctxRef: rowCtxRef,
          // Locale-sensitive memo key: a language switch re-renders every
          // row even though the phrase objects themselves are unchanged.
          localeTag: t('manager.add'),
        })
      })

      // Changed markers compare against whatever actually applies after a
      // reset: Host Config when present, the built-in default otherwise.
      var defaultSettings = effectiveDefaults()
      var changed = {
        placement: placementNow !== defaultSettings.placement,
        click: clickNow !== defaultSettings.click,
        rowMode: rowMode !== defaultSettings.rowMode,
        border: borderNow !== defaultSettings.border,
        density: densityNow !== defaultSettings.density,
        content: contentNow !== defaultSettings.content,
        maxCount: maxCountNow !== defaultSettings.maxCount,
        overflow: overflowNow !== defaultSettings.overflow,
        collapse: collapseEntryNow !== defaultSettings.collapse,
        autoHide: autoHideNow !== defaultSettings.autoHide,
        manage: (manageNow === 'hidden' ? 'hidden' : 'icon') !== defaultSettings.manage,
      }
      var changedKeys = ['placement', 'click', 'rowMode', 'border', 'density', 'content',
        'maxCount', 'overflow', 'collapse', 'autoHide', 'manage']
      var changedCount = 0
      for (var changedIndex = 0; changedIndex < changedKeys.length; changedIndex += 1) {
        if (changed[changedKeys[changedIndex]]) changedCount += 1
      }
      var helpLabel = t('manager.helpShow')

      function toggleHelp(setting) {
        setHelpOpen(helpOpen === setting ? null : setting)
      }

      /** After a reset removes its own button, return focus to the control. */
      function focusSettingControl(id) {
        if (typeof document === 'undefined') return
        window.setTimeout(function () {
          var control = document.getElementById(id)
          if (control === null) return
          if (control.tagName === 'BUTTON') {
            if (typeof control.focus === 'function') control.focus()
            return
          }
          var active = typeof control.querySelector === 'function'
            ? control.querySelector('[aria-pressed="true"]')
            : null
          if (active !== null && typeof active.focus === 'function') active.focus()
        }, 0)
      }

      function resetRowSetting(setting, id) {
        setPendingAction(null)
        resetOneSetting(setting)
        focusSettingControl(id)
      }

      function choiceRow(spec) {
        return settingRow({
          id: spec.id,
          setting: spec.setting,
          label: spec.label,
          hint: spec.hint,
          hintAlways: spec.hintAlways === true,
          helpLabel: helpLabel,
          infoOpen: helpOpen === spec.setting,
          onToggleInfo: function () { toggleHelp(spec.setting) },
          changed: spec.changed === true,
          resetLabel: t('manager.resetOne'),
          onReset: function () { resetRowSetting(spec.setting, spec.id) },
          disabled: spec.disabled === true,
          warn: spec.warn === true,
          badge: spec.badge,
          control: segmentedControl({
            id: spec.id,
            value: spec.value,
            options: spec.options,
            onChange: function (next) {
              setPendingAction(null)
              spec.onChange(next)
            },
            disabled: spec.disabled === true,
          }),
        })
      }

      function toggleRow(spec) {
        return settingRow({
          id: spec.id,
          setting: spec.setting,
          label: spec.label,
          hint: spec.hint,
          helpLabel: helpLabel,
          infoOpen: helpOpen === spec.setting,
          onToggleInfo: function () { toggleHelp(spec.setting) },
          changed: spec.changed === true,
          resetLabel: t('manager.resetOne'),
          onReset: function () { resetRowSetting(spec.setting, spec.id) },
          disabled: spec.disabled === true,
          warn: spec.warn === true,
          control: switchControl({
            id: spec.id,
            checked: spec.checked === true,
            onChange: function (next) {
              setPendingAction(null)
              spec.onChange(next)
            },
            disabled: spec.disabled === true,
          }),
        })
      }

      var placementOption = choiceRow({
        id: 'dqp-placement',
        setting: 'placement',
        label: t('manager.placement'),
        hint: t('manager.placementHint'),
        changed: changed.placement,
        value: placementNow,
        onChange: setPlacement,
        options: PLACEMENTS.map(function (item) {
          return { value: item.value, label: t(item.key) }
        }),
      })

      var clickOption = choiceRow({
        id: 'dqp-click',
        setting: 'click',
        label: t('manager.clickMode'),
        hint: t('manager.clickHint'),
        changed: changed.click,
        value: clickNow,
        onChange: setClickMode,
        options: CLICK_MODES.map(function (value) {
          return { value: value, label: t(value === 'send' ? 'manager.clickSend' : 'manager.clickInsert') }
        }),
      })

      var rowModeOption = choiceRow({
        id: 'dqp-rowmode',
        setting: 'rowMode',
        label: t('manager.rowMode'),
        badge: rowHidden
          ? h('span', { className: 'dqp-badge dqp-badge-row-hidden' }, t('manager.rowHiddenBadge'))
          : null,
        hint: rowHidden ? t('manager.rowModeHintOff') : t('manager.rowModeHint'),
        warn: rowHidden,
        changed: changed.rowMode,
        value: rowMode,
        onChange: setRowMode,
        options: ROW_MODES.map(function (value) {
          return {
            value: value,
            label: t(value === 'full' ? 'manager.rowModeFull'
              : value === 'group' ? 'manager.rowModeGroup'
                : value === 'pill' ? 'manager.rowModePill' : 'manager.rowModeHidden'),
          }
        }),
      })

      var borderOption = toggleRow({
        id: 'dqp-border',
        setting: 'border',
        label: t('manager.showBorder'),
        hint: t('manager.borderHint'),
        // A completely hidden row renders no buttons, so the border has no
        // visible effect there; the pill still has one, so only `hidden`.
        changed: changed.border,
        checked: borderNow === 'line',
        disabled: rowHidden,
        onChange: function (next) { setChipBorder(next ? 'line' : 'none') },
      })

      var densityOption = choiceRow({
        id: 'dqp-density',
        setting: 'density',
        label: t('manager.density'),
        hint: t('manager.densityHint'),
        changed: changed.density,
        value: densityNow,
        disabled: chipsInactive,
        onChange: setChipDensity,
        options: DENSITY_MODES.map(function (value) {
          return {
            value: value,
            label: t(value === 'compact' ? 'manager.densityCompact'
              : value === 'comfortable' ? 'manager.densityComfortable' : 'manager.densityStandard'),
          }
        }),
      })

      var contentOption = choiceRow({
        id: 'dqp-content',
        setting: 'content',
        label: t('manager.content'),
        hint: t('manager.contentHint'),
        changed: changed.content,
        value: contentNow,
        disabled: chipsInactive,
        onChange: setChipContent,
        options: CONTENT_MODES.map(function (value) {
          return {
            value: value,
            label: t(value === 'text' ? 'manager.contentText'
              : value === 'both' ? 'manager.contentBoth' : 'manager.contentIcon'),
          }
        }),
      })

      var maxCountOption = choiceRow({
        id: 'dqp-maxcount',
        setting: 'maxCount',
        label: t('manager.maxCount'),
        hint: t('manager.maxCountHint'),
        changed: changed.maxCount,
        value: maxCountNow,
        disabled: chipsInactive,
        onChange: setMaxCount,
        options: MAX_COUNT_MODES.map(function (value) {
          return { value: value, label: value === 'all' ? t('manager.maxCountAll') : value }
        }),
      })

      var overflowOption = choiceRow({
        id: 'dqp-overflow',
        setting: 'overflow',
        label: t('manager.overflow'),
        hint: t('manager.overflowHint'),
        changed: changed.overflow,
        value: overflowNow,
        disabled: chipsInactive,
        onChange: setOverflowMode,
        options: OVERFLOW_MODES.map(function (value) {
          return {
            value: value,
            label: t(value === 'wrap' ? 'manager.overflowWrap'
              : value === 'scroll' ? 'manager.overflowScroll' : 'manager.overflowShed'),
          }
        }),
      })

      var collapseEntryOption = toggleRow({
        id: 'dqp-collapseentry',
        setting: 'collapse',
        label: t('manager.showCollapseEntry'),
        hint: t('manager.collapseEntryHint'),
        changed: changed.collapse,
        checked: collapseEntryNow === 'show',
        disabled: chipsInactive,
        onChange: function (next) { setCollapseEntry(next ? 'show' : 'hide') },
      })

      var manageOption = toggleRow({
        id: 'dqp-manage',
        setting: 'manage',
        label: t('manager.showManageEntry'),
        hint: t('manager.manageHint'),
        // `text` is the legacy default for the same gear icon, so the toggle
        // reads the rendered state and writes only `icon` or `hidden`.
        changed: changed.manage,
        checked: manageNow !== 'hidden',
        disabled: rowMode === 'hidden',
        onChange: function (next) { setManageEntry(next ? 'icon' : 'hidden') },
      })

      var autoHideOption = toggleRow({
        id: 'dqp-autohide',
        setting: 'autoHide',
        label: t('manager.autoFold'),
        hint: t('manager.autoHideHint'),
        changed: changed.autoHide,
        checked: autoHideNow === 'fold',
        disabled: rowMode === 'hidden',
        onChange: function (next) { setAutoHide(next ? 'fold' : 'keep') },
      })

      // Per-project effective mode: only meaningful while a project is active.
      // Its fallback note stays visible (hintAlways); it is not one of the
      // eleven display settings and has no reset-to-default affordance.
      var projectModeOption = projectAvailable ? choiceRow({
        id: 'dqp-project-mode',
        setting: 'projectMode',
        label: t('manager.projectMode'),
        hint: t('manager.projectModeHint') +
          (projectMode === 'project' && projectPhrases.length === 0
            ? ' ' + t('manager.projectModeFallback')
            : ''),
        hintAlways: true,
        changed: false,
        value: projectMode,
        onChange: changeProjectMode,
        options: [
          { value: 'merge', label: t('manager.projectModeMerge') },
          { value: 'project', label: t('manager.projectModeProject') },
        ],
      }) : null

      var moreOptions = [manageOption, collapseEntryOption, maxCountOption, overflowOption]
      var moreSummary = [
        t('manager.moreEntry') + ' ' + (manageNow === 'hidden' ? t('manager.collapseEntryHide') : t('manager.collapseEntryShow')),
        t('manager.moreFold') + ' ' + (collapseEntryNow === 'hide' ? t('manager.collapseEntryHide') : t('manager.collapseEntryShow')),
        t('manager.moreMax') + ' ' + (maxCountNow === 'all' ? t('manager.maxCountAll') : maxCountNow),
        t('manager.moreOverflow') + ' ' + t(overflowNow === 'wrap'
          ? 'manager.overflowWrap'
          : overflowNow === 'scroll' ? 'manager.overflowScroll' : 'manager.overflowShed'),
      ].join(' · ')

      /* ---------------- live row preview ---------------- *
       * Same merge order, filters and chip vocabulary as the dock, rendered
       * read-only so every choice above shows its effect at once. Width
       * shedding stays in the real dock; here CSS wraps, scrolls or clips. */
      var previewEntries = resolveScope(projectPhrases, globalPhrases, projectMode)
      previewEntries = limitByPinned(
        previewEntries,
        maxCountNow === 'all' ? null : Math.max(0, Number(maxCountNow) || 0),
        function (entry) { return entry.phrase.pinned === true },
      )
      // The preview is a glance, not a second dock: cap the rendered chips and
      // report the rest, so a hundred phrases never rebuild on every keystroke.
      var previewMoreCount = 0
      if (previewEntries.length > 6) {
        previewMoreCount = previewEntries.length - 6
        previewEntries = previewEntries.slice(0, 6)
      }

      function previewChip(phrase, index, groupMode) {
        var mark = phraseMark(phrase)
        var caption = phraseCaption(phrase)
        var showMark = mark !== null && contentNow !== 'text'
        var showLabel = contentNow !== 'icon' || mark === null
        var className = 'dqp-chip'
        if (showMark && showLabel) className += ' dqp-chip-both'
        if (showMark && !showLabel && !groupMode) className += ' dqp-chip-icon'
        if (groupMode) {
          className += ' dqp-seg'
          if (showMark && !showLabel) className += ' dqp-seg-icon'
        }
        return h('span', {
          key: phrase.id + ':' + index,
          className: className,
          title: phrase.text,
        },
          showMark ? h('span', { key: 'mark', className: 'dqp-chip-mark' }, mark) : null,
          showLabel ? h('span', { key: 'label', className: 'dqp-chip-label' }, caption) : null)
      }

      var placementSpec = PLACEMENTS.filter(function (item) {
        return item.value === placementNow
      })[0] || PLACEMENTS[0]
      // The preview folds for typing through the same rule as the real dock;
      // the switch stands in for a draft that has content.
      var previewRowMode = rowMode
      if (previewTyping && autoHideNow === 'fold' && rowMode !== 'hidden') previewRowMode = 'pill'
      var previewRowClass = 'dqp-dock dqp-preview-row dqp-density-' + densityNow
      // The tool-row placement is the compact variant; mirror it so density
      // and chip sizes in the preview match what the composer will show.
      if (placementSpec.compact) previewRowClass += ' dqp-dock-tool'
      if (borderNow === 'none') previewRowClass += ' dqp-flat'
      if (previewRowMode === 'group') previewRowClass += ' dqp-overflow-scroll'
      else if (overflowNow === 'wrap') previewRowClass += ' dqp-overflow-wrap'
      else if (overflowNow === 'scroll') previewRowClass += ' dqp-overflow-scroll'

      var previewRowNode = null
      if (previewRowMode === 'pill') {
        previewRowNode = h('div', { className: previewRowClass },
          h('span', { className: 'dqp-chip dqp-chip-icon dqp-pill' }, dockIcon('expand')))
      } else if (previewRowMode !== 'hidden') {
        var previewGroup = previewRowMode === 'group'
        var previewSegments = previewEntries.map(function (entry, index) {
          return previewChip(entry.phrase, index, previewGroup)
        })
        if (previewMoreCount > 0) {
          previewSegments.push(h('span', { key: 'more', className: 'dqp-preview-more' }, '+' + previewMoreCount))
        }
        var previewCollapse = collapseEntryNow === 'show'
          ? h('span', { key: 'collapse', className: 'dqp-chip dqp-chip-icon dqp-chip-collapse' }, dockIcon('collapse'))
          : null
        var previewManage = manageNow !== 'hidden'
          ? h('span', { key: 'manage', className: 'dqp-chip dqp-chip-manage dqp-chip-icon' }, dockIcon('manage'))
          : null
        var previewChildren = previewSegments
          .concat(previewCollapse ? [previewCollapse] : [])
          .concat(previewManage ? [previewManage] : [])
        previewRowNode = h('div', { className: previewRowClass },
          previewGroup ? h('div', { className: 'dqp-group' }, previewChildren) : previewChildren)
      }

      // A skeletal composer gives placement a referent: above/below sit on
      // the input card, while tool-right lives in the toolbar row. It is
      // decorative and never steals clicks from the real controls.
      var mockInput = h('div', { className: 'dqp-mock-input', 'aria-hidden': true },
        h('span', { className: 'dqp-mock-line' }),
        h('span', { className: 'dqp-mock-caret' }))
      var mockToolbar = placementNow === 'tool-right' && previewRowNode !== null
        ? h('div', { className: 'dqp-mock-tools' },
            h('span', { className: 'dqp-mock-spacer', 'aria-hidden': true }),
            h('div', { className: 'dqp-mock-row' }, previewRowNode))
        : h('div', { className: 'dqp-mock-tools', 'aria-hidden': true },
            h('span', { className: 'dqp-mock-dot' }),
            h('span', { className: 'dqp-mock-dot' }),
            h('span', { className: 'dqp-mock-dot' }))
      var mockComposer = h('div', { className: 'dqp-mock' + (previewTyping ? ' dqp-mock-typing' : '') },
        h('div', { className: 'dqp-mock-card' }, mockInput, mockToolbar))
      var previewStage = placementNow === 'tool-right'
        ? mockComposer
        : h('div', { className: 'dqp-mock-stack' },
            placementNow === 'input-dock' && previewRowNode !== null
              ? h('div', { className: 'dqp-mock-row' }, previewRowNode)
              : null,
            mockComposer,
            placementNow === 'composer-dock' && previewRowNode !== null
              ? h('div', { className: 'dqp-mock-row' }, previewRowNode)
              : null)
      var previewNode = h('div', { className: 'dqp-preview-stage' }, previewStage)

      var placementLabel = t(placementSpec.key)
      var previewModeLabel = t(previewRowMode === 'full' ? 'manager.rowModeFull'
        : previewRowMode === 'group' ? 'manager.rowModeGroup'
          : previewRowMode === 'pill' ? 'manager.rowModePill' : 'manager.rowModeHidden')
      var projectModeLabel = projectMode === 'project' ? t('manager.projectModeProject') : t('manager.projectModeMerge')

      var tabNode = h('div', {
        className: 'dqp-tabs',
        role: 'tablist',
        'aria-label': t('manager.tabsLabel'),
        'data-tab': tab,
      },
        h('span', { className: 'dqp-tab-thumb', 'aria-hidden': true }),
        h('button', {
          id: 'dqp-tab-phrases',
          type: 'button',
          role: 'tab',
          className: 'dqp-tab',
          'aria-selected': tab === 'phrases',
          'aria-controls': 'dqp-panel-phrases',
          tabIndex: tab === 'phrases' ? 0 : -1,
          onClick: function () { switchTab('phrases') },
          onKeyDown: function (event) { onTabKeyDown(event, 'phrases') },
        }, t('manager.tabPhrases')),
        h('button', {
          id: 'dqp-tab-settings',
          type: 'button',
          role: 'tab',
          className: 'dqp-tab',
          'aria-selected': tab === 'settings',
          'aria-controls': 'dqp-panel-settings',
          tabIndex: tab === 'settings' ? 0 : -1,
          onClick: function () { switchTab('settings') },
          onKeyDown: function (event) { onTabKeyDown(event, 'settings') },
        }, t('manager.tabSettings')),
      )

      var previewToggle = h('button', {
        type: 'button',
        role: 'switch',
        className: 'dqp-preview-sim',
        'aria-checked': previewTyping,
        title: t('manager.previewNote'),
        onClick: function () { setPreviewTyping(!previewTyping) },
      },
        h('span', { className: 'dqp-preview-sim-label' }, t('manager.previewSimulate')),
        h('span', {
          className: 'dqp-switch dqp-switch-sm',
          'aria-hidden': true,
          'aria-checked': previewTyping,
        }, h('span', { className: 'dqp-switch-thumb' })),
      )

      var previewCard = h('section', {
        className: 'dqp-preview-card',
        'aria-label': t('manager.previewTitle'),
        title: t('manager.previewNote'),
      },
        h('div', { className: 'dqp-preview-head' },
          h('span', { className: 'dqp-preview-title' }, t('manager.previewTitle')),
          h('span', { className: 'dqp-preview-mode' }, placementLabel + ' · ' + previewModeLabel +
            (projectAvailable ? ' · ' + projectModeLabel : '')),
          previewToggle,
        ),
        previewNode,
        rowMode === 'hidden'
          ? h('div', { className: 'dqp-preview-off' },
              eyeIcon(true),
              h('span', null, t('manager.previewHidden')))
          : null,
        (previewRowMode === 'full' || previewRowMode === 'group') && previewEntries.length === 0
          ? h('p', { className: 'dqp-preview-empty' }, t('manager.previewEmpty'))
          : null,
      )

      var settingsBar = changedCount > 0
        ? h('div', { className: 'dqp-settings-bar' },
            h('span', { className: 'dqp-settings-changed' },
              t('manager.changedCount').replace('{n}', String(changedCount))),
            h('button', {
              type: 'button',
              className: 'dqp-linkbtn' + (pendingAction === 'settings' ? ' dqp-linkbtn-warn' : ''),
              onClick: handleResetSettings,
            }, pendingAction === 'settings' ? t('manager.resetSettingsConfirm') : t('manager.resetSettings')),
          )
        : null

      var phrasePanel = h('div', {
        className: 'dqp-panel',
        id: 'dqp-panel-phrases',
        role: 'tabpanel',
        'aria-labelledby': 'dqp-tab-phrases',
        hidden: tab !== 'phrases',
      }, h('div', { className: 'dqp-section' },
        h('div', { className: 'dqp-scope' },
          h('div', {
            className: 'dqp-scope-tabs',
            role: 'tablist',
            'aria-label': t('manager.scope'),
          },
            h('button', {
              id: 'dqp-scope-global',
              type: 'button',
              role: 'tab',
              className: 'dqp-scope-tab' + (effectiveScope === 'global' ? ' dqp-scope-tab-on' : ''),
              'aria-selected': effectiveScope === 'global',
              onClick: function () { switchScope('global') },
            }, t('manager.scopeGlobal')),
            h('button', {
              id: 'dqp-scope-project',
              type: 'button',
              role: 'tab',
              className: 'dqp-scope-tab' + (effectiveScope === 'project' ? ' dqp-scope-tab-on' : ''),
              'aria-selected': effectiveScope === 'project',
              disabled: !projectAvailable,
              title: projectAvailable
                ? t('manager.scopeProjectName').replace('{name}', projectName)
                : t('manager.scopeHint'),
              onClick: function () { switchScope('project') },
            }, t('manager.scopeProject')),
          ),
          h('label', {
            className: 'dqp-scope-label',
            id: 'dqp-scope-label',
            htmlFor: 'dqp-scope-project',
            title: projectAvailable ? liveProject.key : t('manager.scopeHint'),
          }, projectAvailable
            ? t('manager.scopeProjectName').replace('{name}', projectName)
            : t('manager.scopeHint')),
        ),
        projectModeOption !== null
          ? h('div', { className: 'dqp-mode-card' }, projectModeOption)
          : null,
        h('div', { className: 'dqp-section-head' },
          h('div', { className: 'dqp-section-label' },
            h('h3', { className: 'dqp-section-title' }, t('manager.phrases')),
            h('span', { className: 'dqp-badge' }, t('manager.count').replace('{n}', String(phrases.length))),
          ),
          // The empty state owns the call to action when there is nothing
          // to list; two identical primary buttons would just compete.
          rows.length > 0 ? h('button', {
            type: 'button',
            className: 'dqp-btn dqp-btn-primary',
            onClick: handleAdd,
          }, '+ ' + t('manager.add')) : null,
        ),
        h('div', { className: 'dqp-list' },
          rows.length > 0
            ? rows
            : h('div', { className: 'dqp-empty' },
                h('span', { className: 'dqp-empty-glyph', 'aria-hidden': true }, emptyGlyph()),
                h('p', { className: 'dqp-empty-text' }, t('manager.empty')),
                h('button', {
                  type: 'button',
                  className: 'dqp-btn dqp-btn-primary',
                  onClick: handleAdd,
                }, '+ ' + t('manager.add'))),
          h('div', { className: 'dqp-list-foot' },
            h('span', { className: 'dqp-list-foot-label' }, t('manager.maintenance')),
            effectiveScope === 'global' ? h('button', {
              type: 'button',
              className: 'dqp-linkbtn' + (pendingAction === 'phrases' ? ' dqp-linkbtn-warn' : ''),
              onClick: handleReset,
            }, pendingAction === 'phrases' ? t('manager.resetConfirm') : t('manager.reset')) : null,
            h('button', {
              type: 'button',
              className: 'dqp-linkbtn' + (pendingAction === 'clear' ? ' dqp-linkbtn-warn' : ''),
              disabled: phrases.length === 0,
              onClick: handleClear,
            }, pendingAction === 'clear' ? t('manager.clearConfirm') : t('manager.clear')),
          ),
        ),
        status !== null
          ? h('p', { className: 'dqp-status', role: 'status', 'aria-live': 'polite' }, status)
          : null,
        saveError
          ? h('p', { className: 'dqp-error', role: 'alert' }, t('manager.saveFailed'))
          : null,
      ))

      var settingsPanel = h('div', {
        className: 'dqp-panel',
        id: 'dqp-panel-settings',
        role: 'tabpanel',
        'aria-labelledby': 'dqp-tab-settings',
        hidden: tab !== 'settings',
      },
        chipsInactive
          ? h('div', { className: 'dqp-notice', role: 'status' },
              h('span', { className: 'dqp-notice-text' }, t('manager.inactiveNotice')),
              h('button', {
                type: 'button',
                className: 'dqp-notice-action',
                onClick: function () { setRowMode('full') },
              }, t('manager.inactiveAction')))
          : null,
        settingsBar,
        h('div', { className: 'dqp-settings-card' },
          h('section', { className: 'dqp-block', 'aria-labelledby': 'dqp-block-display' },
            h('h3', { className: 'dqp-block-title', id: 'dqp-block-display' }, t('manager.groupDisplay')),
            placementOption,
            rowModeOption,
            densityOption,
            contentOption,
            borderOption,
          ),
          h('section', { className: 'dqp-block', 'aria-labelledby': 'dqp-block-interaction' },
            h('h3', { className: 'dqp-block-title', id: 'dqp-block-interaction' }, t('manager.groupCapacity')),
            clickOption,
            autoHideOption,
          ),
          h('section', { className: 'dqp-block dqp-block-more' },
            h('button', {
              type: 'button',
              className: 'dqp-more-toggle',
              'aria-expanded': moreOpen,
              'aria-controls': 'dqp-more-body',
              onClick: function () { setMoreOpen(!moreOpen) },
            },
              h('span', { className: 'dqp-chevron' + (moreOpen ? ' dqp-chevron-on' : ''), 'aria-hidden': true }),
              h('span', { className: 'dqp-more-title' }, t('manager.more')),
              h('span', { className: 'dqp-more-summary' }, moreSummary),
            ),
            // Kept mounted and hidden: the collapsed summary still owns its
            // fields, so ids and explanations survive the disclosure.
            h('div', { id: 'dqp-more-body', className: 'dqp-more-body', hidden: !moreOpen }, moreOptions),
          ),
        ),
      )

      return h('div', { className: 'dqp-page' },
        // Dock styles come first so the manager rules below can override them
        // (the live preview borrows the dock's chip vocabulary verbatim).
        h('style', { key: 'dock-css' }, DOCK_CSS),
        h('style', { key: 'manager-css', 'data-dqp-style': 'manager' }, MANAGER_CSS),
        h('div', { className: 'dqp-inner' },
          h('div', { className: 'dqp-head' },
            h('div', { className: 'dqp-head-text' },
              h('h2', { className: 'dqp-title' }, t('section.title')),
              h('p', { className: 'dqp-desc' }, t('section.description')),
            ),
          ),
          // Tabs and the live preview travel together at the top of the
          // scroll area; the preview is only there while inspecting settings.
          h('div', { className: 'dqp-sticky' }, tabNode, tab === 'settings' ? previewCard : null),
          phrasePanel,
          settingsPanel,
          h('p', { className: 'dqp-foot' }, t('manager.savedHint')),
          h('p', { className: 'dqp-star' }, t('manager.starHint'),
            h('a', {
              className: 'dqp-star-link',
              href: 'https://github.com/pengtang1024/dsh-quick-phrases',
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            h('span', { className: 'dqp-star-glyph', 'aria-hidden': true }, '\u2605'),
            t('manager.starLink')),
          ),
        ),
      )
    }

    /* ------------------------------------------------------------------ *
     * Settings navigation glyph (optional; the page works without it)
     * ------------------------------------------------------------------ */

    function SectionIcon(props) {
      var size = typeof props.size === 'number' ? props.size : 18
      var color = props.active
        ? 'var(--dsw-alias-brand-primary,#4c6fff)'
        : 'var(--dsw-alias-label-secondary,#b9b9b9)'
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('rect', { x: 3, y: 5, width: 18, height: 15, rx: 4, stroke: color, strokeWidth: 1.6 }),
      h('path', { d: 'M7 11h7M7 15h4', stroke: color, strokeWidth: 1.6, strokeLinecap: 'round' }),
      h('path', { d: 'M16.5 14.5v4M14.5 16.5h4', stroke: color, strokeWidth: 1.6, strokeLinecap: 'round' }),
      )
    }

    /* ------------------------------------------------------------------ *
     * Plugin body
     * ------------------------------------------------------------------ */

    return {
      inject: ['slots', 'locale'],
      apply: function apply(ctx) {
        ctx.effect(function () {
          return ctx.locale.register(NS, DICTS)
        })

        // Seed unset keys from the Host row config once per activation. A
        // failure (older host, no bridge, offline) is silent: built-in
        // defaults and local Settings keep working unchanged.
        ctx.effect(function () {
          var stopped = false
          loadHostDefaults().then(function (config) {
            if (!stopped && config !== null) applyHostDefaults(config)
          })
          return function () { stopped = true }
        })

        function openManager() {
          var rows = typeof ctx.slots.entries === 'function' ? ctx.slots.entries('sidebar.settings') : []
          for (var i = 0; i < rows.length; i += 1) {
            var row = rows[i]
            if (row === null || row === undefined || row.store === null || row.store === undefined) continue
            if (typeof row.store.create !== 'function') continue
            var handle = row.store.create()
            if (handle !== null && handle !== undefined && handle.actions !== null && handle.actions !== undefined &&
              typeof handle.actions.openSection === 'function') {
              handle.actions.openSection(SECTION_ID)
              return true
            }
          }
          return false
        }

        PLACEMENTS.forEach(function (spec) {
          ctx.slots.inject(spec.slot, function () {
            return ctx.slots.register({
              name: spec.slot,
              id: SECTION_ID + '-' + spec.tag,
              order: spec.order,
              locale: NS,
              inject: function () { return { openManager: openManager } },
            }, makeChips(spec))
          })
        })

        ctx.slots.inject('settings.section', function () {
          return ctx.slots.register({
            name: 'settings.section',
            id: SECTION_ID,
            order: SECTION_ORDER,
            locale: NS,
            label: function () { return ctx.locale.bind(NS)('section.title') },
          }, ManagerPage)
        })

        ctx.slots.inject('settings.section.icon', function () {
          return ctx.slots.register({
            name: 'settings.section.icon',
            id: SECTION_ID,
          }, SectionIcon)
        })
      },
    }
  },
})
