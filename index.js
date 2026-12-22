/**
 * Host half of dsh-quick-phrases.
 *
 * The feature is entirely client-side (phrase chips under the composer plus a
 * Settings section that edits them), so the Host row only has to exist for the
 * bundle to activate. See client.js for the UI.
 *
 * NOTE: `Config` is shown by the plugin manager. Its values seed the client
 * only for settings the user has never changed: the Host serves the row config
 * at /plugins/dsh-quick-phrases/config, and the client applies it when the
 * matching localStorage key is absent. The in-app "Settings -> Quick phrases"
 * section always wins afterwards; “restore all settings” drops those keys so
 * the Host values apply again. See client.js for the UI.
 *
 * WHY THE LOADER BELOW IS ANCHOR-BASED (instead of `import z from '...'`):
 * This bundle is linked into the DSH profile with `link:` (a node_modules
 * symlink). Node resolves bare specifiers from the module's *real* path, so a
 * plain import looks for node_modules beside the realpath and dies with
 * ERR_MODULE_NOT_FOUND even though the package is installed in the profile.
 * createRequire() anchored at a manifest that really exists on disk fixes it.
 *
 * WHY RESOLVE -> SWAP .cjs -> .mjs -> SEQUENTIAL await import():
 * schemastery is dual-format. Requiring its CJS entry while its ESM entry is
 * imported elsewhere in the shared Host module graph can trip Node 24's
 * ERR_REQUIRE_ESM_RACE_CONDITION. createRequire is used for PATH RESOLUTION
 * ONLY: resolve the CJS path, switch it to the ESM file, then load it with a
 * sequential dynamic import (never Promise.all) under a top-level await so the
 * schema is fully built before plugin activation continues. Same pattern as
 * dsh-smart-provider/lib/dsh.js + schema.js.
 */

import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

/**
 * Candidate package.json paths for the Electron *resources* manifest, derived
 * from the running DSH executable. The executable lives at:
 *   macOS   <app>/Contents/MacOS/DSH NEXT   -> <app>/Contents/Resources
 *   Linux   <install>/dsh                   -> <install>/resources
 *   Windows <install>\DSH NEXT.exe          -> <install>/resources
 * @returns {string[]} absolute candidate paths, best guess first
 */
function resourcesFromExecutable() {
  const exe = process.env.DSH_NODE_EXECUTABLE
  if (!exe) return []
  // macOS bundle: walk out of Contents/MacOS to Contents/Resources.
  const macContents = dirname(dirname(exe)) // .../Contents
  const macResources = join(macContents, 'Resources', 'app.asar', 'package.json')
  const genericResources = join(dirname(exe), 'resources', 'app.asar', 'package.json')
  return [macResources, genericResources]
}

/** Well-known install roots per platform (last resort only). */
function knownInstallRoots() {
  if (process.platform === 'darwin') {
    return [
      '/Applications/DSH NEXT.app/Contents/Resources/app.asar/package.json',
      join(process.env.HOME ?? '', 'Applications', 'DSH NEXT.app', 'Contents', 'Resources', 'app.asar', 'package.json'),
    ]
  }
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA ?? ''
    return [
      join(localAppData, 'Programs', 'DSH NEXT', 'resources', 'app.asar', 'package.json'),
      'C:\\Program Files\\DSH NEXT\\resources\\app.asar\\package.json',
    ]
  }
  return [
    '/opt/DSH NEXT/resources/app.asar/package.json',
    '/usr/lib/dsh-next/resources/app.asar/package.json',
  ]
}

/**
 * Candidate package.json anchors, most specific first. Mirrors
 * dsh-smart-provider/lib/dsh.js anchors() exactly, except this bundle lives at
 * the package root so its own manifest is './package.json' (the reference
 * module lives in lib/ and uses '../package.json').
 * Only existing paths are returned, so failures name real candidates; if none
 * exist the ranked candidates are still returned for the error message.
 * @returns {string[]} existing package.json paths (or all candidates)
 */
function anchors() {
  const list = []
  const profileDir = process.env.DSH_PROFILE_DIR
  if (profileDir) list.push(join(profileDir, 'package.json'))
  const home = process.env.DSH_HOME
  const profile = process.env.DSH_PROFILE
  if (home && profile) list.push(join(home, 'profiles', profile, 'package.json'))
  // Inside the Electron app, process.resourcesPath is authoritative.
  if (typeof process.resourcesPath === 'string') {
    list.push(join(process.resourcesPath, 'app.asar', 'package.json'))
  }
  list.push(...resourcesFromExecutable())
  list.push(...knownInstallRoots())
  // Last resort: this bundle's own manifest (real disk path). Covers a
  // symlinked workspace bundle where profile env vars are not exported and
  // the app.asar manifest is not a real directory; the local node_modules
  // symlink then resolves the package. Profile anchors still win above.
  list.push(fileURLToPath(new URL('./package.json', import.meta.url)))
  const unique = [...new Set(list.filter(Boolean))]
  const existing = unique.filter(path => {
    try { return existsSync(path) } catch { return false }
  })
  // If nothing exists yet, still return the ranked candidates so the error
  // message can explain what was tried instead of printing an empty list.
  return existing.length ? existing : unique
}

