/**
 * Grades a generated file the way the library would, with no model anywhere in it: a type check against the
 * package's public exports, the verdicts `check_styles` gives on every literal prop, a render in a sandboxed
 * process with the engine's own `[box-kite]` verdicts switched on by the grader, the rules a renderer cannot see
 * (`style`, `<Box tag>`, `<Box display="flex">`) read off the syntax tree, and then the task's own checks.
 *
 * Model-written code only ever runs in `sandbox.mjs`. Everything here reads it, parses it or bundles it.
 */
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Window } from 'happy-dom';
import ts from 'typescript';
import { build, createServer } from 'vite';

export const ROOT = resolve(import.meta.dirname, '..');
const SANDBOX = join(ROOT, 'eval/sandbox.mjs');
/** How long one answer may take to render, or to run its interactions, before it is killed. */
export const ANSWER_TIMEOUT_MS = 20_000;

/** @typedef {'no-code' | 'type' | 'render' | 'style-verdict' | 'rule' | 'check'} FailureKind */
/**
 * `code` and `message` are the grader's own words and the only ones published; `detail` is what the compiler, the
 * bundler or the answer itself said, which can quote generated code, so it stays in the work directory.
 * @typedef {{ kind: FailureKind, code: string, message: string, detail?: string }} Failure
 */

/** Every message the grader publishes, by code. A task's checks add theirs (`check:<task>:<n>`), from `tasks.mjs`. */
export const MESSAGES = {
  'no-code': 'the answer had no code block',
  'render-threw': 'the component threw while it was loaded or rendered',
  'render-timeout': 'the render did not finish within its time limit',
  'render-crashed': 'the render process stopped without an answer',
  'no-component': 'the default export is not a React component',
  'bundle-failed': 'the file does not build against the published package and the app’s dependencies',
  'rule-style': 'rule 1: a style attribute — every visual value is a prop',
  'rule-box-tag': 'rule 2: <Box tag> for an element that has a component',
  'rule-box-display': 'rule 4: <Box display="flex|grid"> — use <Flex> or <Grid>',
  'rule-no-import': 'does not import @box-kite/react at all',
  'rule-warnings-off': 'turns the library’s development warnings off',
  'style-unknown-prop': 'a prop the library does not have',
  'style-rejected-value': 'a value the prop does not take, so it wrote no CSS',
  'style-html-attribute': 'an HTML attribute at the top level, where it is dropped — it goes in props',
  'style-misread': 'a number in a unit it almost certainly did not mean (the per-prop dividers)',
};
const typeMessage = (code) => `TypeScript error ${code}`;

/** The message for a code, or `undefined` when the code is not one the grader writes. */
export function messageFor(code, tasks) {
  if (MESSAGES[code]) return MESSAGES[code];
  if (/^TS\d+$/.test(code)) return typeMessage(code);
  const check = /^(check|interaction):([a-z0-9-]+):(\d+)$/.exec(code);
  const task = check && tasks.find((candidate) => candidate.id === check[2]);
  const list = task && (check[1] === 'check' ? task.checks : (task.interactions ?? []));

  return list?.[Number(check[3])]?.why;
}

const failure = (kind, code, detail) => ({ kind, code, message: MESSAGES[code], ...(detail ? { detail } : {}) });

/** The code block an answer ends with: the last ```tsx (or jsx/ts/js) fence, or the whole answer when it is bare code. */
export function extractCode(text) {
  const blocks = [...text.matchAll(/```(?:tsx|jsx|typescript|ts|javascript|js)?[^\n]*\n([^]*?)```/g)].map((match) => match[1]);
  const code = blocks.length ? blocks[blocks.length - 1] : /^\s*(import|export|'use client'|"use client")/.test(text) ? text : '';

  return code.trim() ? `${code.trim()}\n` : '';
}

/**
 * What an app installing the package can import, and the source file each one is: `package.json` `exports`, with
 * `components/*` expanded the way the library build names its entries. The type check and the bundle both use
 * this, so neither can reach a module the package does not export (`@box-kite/react/box`, `…/core/palette`).
 */
