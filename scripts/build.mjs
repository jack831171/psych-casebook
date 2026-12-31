// Package the project's static named ES modules into one offline document.
// Keep module scopes separate. Reject unsupported syntax instead of silently
// shipping a bundle that only runs as a server-hosted ES module.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const root = new URL('../', import.meta.url);
const names = ['safety', 'clinical', 'evidence', 'engine', 'app'];
const imports = /^[ \t]*import\s*\{([^}]*)\}\s*from\s*['"]\.\/([a-z]+)\.mjs['"][ \t]*;?/gm;
const lazyImports = /\bimport\(\s*['"]\.\/([a-z]+)\.mjs['"]\s*\)/g;
const declarations = /^([ \t]*)export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*))/gm;
const exportsList = /^[ \t]*export\s*\{([^}]*)\}[ \t]*;?/gm;

function parseBindings(list) {
  return list.split(',').map(part => part.trim()).filter(Boolean).map(part => {
    const match = /^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(part);
    if (!match) throw new Error('Unsupported named binding: ' + part);
    return { source: match[1], alias: match[2] ?? match[1] };
  });
}

const readSource = async name => (await readFile(new URL(name, root), 'utf8')).replace(/\r\n?/g, '\n');
const modules = new Map(await Promise.all(names.map(async name => [name, await readSource(name + '.mjs')])));
const bundled = new Map();
const visiting = new Set();

function bundle(name) {
  if (bundled.has(name)) return;
  if (!modules.has(name)) throw new Error('Unrecognized application module: ' + name);
  if (visiting.has(name)) throw new Error('Unsupported circular import at ' + name);
  visiting.add(name);

  const exported = new Map();
  const original = modules.get(name);
  // Resolve dependencies first. A fresh regexp per pass keeps recursive
  // compilation independent of each module's current replacement position.
  for (const match of original.matchAll(new RegExp(imports))) bundle(match[2]);
  for (const match of original.matchAll(new RegExp(lazyImports))) bundle(match[1]);
  const transformed = original.replace(imports, (_, list, dependency) => {
    const bindings = parseBindings(list).map(({ source, alias }) => {
      if (!bundled.get(dependency).exported.has(source)) {
        throw new Error(name + ' imports missing name ' + source + ' from ' + dependency);
      }
      return source + ': ' + alias;
    });
    return 'const { ' + bindings.join(', ') + ' } = modules[' + JSON.stringify(dependency) + '];';
  }).replace(lazyImports, (_, dependency) => {
    return 'Promise.resolve(modules[' + JSON.stringify(dependency) + '])';
  }).replace(declarations, (_, indent, identifier) => {
    exported.set(identifier, identifier);
    return indent;
  }).replace(exportsList, (_, list) => {
    for (const { source, alias } of parseBindings(list)) exported.set(alias, source);
    return '';
  });
  if (/\bimport\s*\(/.test(transformed)) {
    throw new Error('A dynamic import in ' + name + ' cannot be resolved offline.');
  }
  const properties = [...exported].map(([key, value]) => JSON.stringify(key) + ': ' + value);
  const scoped = 'modules[' + JSON.stringify(name) + '] = (() => {\n' + transformed +
    '\nreturn Object.freeze({ ' + properties.join(', ') + ' });\n})();';
  bundled.set(name, { scoped, exported });
  visiting.delete(name);
}

for (const name of names) bundle(name);
const js = "(() => {\n'use strict';\nconst modules = Object.create(null);\n" +
  [...bundled.values()].map(module => module.scoped).join('\n') + '\n})();';
new Script(js, { filename: 'offline-app.js' });
const [css, template] = await Promise.all([readSource('styles.css'), readSource('index.html')]);
if (/<\/script\b/i.test(js) || /<\/style\b/i.test(css)) {
  throw new Error('An asset contains an HTML raw-text closing tag; escape it in the source.');
}

function replaceExactlyOnce(input, pattern, replacement) {
  if ([...input.matchAll(new RegExp(pattern, 'gi'))].length !== 1) {
    throw new Error('Expected one template element matching ' + pattern);
  }
  return input.replace(new RegExp(pattern, 'i'), () => replacement);
}

const hash = text => "'sha256-" + createHash('sha256').update(text, 'utf8').digest('base64') + "'";
const csp = [
  "default-src 'none'", 'script-src ' + hash(js), 'style-src ' + hash(css),
  "connect-src 'none'", "img-src data:", "font-src 'none'", "base-uri 'none'",
  "form-action 'none'", "object-src 'none'", "frame-src 'none'",
].join('; ');

let html = replaceExactlyOnce(template, /<meta\s+http-equiv="Content-Security-Policy"[^>]*>/,
  '<meta http-equiv="Content-Security-Policy" content="' + csp + '">');
html = replaceExactlyOnce(html, /<link\s+rel="stylesheet"\s+href="\.\/styles\.css"\s*\/?>/,
  '<style>' + css + '</style>');
html = replaceExactlyOnce(html, /<script\s+type="module"\s+src="\.\/app\.mjs"\s*><\/script>/, '');
// Classic scripts execute immediately. All form elements must exist by then.
html = replaceExactlyOnce(html, /<\/body>/, '<script>' + js + '</script>\n</body>');

const dist = new URL('dist/', root);
const temp = new URL('psych-safety-chatbot.' + process.pid + '.tmp', dist);
const output = new URL('psych-safety-chatbot.html', dist);
await mkdir(dist, { recursive: true });
try {
  await writeFile(temp, html, 'utf8');
  await rename(temp, output);
} finally {
  await rm(temp, { force: true });
}
console.log('Built dist/psych-safety-chatbot.html (' + Buffer.byteLength(html) + ' bytes)');