/**
 * Load @deepseek-ai/schemastery through the anchored manifest list above.
 * createRequire() is used for path resolution only; the resolved CJS entry is
 * swapped to its ESM sibling and loaded with a sequential dynamic import to
 * avoid Node 24's ERR_REQUIRE_ESM_RACE_CONDITION.
 * @returns {Promise<object>} the schemastery namespace (object() builder)
 */
async function loadSchemastery() {
  const failures = []
  for (const anchor of anchors()) {
    let esm
    try {
      const resolved = createRequire(anchor).resolve('@deepseek-ai/schemastery')
      esm = resolved.endsWith('.cjs') ? resolved.slice(0, -4) + '.mjs' : resolved
      if (!existsSync(esm)) throw new Error('ESM entry missing: ' + esm)
    } catch (error) {
      failures.push(`${anchor}: resolve failed: ${error?.code ?? error?.message ?? 'resolve failed'}`)
      continue
    }
    let loaded
    try {
      // Sequential await: one anchor at a time; the ESM graph finishes before
      // the next anchor is tried. Never Promise.all here (Node 24 race).
      loaded = await import(pathToFileURL(esm).href)
    } catch (error) {
      failures.push(`${anchor}: import failed: ${error?.code ?? error?.message ?? 'import failed'}`)
      continue
    }
    for (const candidate of [loaded, loaded?.default]) {
      if (candidate && typeof candidate.object === 'function') return candidate
    }
    failures.push(`${anchor}: resolved without a usable object() builder`)
  }
  throw new Error(
    `dsh-quick-phrases could not load @deepseek-ai/schemastery. Tried: ${failures.join('; ')}`,
  )
}

// Top-level await: Config must be fully built before this module is evaluated
// by the host, otherwise plugin activation races ahead of the schema.
const z = await loadSchemastery()

export const Config = z.object({
  // Where the phrase row lives; mirrors client.js PLACEMENTS.
  placement: z
    .union([z.const('composer-dock'), z.const('input-dock'), z.const('tool-right')])
    .default('composer-dock')
    .description('Where the phrase row appears'),
  // What a chip click does; mirrors client.js CLICK_MODES.
  click: z
    .union([z.const('send'), z.const('fill')])
    .default('send')
    .description('What a chip click does'),
  // Phrase row display; mirrors the client.js row-mode dropdown.
  rowMode: z
    .union([z.const('full'), z.const('group'), z.const('pill'), z.const('hidden')])
    .default('full')
    .description('Phrase row display mode'),
  // Chip outline; mirrors client.js BORDER_MODES.
  border: z
    .union([z.const('line'), z.const('none')])
    .default('line')
    .description('Chip border style'),
  // Manager entry at the end of the row; mirrors client.js MANAGE_MODES.
  manage: z
    .union([z.const('text'), z.const('icon'), z.const('hidden')])
    .default('text')
    .description('Manager entry style'),
  // Row behavior when the composer already has content; mirrors client.js AUTO_HIDE_MODES.
  autoHide: z
    .union([z.const('fold'), z.const('keep')])
    .default('fold')
    .description('Behavior when the input has content'),
  // Chip size; mirrors client.js DENSITY_MODES.
  density: z
    .union([z.const('standard'), z.const('compact'), z.const('comfortable')])
    .default('standard')
    .description('Chip density'),
  // What each chip shows; mirrors client.js CONTENT_MODES.
  content: z
    .union([z.const('text'), z.const('icon'), z.const('both')])
    .default('icon')
    .description('Chip content'),
  // Visible chip cap; mirrors client.js MAX_COUNT_MODES.
  maxCount: z
    .union([z.const('all'), z.const('3'), z.const('5'), z.const('8'), z.const('12')])
    .default('all')
    .description('Maximum visible phrases'),
  // What happens when the row does not fit; mirrors client.js OVERFLOW_MODES.
  overflow: z
    .union([z.const('shed'), z.const('wrap'), z.const('scroll')])
    .default('shed')
    .description('Overflow behavior'),
  // Whether the trailing collapse button renders; mirrors client.js COLLAPSE_ENTRY_MODES.
  collapse: z
    .union([z.const('show'), z.const('hide')])
    .default('show')
    .description('Show the collapse button'),
})

/** Exact web route the client reads once per activation. */
export const CONFIG_PATH = '/plugins/dsh-quick-phrases/config'

/**
 * Host-side bridge only: the feature lives in the client. The row config is
 * served as JSON so a fresh client can seed keys it has never written.
 * A host without a webServer simply skips the route; the client stays on its
 * built-in defaults and local Settings.
 */
export function apply(ctx, config) {
  if (!ctx || typeof ctx.inject !== 'function') return
  const row = config !== null && typeof config === 'object' ? config : {}
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => {
      const dispose = webCtx.webServer.register({
        kind: 'exact',
        path: CONFIG_PATH,
        handler: (req, res) => {
          if (req.method !== 'GET') {
            res.statusCode = 405
            res.setHeader('allow', 'GET')
            res.end()
            return
          }
          res.statusCode = 200
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.setHeader('cache-control', 'no-store')
          res.end(JSON.stringify({ config: row }))
        },
      })
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    })
  })
}