export function publicEntries() {
  const { name, exports } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const entries = new Map();
  for (const key of Object.keys(exports)) {
    if (key === '.') entries.set(name, join(ROOT, 'src/box.ts'));
    else if (key === './components/*') {
      for (const file of readdirSync(join(ROOT, 'src/components'))) {
        if (/^[^.][^.]*\.tsx$/.test(file)) entries.set(`${name}/components/${file.slice(0, -4)}`, join(ROOT, 'src/components', file));
      }
    } else entries.set(`${name}/${key.slice(2)}`, join(ROOT, 'src', `${key.slice(2)}.ts`));
  }
  for (const [specifier, file] of entries) if (!existsSync(file)) entries.delete(specifier);

  return entries;
}

const ENTRIES = publicEntries();

/** Elements with a component of their own, so `<Box tag="h1">` is rule 2. Read off `semantics.tsx` so a new one is covered. */
function componentTags() {
  const semantics = readFileSync(join(ROOT, 'src/components/semantics.tsx'), 'utf8');
  const tags = new Map([...semantics.matchAll(/export const (\w+) = semantic\('(\w+)'\)/g)].map(([, name, tag]) => [tag, name]));
  for (const [tag, name] of [
    ['button', 'Button'],
    ['textarea', 'Textarea'],
    ['svg', 'Svg'],
    ['path', 'Path'],
    ['circle', 'Circle'],
    ['rect', 'Rect'],
    ['g', 'G'],
  ]) {
    tags.set(tag, name);
  }

  return tags;
}

const COMPONENT_TAGS = componentTags();

/** The rules no render can see, read off the syntax tree: rules 1, 2 and 4 of `.claude/rules/box-kite-rules.md`. */
export function ruleVerdicts(source) {
  /** @type {Failure[]} */
  const failures = [];
  const file = ts.createSourceFile('answer.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const literal = (attribute) =>
    attribute.initializer && ts.isStringLiteral(attribute.initializer) ? attribute.initializer.text : undefined;

  if (!/from\s+['"]@box-kite\/react(\/[^'"]*)?['"]/.test(source)) failures.push(failure('rule', 'rule-no-import'));

  const visit = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName.getText(file);
      const attributes = node.attributes.properties.filter(ts.isJsxAttribute);
      const named = (key) => attributes.find((attribute) => attribute.name.getText(file) === key);

      if (named('style')) failures.push(failure('rule', 'rule-style', `<${name} style>`));

      if (name === 'Box') {
        const tag = named('tag') && literal(named('tag'));
        if (tag && COMPONENT_TAGS.has(tag))
          failures.push(failure('rule', 'rule-box-tag', `<Box tag="${tag}"> — use <${COMPONENT_TAGS.get(tag)}>`));

        const display = named('display') && literal(named('display'));
        if (display === 'flex' || display === 'grid') failures.push(failure('rule', 'rule-box-display', `<Box display="${display}">`));
      }
    }
    // `Box.configure({ warnings: false })` would silence the verdicts the render is graded on.
    if (
      ts.isCallExpression(node) &&
      /\.configure$/.test(node.expression.getText(file)) &&
      node.arguments.some((argument) => /\bwarnings\s*:/.test(argument.getText(file)))
    ) {
      failures.push(failure('rule', 'rule-warnings-off'));
    }
    ts.forEachChild(node, visit);
  };
  visit(file);

  return failures;
}

/** One type-check over every answer at once, so the library's sources are checked once. Returns each file's errors. */
export function typeCheck(files) {
  const config = ts.readConfigFile(join(ROOT, 'tsconfig.json'), ts.sys.readFile).config;
  const { options } = ts.parseJsonConfigFileContent({ compilerOptions: config.compilerOptions }, ts.sys, ROOT);
  const program = ts.createProgram(files, {
    ...options,
    noEmit: true,
    skipLibCheck: true,
    // Exactly the package's exports, pointed at this commit's sources: no wildcard reaches a private module.
    paths: Object.fromEntries([...ENTRIES].map(([specifier, file]) => [specifier, [file]])),
  });

  return new Map(
    files.map((path) => {
      const source = program.getSourceFile(path);
      const diagnostics = source ? [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)] : [];

      return [
        path,
        diagnostics.map((diagnostic) => {
          const line = diagnostic.start === undefined ? 0 : source.getLineAndCharacterOfPosition(diagnostic.start).line + 1;
          const code = `TS${diagnostic.code}`;

          return {
            kind: 'type',
            code,
            message: typeMessage(code),
            detail: `line ${line}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')}`,
          };
        }),
      ];
    }),
  );
}

