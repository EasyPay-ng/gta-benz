#!/usr/bin/env node
// MetroVenture 3D — offline single-file builder.
//
// Bundles index.html + style.css + game.js + src/*.js + vendored Three.js into
// ONE self-contained HTML file (offline/MetroVenture-3D-offline.html) that runs by
// double-clicking it — straight from file://, with no server, no install and
// no internet. Browsers refuse ES modules on file://, so this build flattens
// every module into a single classic <script>.
//
// How the flattening works (a small, predictable bundler — not a general one):
//   * each module's top-level imports are parsed and removed
//   * the module body is wrapped in an IIFE that returns its exports
//   * imports become plain consts at the top of that IIFE, so NO identifier
//     rewriting is needed at all (and therefore no chance of mangling code):
//         import * as Eco from './x.js'    ->  const Eco = __mod_x_js;
//         import { money } from './x.js'   ->  const { money } = __mod_x_js;
//         import { a as b } from './x.js'  ->  const { a: b } = __mod_x_js;
//   * modules are emitted in dependency order, so every namespace exists
//     before it is used; import cycles are rejected at build time
//   * every named import is checked against the target's real export list,
//     so a typo or a missing export fails the build instead of shipping a
//     game that crashes on load
//
// Usage: npm run build:offline   (or node tools/build-offline.mjs)

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME_DIR = path.join(ROOT, 'web-openworld-game');
const ENTRY = path.join(GAME_DIR, 'game.js');
const THREE_PATH = path.join(GAME_DIR, 'vendor/three.module.min.js');
const OUT_DIR = path.join(ROOT, 'offline');
const OUT_FILE = path.join(OUT_DIR, 'MetroVenture-3D-offline.html');

const THREE_NS = '__THREE__';

/** Remove // and /* *\/ comments, leaving string and template contents intact. */
export function stripComments(code) {
  let out = '';
  let i = 0;
  let prev = '';            // last significant character emitted
  const templateStack = []; // brace depth for each open `${ ... }` or template
  let braceDepth = 0;
  let state = 'code';       // code | line | block | single | double | template
  while (i < code.length) {
    const c = code[i];
    const n = code[i + 1];
    if (state === 'code') {
      if (c === '/' && n === '/') { state = 'line'; i += 2; continue; }
      if (c === '/' && n === '*') { state = 'block'; i += 2; continue; }
      if (c === "'") state = 'single';
      else if (c === '"') state = 'double';
      else if (c === '`') state = 'template';
      else if (c === '{') braceDepth += 1;
      else if (c === '}') {
        braceDepth -= 1;
        if (templateStack.length && templateStack[templateStack.length - 1] === braceDepth) {
          templateStack.pop();
          state = 'template';
        }
      }
      if (!/\s/.test(c)) prev = c;
      out += c; i += 1; continue;
    }
    if (state === 'line') {
      if (c === '\n') { state = 'code'; out += c; prev = ';'; }
      i += 1; continue;
    }
    if (state === 'block') {
      if (c === '*' && n === '/') { state = 'code'; i += 2; continue; }
      if (c === '\n') out += c;
      i += 1; continue;
    }
    // string / template: copy verbatim, honouring escapes
    if (c === '\\') { out += c + (n ?? ''); i += 2; continue; }
    if (state === 'template' && c === '$' && n === '{') {
      out += '${'; i += 2;
      templateStack.push(braceDepth);
      braceDepth += 1;
      state = 'code';
      continue;
    }
    if ((state === 'single' && c === "'") || (state === 'double' && c === '"')
      || (state === 'template' && c === '`')) {
      state = 'code';
      prev = c;
    }
    out += c; i += 1;
  }
  return out;
}

/** Split `{ a, b as c }` into [imported, local] pairs. */
function parseNamedSpecifiers(list, file) {
  return list.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = s.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
    if (!m) throw new Error(`${file}: unsupported import/export specifier "${s}"`);
    return [m[1], m[2] || m[1]];
  });
}

