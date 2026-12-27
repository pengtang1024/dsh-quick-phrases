# Quick phrases

> Quick phrases by the composer: the display label is separate from the text that gets sent, and a click fills the composer or sends it right away.

## Table of contents

- [What it does](#what-it-does)
- [Where the row lives](#where-the-row-lives)
- [Folding and hiding](#folding-and-hiding)
- [Managing phrases](#managing-phrases)
- [Opening it from the composer](#opening-it-from-the-composer)
- [Styling](#styling)
- [Boundaries](#boundaries)
- [More](#more)

## What it does

Adds a row of phrase buttons (`继续`, `提交`, `推送`, `发版` …) next to the composer.

- **Label** — the button shows the phrase's short display name.
- **Text** — clicking sends the phrase's full text right away.
- The two are edited separately, so a button can stay short while the message it sends is a full sentence.

**The click behaviour is configurable** (default: send right away):

- **Send right away (default)**: one click sends the phrase while the composer is empty and holds no attachments.
- **Fill the composer**: only writes the text into the draft; sending stays your call.

In both modes, if the composer already holds text you were writing or attachments, a click never replaces it — the phrase is inserted at the caret instead.

## Where the row lives

The row can be moved at any time from the settings page; the switch applies immediately:

| Position | Slot | Notes |
| --- | --- | --- |
| Below the composer (default) | `conversation.composer.dock` | A row arranged with the host dock under the input card; the roomiest, best for many phrases. |
| Above the composer | `conversation.input.dock` | A full row above the input card. Its width and centering follow the host dock-card geometry (`--dsh-composer-card-max-width` / `--dsh-composer-side-clearance` / `--dsh-composer-dock-inset`), so it lines up with the card's inner edges; it is also ordered above the queue strip and todo panel so it never splits them from the card. |
| Right of the tool row | `conversation.input.right` | Inside the composer's tool row (`+`, access, model picker), for when the chips should sit next to the caret; space is tight, and how overflow is handled is decided by "Overflow". |

All three rows stay registered, but only the selected one renders — switching is a re-render, not a page reload.

## Folding and hiding

The row should never get in the way of typing, so it can fold on demand and its resting shape is a setting:

- **Fold by hand**: click `收起 ▾` at the end of the row and it collapses into a small `▸ 快捷短语` pill; click the pill to expand it temporarily, and 「收起」 to fold it again.
- **Fold automatically** (default): with the "Fold while typing" switch on, the row collapses into the pill as soon as the composer holds text or attachments, and expands again once the draft is cleared.
- **Keep it visible**: pick this to keep the full row instead.

Clicking a phrase after expanding the pill behaves exactly as before: when the composer already has content the text is inserted at the caret instead of replacing it.

The **Phrase row** setting in the Display & behavior tab is a set of four-way segmented options covering four resting shapes:

- **Show the full row**: the whole row stays, and the fold chip still folds it temporarily;
- **Button group**: the phrases become one tight segmented control with no gaps between them, each still individually clickable; it saves space yet shows more than the pill. The fold chip and the gear-shaped manage entry sit in that same segment row, with width fitting deciding whether each appears (the fold chip is dropped first, then the manage entry), and the manage entry still follows the Show manage entry switch;
- **Fold into a pill**: only the small pill remains next to the composer; click it to expand;
- **Hide completely**: the row leaves the UI entirely — **not even the pill stays**, nothing at all is rendered.
  - The only way back is Settings → Quick phrases, where you pick another shape under "Phrase row" (choosing "Hide completely" marks that control "Row hidden").
  - Choosing "Show the full row" or "Button group" there also clears any leftover folded state.

The four shapes are derived in this order: **hide completely → fold into a pill → button group → show the full row** — as long as hiding or folding is on, it wins over the button group.

The `收起 ▾` chip is equivalent to picking "Fold into a pill". Within the segmented options, the button-group shape has its own key, `dsh.quick-phrases.rowstyle.v1` (`row` / `group`, default `row`): picking "Button group" writes `group` and clears `dsh.quick-phrases.hidden.v1` and `dsh.quick-phrases.collapsed.v1`; picking "Show the full row" or "Fold into a pill" writes it back to `row`; "Hide completely" writes only `hidden='1'`, keeping the existing `rowstyle` and `collapsed`, and restoring visibility follows `rowModeOf`'s hidden-first rule.

> **Tip · Storage-key compatibility**: older versions only used the `hidden` and `collapsed` keys and they mean the same as before; `rowstyle.v1` is a new third key that only becomes `group` once you have picked "Button group".

### Automatic shedding on narrow screens

When the window or container gets narrow, the row sheds its controls **one by one by actual available width**:

- the default "Shed from the end" needs no extra setup, and there is no fixed pixel breakpoint; switch "Overflow" to "Wrap" or "Scroll horizontally" in Settings to hold the phrases another way (in the button-group shape, "Wrap" behaves like "Scroll horizontally");
- the fit is computed from the real width, so short and long captions both degrade correctly.

1. The **Fold** chip at the end goes first (least important);
2. then the **Manage** entry;
3. then phrase chips are dropped **from the end backwards** — earlier phrases stay longest.

At extreme narrowness **only the first usable phrase remains**; the row never empties, and with no phrases at all the fold and manage entries stay reachable. Widen the window and the controls come back under the same rules.

Even when the Fold chip is shed on a narrow screen, the row can still be folded:

- a draft folds it into a pill under the default "Fold automatically";
- or you can pick "Fold into a pill" from the "Phrase row" segmented options in Settings.

When the Manage entry is shed, Settings → Quick phrases still opens the manager. The four-way segmented options, automatic folding and single-phrase hiding are all unchanged.

A single phrase can be hidden with the **eye** toggle on its card in the manager: the chip disappears from the row while the card stays in the manager marked "Hidden"; click again to bring it back. Each card also has an **Always show** (pin) toggle: a selected phrase is not hidden by "Maximum visible" or narrow-screen shedding, and its card is marked "Always shown"; Always show and Hide are mutually exclusive — turning one on turns the other off.

## Managing phrases

Open **Settings → Quick phrases**. At the top are two sticky tabs: **Phrases** (default) and **Display & behavior**. The Phrases tab holds the phrase panel (Global / Project segmented tabs, current project mode, phrase list and maintenance strip), with the same functions and operations; in the Display & behavior tab, the sticky area holds the tab bar and the **Row preview** card, followed by the compact settings list. The footer keeps only the auto-save note and the star row.

The eleven behaviour options sit in compact single-line rows, split into three groups:

- **Display & shape** (5): Position, Phrase row, Chip density, Chip content and Show border;
- **Interaction & behaviour** (2): On click and Fold while typing;
- **More settings** (4): Show manage entry, Show collapse button, Maximum visible and Overflow. This group starts collapsed and never opens automatically when values change; when collapsed, its header always shows a summary of the current values (Entry / Fold / Max / Overflow); clicking it expands the group and its fields stay mounted.

Each row shows the label and an ⓘ button on the left, the control on the right; explanations are collapsed by default and the ⓘ button expands them in place (only one open at a time, closed when switching tabs, keyboard accessible). Multi-state options stay segmented buttons (`role=group`, each option a `button` with `aria-pressed`); **Show border**, **Fold while typing**, **Show manage entry** and **Show collapse button** are switches (`role=switch` + `aria-checked`). The old “Advanced settings” terminology and the “N customised” count no longer appear. Only when at least one option is changed does the top of the settings list show “N changed” with **Reset all settings** (two-step confirmation; resets the eleven settings only, leaving phrases and each project's mode untouched); when a single option differs from its effective default (Host Config if present, otherwise the built-in default), its row shows a dot and a “Reset” button that resets only that option (for “Phrase row” it also resets the three related keys). There are still eleven settings, and the storage keys, values and defaults are unchanged.

The **row preview** is pinned at the top of the Display & behavior tab above a mock composer, and labels the row “position · shape” (with a current project it also labels the mode, “Merge / Project first”): all four shapes (show the full row, button group, fold into a pill, hide completely) are reflected; phrases are taken according to the current project mode (default Merge: project first, global after; Project first: only project phrases, falling back to global when the project list is empty; identical phrases across the two levels are merged the same way), then truncated by “Maximum visible” (always-shown phrases are always kept). The preview header includes the **Simulate typing** switch, which simulates a draft in the composer: when it is on, “Fold while typing” is on and the row is not hidden, the preview row folds into the pill under the same rules as the real row; the card and the switch carry the tooltip “Illustrative preview; real layout fits the composer width.” It is read-only and does not do width-based shedding (the real row beside the composer handles that) — when space runs out, CSS wraps, scrolls or clips according to “Overflow”.

When “Phrase row” is “Fold into a pill” or “Hide completely”, the notice appears at the top of the settings list inside the Display & behavior tab (before the settings bar and card), explains that some button details have no effect and offers a one-click “Back to full row”; the sticky preview card simply keeps showing that shape.

> **Tip · Small-screen design polish**: on narrow screens (≤560px) the manager only refines layout — field labels sit above their controls, segmented options fill the row and split it evenly (36px touch height each), switches grow, ⓘ explanations still expand on demand with their full text, touch targets grow (textarea 44px), section buttons share a row, margins tighten and long text wraps anywhere; the field captions (“Display name”, “Sent text”) and the icon-slot button on phrase cards stay visible; **no element is removed and no behaviour changes** (a different mechanism from the row's width-based shedding above).

### Global and project

Phrases have two levels, **Global** and the **current project**, switched by the segmented tabs at the top of the phrase panel:

- **Global**: shown in every session; the two defaults `继续` / `发版` are global, and **Restore default phrases** only restores the two built-ins here.
- **Project**: shown only in the current project; the project name appears next to the tabs (the workspace title, or the folder name when there is none), and project phrases are saved separately per project path.
- **Project mode**: the **Current project mode** control in the phrase panel offers “Merge” (default: project phrases first, global phrases after) or “Project first” (only project phrases; when the project list is empty it falls back to global phrases). The setting is saved per project path and applies to the current project only; when unset, Merge is the default. When the project list is empty and “Project first” is selected, the panel notes that the row currently falls back to global phrases.
- Manage, add, delete, hide, Always show, icon and drag / ↑ / ↓ reorder all act on the selected level only; **Clear phrases** clears only the current level, and the project tab has no **Restore default phrases** button.
- **Copy / Move**: each phrase card offers copy and move buttons. Copy appends a new-id duplicate at the other level (the source phrase stays); Move removes the phrase from the source level and appends it to the target level. The target level is the current project or Global; when no current project is detected, the copy / move to project buttons are disabled. Copying / moving keeps the display name, sent text, icon, hidden and always-shown state; if the target level already has the same id, it gets a new id.
- **Always show**: each phrase can be set to always show. Always-shown phrases are not cut by “Maximum visible” and are not dropped when a narrow screen sheds from the end; they are mutually exclusive with Hidden. Folding the whole row or hiding it completely still follows the “Phrase row” setting.
- The row shows the result according to the current project mode: by default **Merge** (current project phrases first, global phrases after; a global phrase with the same display name, sent text and icon as a project phrase is folded into it and shown once, keeping the project entry, and hidden or empty-text copies never take part in merging); with “Project first” it shows only project phrases, falling back to global phrases when the project list is empty. Within a level the list order applies; the result then goes through the existing hide, maximum-visible, width-fit and auto-fold rules.
- When no current project is detected (or the page is opened from an entry without a project), the project tab is disabled with a hint and only Global is available.

**Behaviour options** (applied on selection, no restart needed). Values, default and effect of all eleven:

| Option | Values | Default | Effect |
| --- | --- | --- | --- |
| Position | Below the composer / Above the composer / Composer tool row | Below the composer | Chooses which composer slot holds the row; the row moves immediately. See "Where the row lives" above for each slot. |
| On click | Send right away / Fill the composer | Send right away | "Send right away" fires the phrase with one click while the composer is empty and has no attachments; "Fill the composer" only writes it into the draft. In both modes, existing text or attachments are preserved and the phrase is inserted at the caret. |
| Phrase row | Show the full row / Button group / Fold into a pill / Hide completely | Show the full row | Controls the resting shape: "Button group" joins the phrases into one gapless segmented control that is still clickable per phrase, and the fold chip plus the gear manage entry live in that same segment row, with width fitting deciding whether each appears (the fold chip is dropped first, then the manage entry) while the manage entry also follows the Show manage entry switch; "Fold into a pill" leaves one expandable pill; "Hide completely" renders nothing, not even the pill, and only this page can bring it back. Picking "Show the full row" or "Button group" also clears the folded state, and "Button group" clears hiding too. See "Folding and hiding" above. |
| Show border | Bordered / Borderless | Bordered | Switch (on = bordered, off = borderless). Whether the phrase chips, the manage gear, the fold chip, the collapsed pill and the settings-page chip preview carry a stroke. "Borderless" removes the stroke and falls back to the background colour; in the button-group shape the segments are then separated by a 1px inset thin divider; the keyboard focus ring is unaffected. The option is orthogonal to the row shape: the full row, button group and pill each support bordered and borderless independently, and "Hide completely" renders no buttons at all, so it has no visible effect there. |
| Show manage entry | Gear icon / Hidden | Gear icon | Switch (on = gear icon, off = hidden). The "Manage" entry at the end of the row. The default writes no `manage.v1` key (the Host default is `text`); a historical stored `text` or `icon` both render the same gear and appear switched on, new choices write `icon` when on and `hidden` when off, and resetting returns to the default. When off, no manage button is rendered, while the phrase row keeps working and this page stays reachable. |
| Fold while typing | Fold automatically / Keep it visible | Fold automatically | Switch (on = fold automatically, off = keep it visible). Whether the row folds into the pill while a draft or attachments exist. Automatic folding expands again once the draft is cleared; "Keep it visible" keeps the full row. |
| Chip density | Standard / Compact / Comfortable | Standard | Adjusts the height, padding and max width of all phrase chips together; the composer tool row steps down one level automatically. It also feeds the width estimate, while narrow-screen shedding still uses the real width. |
| Chip content | Text only / Icon first / Icon + text | Icon first | "Icon first" shows only the icon when the phrase has one and falls back to the label otherwise; "Icon + text" shows both side by side; "Text only" always shows the label. |
| Maximum visible | All / 3 / 5 / 8 / 12 | All | Caps how many phrases appear in one row; the rest stay in the list but are not rendered. Always-shown phrases are always kept and take up slots; the remaining phrases fill the limit in order. It stacks with the overflow mode. |
| Overflow | Shed from the end / Wrap / Scroll horizontally | Shed from the end | By default, chips are dropped from the end by real width; "Wrap" keeps them all and lays them out over several lines; "Scroll horizontally" keeps them all on one line that scrolls sideways. In the button-group shape the row cannot split, so "Wrap" behaves like "Scroll horizontally" (the stored setting is unchanged). In the tool row, "Wrap" may grow the height while scrolling stays on one line. |
| Show collapse button | Show / Hide | Show | Switch (on = show, off = hide). Whether the collapse chip at the end of the row takes part in rendering and width fitting; once hidden, automatic folding when the composer has text still works. |

**Phrase panel** (one row per phrase, sharing a single panel with hairline dividers):

- **Drag to reorder**: grab the handle on the left and drop the card where it belongs; the **↑ / ↓** buttons move it one step at a time. The list order is the left-to-right order in the row.
- **Display name**: the name input carries a persistent “Display name” caption on its left; its value is the button caption and is edited in place (e.g. `提交`).
- **Icon** (set per phrase, not one of the eleven global options): to the left of the name input is the icon-slot button — it reads “+ Icon” when empty and shows the icon plus “Icon” once chosen; clicking it opens the picker with 30 curated icons grouped by workflow stage (Flow: Continue, Stop, Done, Handoff, Rollback; Ship: Release, Deploy, Publish, Hotfix; Version: Branch, Commit, Push, Pull, Merge; Develop: Fix, Test, Refactor, Build, Docs, Terminal, Code, Config, Search; Collaborate: To-do, Review, Discuss; Operate: Server, Database, Security, Alert), each with a localized name; or a single emoji (its first grapheme, so multi-codepoint emoji like ❤️, 🇨🇳, 👍🏽 and 👨‍👩‍👧‍👦 stay whole); leave it empty for no icon. The 14 retired icons (`bolt`, `rocket`, `sparkle`, `flag`, `braces`, `brackets`, `cloud`, `chip`, `file-code`, `folder`, `key`, `lock`, `link`, `git`) are no longer offered in the picker, but phrases that already saved one keep rendering it. Whether the icon replaces the text is decided by the global "Chip content"; the caption always stays in the tooltip and the accessible name.
- **Sent text**: the multi-line field below, with a persistent “Sent text” caption on its left.
- **Chip preview**: each card shows the resulting chip and its character count, so a too-wide label is obvious before you send anything.
- **Eye**: hide or restore that phrase. A hidden phrase leaves the row while its card stays in the manager with a "Hidden" badge; Hide and Always show are mutually exclusive.
- **Always show (pin)**: marks this phrase as always shown and puts an "Always shown" badge on the card; click again to cancel. Always-shown phrases are not hidden by "Maximum visible" or narrow-screen shedding, and the option is mutually exclusive with Hide.
- **Copy / Move**: copies or moves this phrase to the other level (Global ↔ current project). Copy keeps the source phrase and appends a new copy; Move removes it from the current level and appends it to the other. If the target level already has the same id, it gets a new id automatically; when there is no current project, the copy / move to project buttons are disabled. After the action, a brief result notice appears below the list.
- **✕**: the first click only arms the delete ("Confirm"), a second click within four seconds removes the phrase.
- **Add phrase** is the only primary button in the panel header: it appends an empty card to the current level and focuses its caption. When the list is empty, the empty state offers the same action. The **Maintenance** strip at the bottom of the list holds **Restore default phrases** (global tab only; restores the two built-ins) and **Clear phrases** (removes the current level only; greyed out when that list is empty); both arm on the first click and run on the second. **Reset all settings** sits at the top of the settings list in the Display & behavior tab and appears only when at least one setting differs from its default (showing “N changed” on the left); it returns the eleven options to Host Config / built-in defaults without touching phrases at either level or resetting any project's mode, also in two steps; when a single option differs, its row shows a dot and Reset.

Changes save and apply immediately, no restart. The list lives in local browser storage (`localStorage`), scoped to the DSH Web origin — a different machine or cleared site data loses it. Each state maps to a key:

```text
dsh.quick-phrases.v1             phrase list (id / label / text / hidden / pinned / icon)
dsh.quick-phrases.projects.v1    project phrases ({ "<project path>": Phrase[] }, non-empty arrays only)
dsh.quick-phrases.project-modes.v1 project mode ({ "<project path>": "project" }; non-default values only, unset means the default Merge)
dsh.quick-phrases.placement.v1   position
dsh.quick-phrases.click.v1       click behaviour
dsh.quick-phrases.collapsed.v1   folded state
dsh.quick-phrases.autohide.v1    auto-fold option
dsh.quick-phrases.hidden.v1      complete-hide state
dsh.quick-phrases.rowstyle.v1    row shape (row / group, default row)
dsh.quick-phrases.manage.v1      manage-entry style (icon / hidden; legacy text displays the same gear as icon)
dsh.quick-phrases.border.v1      border (line / none)
dsh.quick-phrases.density.v1     chip density (standard / compact / comfortable)
dsh.quick-phrases.content.v1     chip content (text / icon / both)
dsh.quick-phrases.maxcount.v1    maximum visible (all / 3 / 5 / 8 / 12)
dsh.quick-phrases.overflow.v1    overflow (shed / wrap / scroll)
dsh.quick-phrases.collapseentry.v1 collapse button (show / hide)
```

The four "Phrase row" segmented options map like this: **Hide completely** writes only `hidden='1'` and keeps the existing `rowstyle` and `collapsed` (restoring visibility follows `hidden`-first in `rowModeOf`); **Fold into a pill** writes `hidden='0'`, `collapsed='1'` and `rowstyle='row'`; **Button group** writes `rowstyle='group'` and clears `hidden` / `collapsed`; **Show the full row** resets `hidden` and `collapsed` and writes `rowstyle='row'`.

**Host Config as the initial value**: the Host exposes the configuration from the plugin manager as JSON through `GET /plugins/dsh-quick-phrases/config`. The client reads it once per activation, and it only applies to settings that have **never been written locally** (it takes effect in memory, without writing `localStorage`). So later changes in the plugin manager take effect again after a restart; once you pick a value in Settings, the local value wins. The changed dot, each row's Reset and Reset all settings are judged against the effective default: Host Config when present (with its valid values), otherwise the built-in defaults (recomputed when Host Config arrives or changes later). Reset clears that option's local key and returns to the effective default; Reset all settings clears the eleven options' local keys and hands control back to Host Config / built-in defaults. The project mode (`dsh.quick-phrases.project-modes.v1`), like the phrase list, lives only in the local browser storage and is not seeded by Host Config.

## Opening it from the composer

The **Manage** chip at the end of the row jumps to the same settings page (expand the pill first when the row is folded; in button-group form it sits in the same segment).

- In Settings, the Show manage entry switch shows the gear icon when on and hides the entry when off. The default writes no local key; a historical `text` or `icon` renders the same gear icon and appears switched on, while new choices write `icon` when on and `hidden` when off.
- Once switched off the row shows no manage button and Settings → Quick phrases is the way in.
- If the settings entry is not mounted in this UI yet, it says "请在『设置 — 快捷短语』中管理" instead.

## Styling

Chips, fields and cards use the host's semantic tokens (`--dsw-alias-*`, `--dsw-radius-*`, `--dsw-focus-*`), so they follow DSH's dark and light themes.

The primary button's foreground uses `--dsw-alias-label-primary-foreground`, matching the host Button's primary variant, so contrast holds in both themes.

## Boundaries

- Phrases are plain text: no variables, no commands.
- The row only appears around the session composer; background and scheduled tasks are untouched.
- Text follows the DSH UI language (Chinese / English), including the two defaults.

## More

- Display shapes, positions and narrow-screen behaviour: [docs/DISPLAY.md](DISPLAY.md)
- Eleven options and storage keys: [docs/CONFIGURATION.md](CONFIGURATION.md)
- Implementation notes (slots, stores, styling, tests): [docs/ARCHITECTURE.md](ARCHITECTURE.md)
- Contributing: [CONTRIBUTING.md](../CONTRIBUTING.md)
- Security reports: [SECURITY.md](../SECURITY.md)