/** Props on a Box that are not style props: React's own, Box's reserved four, and `Flex`/`Grid`'s `inline`. */
const NOT_STYLE = new Set(['key', 'ref', 'id', 'style', 'inline', 'variant', 'component']);
const STYLE_ENTRIES = new Set([
  '@box-kite/react',
  '@box-kite/react/components/flex',
  '@box-kite/react/components/grid',
  '@box-kite/react/components/semantics',
]);

/**
 * `check_styles` over the source: the MCP server's own checker, run on every prop of every Box, Flex, Grid and
 * semantic element. A name is judged whatever its value; a value only when it is a literal. It catches what the
 * runtime never warns about (`rounded={2}` is no prop at all), and it does not depend on a warning being on.
 */
export async function createStyleChecker() {
  const server = await createServer({
    configFile: false,
    root: ROOT,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  const { checkStyles } = await server.ssrLoadModule(join(ROOT, 'mcp/src/styles.ts'));
  const { reservedProps } = await server.ssrLoadModule(join(ROOT, 'mcp/src/vocabulary.ts'));

  /** @returns {Failure[]} */
  function check(source) {
    const file = ts.createSourceFile('answer.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const styled = new Set();
    for (const statement of file.statements) {
      if (!ts.isImportDeclaration(statement) || !STYLE_ENTRIES.has(statement.moduleSpecifier.text)) continue;
      const clause = statement.importClause;
      if (clause?.name && statement.moduleSpecifier.text === '@box-kite/react') styled.add(clause.name.text);
      if (clause?.name && /flex|grid$/.test(statement.moduleSpecifier.text)) styled.add(clause.name.text);
      if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings) && /semantics$/.test(statement.moduleSpecifier.text)) {
        for (const element of clause.namedBindings.elements) styled.add(element.name.text);
      }
    }

    const failures = [];
    const visit = (node) => {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && styled.has(node.tagName.getText(file))) {
        for (const attribute of node.attributes.properties.filter(ts.isJsxAttribute)) {
          const name = attribute.name.getText(file);
          if (NOT_STYLE.has(name) || name in reservedProps) continue;

          const value = literalValue(attribute.initializer);
          const verdict = checkStyles({ [name]: value.known ? value.value : undefined }).checks[0]?.verdict;
          const judged = value.known ? verdict : verdict === 'unknown-prop' || verdict === 'html-attribute' ? verdict : 'ok';
          if (judged && judged !== 'ok' && judged !== 'reserved') {
            failures.push(failure('style-verdict', `style-${judged}`, `<${node.tagName.getText(file)} ${name}>`));
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(file);

    return failures;
  }

  return { check, close: () => server.close() };
}

/** A JSX attribute's value when it is written as a literal, the way `check_styles` would be handed it. */
function literalValue(initializer) {
  if (!initializer) return { known: true, value: true };
  if (ts.isStringLiteral(initializer)) return { known: true, value: initializer.text };
  const expression = ts.isJsxExpression(initializer) ? initializer.expression : undefined;
  if (!expression) return { known: false };
  if (ts.isNumericLiteral(expression)) return { known: true, value: Number(expression.text) };
  if (
    ts.isPrefixUnaryExpression(expression) &&
    expression.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(expression.operand)
  ) {
    return { known: true, value: -Number(expression.operand.text) };
  }
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) return { known: true, value: expression.text };
  if (expression.kind === ts.SyntaxKind.TrueKeyword || expression.kind === ts.SyntaxKind.FalseKeyword) {
    return { known: true, value: expression.kind === ts.SyntaxKind.TrueKeyword };
  }

  return { known: false };
}

/** The packages an answer may import besides the library: what the prompt says the app has installed. */
const EXTERNAL = /^(react|react-dom|lucide-react)(\/|$)/;

/**
 * Bundles one answer with a fresh copy of the library, in development mode whatever the caller's `NODE_ENV`, with
 * the engine's warnings switched on before the answer's module runs. Only the package's public exports resolve;
 * any other import fails the build, so the answer reaches no file and no Node built-in.
 */
async function bundle(path, outDirectory) {
  const entry = join(outDirectory, 'entry.mjs');
  writeFileSync(
    entry,
    [
      `import Box from ${JSON.stringify(join(ROOT, 'src/box.ts'))};`,
      'Box.configure({ warnings: true });',
      `export { default } from ${JSON.stringify(path)};`,
      `export { getStyles } from ${JSON.stringify(join(ROOT, 'src/ssg.ts'))};`,
      '',
    ].join('\n'),
  );

  const output = await build({
    configFile: false,
    root: ROOT,
    logLevel: 'silent',
    mode: 'development',
    define: { 'process.env.NODE_ENV': '"development"' },
    plugins: [
      {
        name: 'eval-public-exports',
        enforce: 'pre',
        resolveId(specifier, importer) {
          if (ENTRIES.has(specifier)) return ENTRIES.get(specifier);
          if (EXTERNAL.test(specifier)) return { id: specifier, external: true };
          // The answer reaches the package's public exports and the app's packages, and nothing else: no
          // relative path into the repository, no Node built-in. The library's own imports resolve as usual.
          if (importer === path)
            throw new Error(`the answer imports "${specifier}", which is not an export of @box-kite/react or an installed package`);
          return null;
        },
      },
    ],
    build: {
      ssr: entry,
      write: false,
      minify: false,
      rollupOptions: { output: { format: 'esm', codeSplitting: false } },
    },
  });
  const chunk = (Array.isArray(output) ? output : [output]).flatMap((result) => result.output).find((item) => item.type === 'chunk');
  const file = join(outDirectory, 'answer.mjs');
  writeFileSync(file, chunk.code);

  return file;
}

/** Runs the sandbox on a bundle. Its environment is empty, its reads are the bundle and `node_modules`, and it has a time limit. */
function sandbox(bundled, args, timeoutMs = ANSWER_TIMEOUT_MS) {
  return new Promise((settle) => {
    const child = fork(SANDBOX, [bundled, ...args], {
      execArgv: [
        '--permission',
        `--allow-fs-read=${SANDBOX}`,
        `--allow-fs-read=${join(ROOT, 'eval/tasks.mjs')}`,
        `--allow-fs-read=${bundled}`,
        `--allow-fs-read=${join(ROOT, 'node_modules')}`,
        '--max-old-space-size=512',
      ],
      env: { NODE_ENV: 'development' },
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    });
    let answer;
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 4000) stderr += chunk;
    });
    const timer = setTimeout(() => {
      answer ??= { error: { code: 'render-timeout' } };
      child.kill('SIGKILL');
    }, timeoutMs);
    child.once('message', (message) => {
      answer ??= message;
    });
    child.once('exit', () => {
      clearTimeout(timer);
      settle(answer ?? { error: { code: 'render-crashed', detail: stderr.trim().slice(0, 600) } });
    });
  });
}