/** Parse a module's imports and exports; return body without import/export keywords. */
export function parseModule(code, file) {
  const imports = [];
  let defaultLocal = null;

  let body = code.replace(/^[ \t]*import\s+([^;]+?)\s+from\s+['"]([^'"]+)['"]\s*;?/gm, (m, clause, source) => {
    clause = clause.trim();
    if (clause.startsWith('{')) {
      imports.push({ source, kind: 'named', pairs: parseNamedSpecifiers(clause.slice(1, -1), file) });
    } else if (clause.startsWith('*')) {
      const mm = clause.match(/^\*\s+as\s+([\w$]+)$/);
      if (!mm) throw new Error(`${file}: unsupported namespace import "${clause}"`);
      imports.push({ source, kind: 'namespace', local: mm[1] });
    } else {
      const mm = clause.match(/^([\w$]+)(?:\s*,\s*\{([^}]*)\})?$/);
      if (!mm) throw new Error(`${file}: unsupported import clause "${clause}"`);
      defaultLocal = mm[1];
      if (mm[2]) imports.push({ source, kind: 'named', pairs: parseNamedSpecifiers(mm[2], file) });
    }
    return '';
  });

  body = body.replace(/^[ \t]*import\s+['"][^'"]+['"]\s*;?/gm, '');
  if (/^[ \t]*import\s/m.test(body)) {
    throw new Error(`${file}: an import statement could not be parsed (multi-line or unsupported form)`);
  }

  const exports = [];
  body = body.replace(/^[ \t]*export\s*\{([^}]*)\}\s*;?/gm, (m, list) => {
    for (const [local, exported] of parseNamedSpecifiers(list, file)) {
      exports.push({ exportName: exported, localName: local });
    }
    return '';
  });
  body = body.replace(/^[ \t]*export\s+(?:async\s+)?(function\*?|class|const|let|var)\s+([\w$]+)/gm, (m, kind, name) => {
    exports.push({ exportName: name, localName: name });
    return m.replace(/^([ \t]*)export\s+/, '$1');
  });
  if (/^[ \t]*export\s*\*/m.test(body)) throw new Error(`${file}: "export * from" is not supported`);
  if (/^[ \t]*export\s+default\b/m.test(body)) throw new Error(`${file}: "export default" is not supported`);
  if (/^[ \t]*export\s/m.test(body)) throw new Error(`${file}: an export statement could not be parsed`);

  return { imports, exports, defaultLocal, body };
}

function nsNameFor(absPath) {
  const rel = path.relative(GAME_DIR, absPath).replace(/\\/g, '/');
  if (rel === 'vendor/three.module.min.js') return THREE_NS;
  return `__mod_${rel.replace(/[^\w$]/g, '_')}`;
}

