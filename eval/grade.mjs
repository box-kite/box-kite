/**
 * Grades a generated file the way the library would, with no model anywhere in it: a type check against the
 * sources, a server render, the engine's own `[box-kite]` verdicts from that render, the rules a renderer cannot
 * see (`style`, `<Box tag>`, `<Box display="flex">`) read off the syntax tree, and then the task's own checks.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createElement, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { createServer, createServerModuleRunner } from 'vite';

export const ROOT = resolve(import.meta.dirname, '..');

/** @typedef {'no-code' | 'type' | 'render' | 'style-verdict' | 'rule' | 'check'} FailureKind */
/** @typedef {{ kind: FailureKind, message: string }} Failure */

/** The code block an answer ends with: the last ```tsx (or jsx/ts/js) fence, or the whole answer when it is bare code. */
export function extractCode(text) {
  const blocks = [...text.matchAll(/```(?:tsx|jsx|typescript|ts|javascript|js)?[^\n]*\n([^]*?)```/g)].map((match) => match[1]);
  const code = blocks.length ? blocks[blocks.length - 1] : /^\s*(import|export|'use client'|"use client")/.test(text) ? text : '';

  return code.trim() ? `${code.trim()}\n` : '';
}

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

  if (!/from\s+['"]@box-kite\/react(\/[^'"]*)?['"]/.test(source)) {
    failures.push({ kind: 'rule', message: 'does not import @box-kite/react at all' });
  }

  const visit = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName.getText(file);
      const attributes = node.attributes.properties.filter(ts.isJsxAttribute);
      const named = (key) => attributes.find((attribute) => attribute.name.getText(file) === key);

      if (named('style')) failures.push({ kind: 'rule', message: `rule 1: a style attribute on <${name}> — every visual value is a prop` });

      if (name === 'Box') {
        const tag = named('tag') && literal(named('tag'));
        if (tag && COMPONENT_TAGS.has(tag))
          failures.push({ kind: 'rule', message: `rule 2: <Box tag="${tag}"> — use <${COMPONENT_TAGS.get(tag)}>` });

        const display = named('display') && literal(named('display'));
        if (display === 'flex' || display === 'grid') {
          failures.push({ kind: 'rule', message: `rule 4: <Box display="${display}"> — use <${display === 'flex' ? 'Flex' : 'Grid'}>` });
        }
      }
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
    // What an app installing the package resolves, pointed at this commit's sources.
    paths: { '@box-kite/react': [join(ROOT, 'src/box.ts')], '@box-kite/react/*': [join(ROOT, 'src/*')] },
  });

  return new Map(
    files.map((path) => {
      const source = program.getSourceFile(path);
      const diagnostics = source ? [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)] : [];

      return [
        path,
        diagnostics.map((diagnostic) => {
          const line = diagnostic.start === undefined ? 0 : source.getLineAndCharacterOfPosition(diagnostic.start).line + 1;

          return `line ${line}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')}`;
        }),
      ];
    }),
  );
}

/**
 * Renders answers on a server. Each one gets a module runner of its own — a fresh copy of the library, so the
 * engine's once-per-value warnings start over and one answer's mistake can never hide another's — while the
 * transformed sources are shared, which keeps it to a few hundred milliseconds an answer.
 */
export async function createRenderer() {
  const server = await createServer({
    configFile: false,
    root: ROOT,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    resolve: {
      alias: [
        { find: /^@box-kite\/react\/(.*)$/, replacement: `${ROOT}/src/$1` },
        { find: /^@box-kite\/react$/, replacement: `${ROOT}/src/box.ts` },
      ],
    },
  });

  /** @returns {Promise<{ html: string, css: string, warnings: string[], error?: string }>} */
  async function render(path) {
    const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
    const warnings = [];
    const warn = console.warn;
    console.warn = (...args) => {
      const text = args.map(String).join(' ');
      if (text.startsWith('[box-kite]')) warnings.push(text.slice('[box-kite] '.length));
    };

    try {
      // Loaded first, so the dynamic import a warning makes resolves before the render's warnings are read.
      await runner.import(join(ROOT, 'src/core/diagnostics.ts'));
      const ssg = await runner.import(join(ROOT, 'src/ssg.ts'));
      const answer = await runner.import(path);
      if (typeof answer.default !== 'function' && !isValidElement(answer.default)) {
        return { html: '', css: '', warnings, error: 'the file has no default-exported component' };
      }

      const html = renderToStaticMarkup(isValidElement(answer.default) ? answer.default : createElement(answer.default));
      await new Promise((settle) => setTimeout(settle, 30));

      return { html, css: ssg.getStyles(), warnings };
    } catch (error) {
      return { html: '', css: '', warnings, error: error instanceof Error ? error.message.split('\n')[0] : String(error) };
    } finally {
      console.warn = warn;
      await runner.close();
    }
  }

  return { render, close: () => server.close() };
}

/** The task's own checks against what rendered. */
export function taskChecks(task, { source, html, css }) {
  const text = { source, html, css };

  return task.checks
    .filter((check) => check.match.test(text[check.in]) === Boolean(check.absent))
    .map((check) => ({ kind: 'check', message: check.why }));
}

/**
 * Grades every answer. `entries` are `{ task, path }` with `path` the written file, or `null` when the answer
 * had no code in it. A pass is every step clean: it type-checks, renders, draws no verdict, breaks no rule and
 * meets every check.
 */
export async function gradeAll(entries) {
  const written = entries.filter((entry) => entry.path);
  const types = typeCheck(written.map((entry) => entry.path));
  const renderer = await createRenderer();

  try {
    const grades = [];
    for (const { task, path } of entries) {
      if (!path) {
        grades.push({ pass: false, failures: [{ kind: 'no-code', message: 'the answer had no code block' }] });
        continue;
      }

      const source = readFileSync(path, 'utf8');
      /** @type {Failure[]} */
      const failures = (types.get(path) ?? []).map((message) => ({ kind: 'type', message }));
      failures.push(...ruleVerdicts(source));

      const rendered = await renderer.render(path);
      if (rendered.error) failures.push({ kind: 'render', message: rendered.error });
      failures.push(...rendered.warnings.map((message) => ({ kind: 'style-verdict', message })));
      if (!rendered.error) failures.push(...taskChecks(task, { source, ...rendered }));

      grades.push({ pass: failures.length === 0, failures });
    }

    return grades;
  } finally {
    await renderer.close();
  }
}