/** The CSS rules as a flat list, each with the at-rules around it: `{ context: ['@media (…)'], selector, body }`. */
export function parseRules(css) {
  const rules = [];
  const walk = (text, context) => {
    let index = 0;
    while (index < text.length) {
      const open = text.indexOf('{', index);
      if (open < 0) return;
      const prelude = text.slice(index, open).trim();
      let depth = 1;
      let cursor = open + 1;
      let quote = '';
      for (; cursor < text.length && depth; cursor += 1) {
        const character = text[cursor];
        if (quote) {
          if (character === '\\') cursor += 1;
          else if (character === quote) quote = '';
        } else if (character === '"' || character === "'") quote = character;
        else if (character === '{') depth += 1;
        else if (character === '}') depth -= 1;
      }
      const inner = text.slice(open + 1, cursor - 1);
      if (prelude.startsWith('@') && inner.includes('{')) walk(inner, [...context, prelude]);
      else rules.push({ context, selector: prelude, body: inner });
      index = cursor;
    }
  };
  walk(css.replace(/\/\*[^]*?\*\//g, ''), []);

  return rules;
}

/**
 * The CSS of one element: every rule naming one of its own classes, written back with its at-rules
 * (`@starting-style{.c{opacity:0}}`). The element is the innermost one whose text contains `text`. The base class
 * every Box carries is left out, so what is here is what the answer asked for on that element.
 */
export function elementCss(html, css, text) {
  const window = new Window({
    settings: { disableJavaScriptEvaluation: true, disableJavaScriptFileLoading: true, disableCSSFileLoading: true },
  });
  window.document.body.innerHTML = html;
  const matching = [...window.document.body.querySelectorAll('*')].filter((element) => element.textContent.includes(text));
  const element = matching.find((candidate) => !matching.some((other) => other !== candidate && candidate.contains(other)));
  const classes = (element?.getAttribute('class') ?? '').split(/\s+/).filter((name) => name && name !== '_b');
  window.close();
  if (!classes.length) return '';

  const named = (selector) =>
    classes.some((name) => new RegExp(`\\.${name.replace(/[^\w-]/g, (character) => `\\${character}`)}(?![\\w-])`).test(selector));

  return parseRules(css)
    .filter((rule) => named(rule.selector))
    .map((rule) => rule.context.reduceRight((inner, at) => `${at}{${inner}}`, `${rule.selector}{${rule.body}}`))
    .join('\n');
}

/** The task's own checks against what rendered. A check's `match` is a pattern, or a function of the text. */
export function taskChecks(task, { source, html, css }) {
  const failures = [];
  for (const [index, check] of task.checks.entries()) {
    const text = check.in === 'element' ? elementCss(html, css, check.of) : { source, html, css }[check.in];
    const found = typeof check.match === 'function' ? check.match(text) : check.match.test(text);
    if (found === Boolean(check.absent)) failures.push({ kind: 'check', code: `check:${task.id}:${index}`, message: check.why });
  }

  return failures;
}

/** What the runtime's verdicts are, by the words the engine uses: a value it rejected, an attribute, or a misread number. */
const runtimeVerdict = (warning) =>
  /wrote no CSS/.test(warning) ? 'style-rejected-value' : /is an HTML attribute/.test(warning) ? 'style-html-attribute' : 'style-misread';

/**
 * Grades every answer. `entries` are `{ task, path }` with `path` the written file, or `null` when the answer
 * had no code in it. A pass is every step clean: it type-checks, draws no style verdict, breaks no rule, renders,
 * meets every check and survives every interaction. Bundles go in `workDirectory` (a scratch one by default), and
 * `timeoutMs` is each sandbox's time limit.
 */
export async function gradeAll(entries, { workDirectory, timeoutMs } = {}) {
  const written = entries.filter((entry) => entry.path);
  const types = typeCheck(written.map((entry) => entry.path));
  const styles = await createStyleChecker();
  mkdirSync(join(ROOT, 'eval/.work'), { recursive: true });
  const scratch = workDirectory ?? mkdtempSync(join(ROOT, 'eval/.work/grade-'));

  try {
    const grades = [];
    for (const [index, { task, path }] of entries.entries()) {
      if (!path) {
        grades.push({ pass: false, failures: [failure('no-code', 'no-code')] });
        continue;
      }

      const source = readFileSync(path, 'utf8');
      /** @type {Failure[]} */
      const failures = [...(types.get(path) ?? []), ...ruleVerdicts(source), ...styles.check(source)];

      const directory = join(scratch, 'bundles', String(index));
      mkdirSync(directory, { recursive: true });
      let bundled;
      try {
        bundled = await bundle(path, directory);
      } catch (error) {
        failures.push(
          failure(
            'render',
            'bundle-failed',
            error instanceof Error
              ? error.message
                  .replace(/\u001b\[\d+m/g, '')
                  .split('\n')
                  .filter(Boolean)
                  .slice(0, 3)
                  .join(' ')
              : String(error),
          ),
        );
      }

      if (bundled) {
        const rendered = await sandbox(bundled, ['render'], timeoutMs);
        if (rendered.error) failures.push(failure('render', rendered.error.code, rendered.error.detail));
        for (const warning of rendered.warnings ?? []) failures.push(failure('style-verdict', runtimeVerdict(warning), warning));
        if (!rendered.error) failures.push(...taskChecks(task, { source, html: rendered.html, css: rendered.css }));

        if (!rendered.error && task.interactions?.length) {
          const interacted = await sandbox(bundled, ['interact', task.id], timeoutMs);
          if (interacted.error) failures.push(failure('render', interacted.error.code, interacted.error.detail));
          for (const at of interacted.failed ?? []) {
            failures.push({ kind: 'check', code: `interaction:${task.id}:${at}`, message: task.interactions[at].why });
          }
        }
      }

      grades.push({ pass: failures.length === 0, failures });
    }

    return grades;
  } finally {
    await styles.close();
    if (!workDirectory) rmSync(scratch, { recursive: true, force: true });
  }
}