export async function build() {
  const modules = new Map();
  const order = [];
  const inProgress = new Set();

  async function load(absPath) {
    if (modules.has(absPath)) return modules.get(absPath);
    if (inProgress.has(absPath)) {
      throw new Error(`Circular import detected at ${path.relative(ROOT, absPath)}`);
    }
    if (!existsSync(absPath)) throw new Error(`Missing module: ${path.relative(ROOT, absPath)}`);
    inProgress.add(absPath);
    const mod = await readFile(absPath, 'utf8').then((raw) => parseModule(stripComments(raw), path.relative(ROOT, absPath)));
    modules.set(absPath, mod);
    for (const imp of mod.imports) {
      imp.resolved = imp.source === 'three' ? THREE_PATH : path.resolve(path.dirname(absPath), imp.source);
      await load(imp.resolved);
      // Integrity: every named import must really be exported by its module.
      if (imp.kind === 'named' && imp.resolved !== THREE_PATH) {
        const dep = modules.get(imp.resolved);
        const available = new Set(dep.exports.map((e) => e.exportName));
        for (const [imported] of imp.pairs) {
          if (!available.has(imported)) {
            throw new Error(`${path.relative(ROOT, absPath)} imports "${imported}" from ${path.relative(ROOT, imp.resolved)}, which does not export it`);
          }
        }
      }
    }
    inProgress.delete(absPath);
    order.push(absPath);
    return mod;
  }

  await load(ENTRY);

  const chunks = [];
  for (const absPath of order) {
    if (absPath === THREE_PATH) continue; // emitted separately below
    const mod = modules.get(absPath);
    const rel = path.relative(ROOT, absPath);
    const ns = nsNameFor(absPath);

    const bindings = [];
    for (const imp of mod.imports) {
      const dep = nsNameFor(imp.resolved);
      if (imp.kind === 'namespace') bindings.push(`  const ${imp.local} = ${dep};`);
      else bindings.push(`  const { ${imp.pairs.map(([a, b]) => (a === b ? a : `${a}: ${b}`)).join(', ')} } = ${dep};`);
    }
    if (mod.defaultLocal) bindings.push(`  const ${mod.defaultLocal} = ${nsNameFor(THREE_PATH)}.default;`);

    if (absPath === ENTRY) {
      // The entry module runs immediately and exports nothing.
      chunks.push(`// ---- ${rel} (entry) ----\n(function () {\n${bindings.join('\n')}\n${mod.body}\n})();`);
      continue;
    }
    const exportLines = mod.exports
      .map(({ exportName, localName }) => `  ${JSON.stringify(exportName)}: ${localName},`)
      .join('\n');
    chunks.push(`// ---- ${rel} ----\nvar ${ns} = (function () {\n${bindings.join('\n')}\n${mod.body}\nreturn {\n${exportLines}\n};\n})();`);
  }

  // Three.js is a normal ES module: turn its final `export{a as A, b}` list into
  // an object literal so the bundle can expose it as a namespace.
  const threeRaw = await readFile(THREE_PATH, 'utf8');
  const exportIdx = threeRaw.lastIndexOf('export{');
  if (exportIdx === -1) throw new Error('Could not find the export block in vendored Three.js');
  const threeHead = threeRaw.slice(0, exportIdx);
  const exportList = threeRaw.slice(exportIdx + 'export{'.length).replace(/\}\s*;?\s*$/, '');
  const exportObj = parseNamedSpecifiers(exportList, 'three.module.min.js')
    .map(([local, exported]) => `  ${JSON.stringify(exported)}: ${local},`)
    .join('\n');
  chunks.unshift(`// ---- vendor/three.module.min.js ----\nvar ${THREE_NS} = (function () {\n${threeHead}\nreturn {\n${exportObj}\n};\n})();`);

  const css = await readFile(path.join(GAME_DIR, 'style.css'), 'utf8');
  let html = await readFile(path.join(GAME_DIR, 'index.html'), 'utf8');

  // Single file: inline CSS, drop the import map, manifest and service worker
  // (a local file is already fully offline), and inline the game as one
  // classic script — the only form a file:// page can execute.
  html = html.replace(/[ \t]*<link rel="stylesheet" href="style\.css"\s*\/?>\n?/, '');
  html = html.replace(/[ \t]*<script type="importmap">[\s\S]*?<\/script>\n?/, '');
  html = html.replace(/[ \t]*<script>\s*\n(?:(?!<\/script>)[\s\S])*?navigator\.serviceWorker[\s\S]*?<\/script>\n?/, '');
  html = html.replace(/[ \t]*<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*>\n?/g, '');
  html = html.replace(/[ \t]*<meta name="description"[^>]*>\n?/, '');

  const bundle = chunks.join('\n\n');
  if (/<\/script/i.test(bundle)) throw new Error('Bundle contains a literal </script, which would break the inline tag');
  html = html.replace(
    /[ \t]*<script type="module" src="game\.js"><\/script>/,
    () => `<script>\n${bundle}\n</script>`,
  );
  if (/src="game\.js"/.test(html)) throw new Error('Could not replace the module script tag in index.html');
  html = html.replace(/<head>/, `<head>\n  <meta name="metroventure-build" content="offline-single-file" />`);
  html = html.replace(/<\/head>/, `  <style>\n${css}\n  </style>\n</head>`);

  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(OUT_FILE, html, 'utf8');
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(0);
  console.log(`✅ ${path.relative(ROOT, OUT_FILE)}  (${kb} KB · ${order.length} modules inlined · self-contained)`);
  return OUT_FILE;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build().catch((err) => {
    console.error(`❌ Offline build failed: ${err.message}`);
    process.exit(1);
  });
}
