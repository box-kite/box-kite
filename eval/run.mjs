/**
 * The first-time-right eval: each task, asked of each model in each arm, graded by the library's own judgement.
 *
 *   node eval/run.mjs                      generate, grade, then publish eval/results.json if the run is complete
 *   node eval/run.mjs generate --out dir   ask the models only (needs a key), writing one .tsx per answer
 *   node eval/run.mjs grade --in dir       grade a generated directory into dir/results.json and dir/diagnostics.json
 *   node eval/run.mjs publish --in dir     check dir/results.json is the whole matrix, then write eval/results.json
 *   node eval/run.mjs reference            grade the reference answers: every task must be passable
 *
 * Flags: --models anthropic:claude-sonnet-5-5,openai:gpt-5 (or EVAL_MODELS), --arms bare,skill,mcp, --tasks id,…,
 * --samples 1, --concurrency 4, --token-limit 4000000 (or EVAL_TOKEN_LIMIT). See eval/README.md.
 *
 * With no key at all it prints a notice and exits 0, so a fork or a run before the secrets exist stays green.
 * Answers are generated code only; no transcript is kept. Grading runs the generated code, so the grade step
 * runs in a child process whose environment carries no key, and each answer in a sandbox of its own (grade.mjs).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ARMS, openArm, taskPrompt } from './arms.mjs';
import { extractCode, gradeAll, messageFor, ROOT } from './grade.mjs';
import { PROVIDERS } from './providers.mjs';
import allTasks from './tasks.mjs';

export const DEFAULT_MODELS = 'anthropic:claude-sonnet-5-5,openai:gpt-5';
export const RESULTS_PATH = join(ROOT, 'eval/results.json');
const version = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
export const SCHEMA = 2;

/** The commit the harness runs from, so a generated directory can only be graded and published by the same one. */
export function revision() {
  const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  return git.status === 0 ? git.stdout.trim() : (process.env.GITHUB_SHA ?? null);
}

/** What generated a directory: the library version its prompts named and the MCP arm served, and the commit. */
export const generator = () => ({ version, revision: revision() });

export class BudgetExceeded extends Error {}

/** The run's token budget, shared by every conversation: checked before each request, charged after each response. */
export function createBudget(limit) {
  let spent = 0;
  const over = () => new BudgetExceeded(`stopped at ${spent} tokens, over the limit of ${limit}: no manifest was written.`);

  return {
    get spent() {
      return spent;
    },
    check() {
      if (spent >= limit) throw over();
    },
    charge(tokens) {
      spent += tokens;
      if (spent > limit) throw over();
    },
  };
}

/** `provider:model` pairs, refusing a provider the harness does not speak. */
export function parseModels(spec) {
  return spec
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [provider, ...rest] = entry.split(':');
      const model = rest.join(':');
      if (!PROVIDERS[provider] || !model)
        throw new Error(`"${entry}" is not provider:model with a provider of ${Object.keys(PROVIDERS).join(' or ')}.`);
      return { provider, model };
    });
}

/** The unbiased pass@1 estimate: per task the share of its samples that passed, averaged over tasks. */
export function passAt1(grades) {
  const byTask = new Map();
  for (const { task, pass } of grades) {
    const counts = byTask.get(task) ?? { passed: 0, total: 0 };
    counts.passed += pass ? 1 : 0;
    counts.total += 1;
    byTask.set(task, counts);
  }
  const shares = [...byTask.values()].map((counts) => counts.passed / counts.total);

  return shares.length ? shares.reduce((sum, share) => sum + share, 0) / shares.length : 0;
}

/**
 * The committed shape: one score per model and arm, and each task's verdict. A failure is published as its code
 * and the grader's fixed message for it, never as what the compiler or the answer said, so no generated text and
 * no generated code reaches it.
 */
export function summarize({ ranAt, answers, grades, samples, models, generatedBy }) {
  const rows = answers.map((answer, index) => ({ ...answer, ...grades[index] }));
  const scores = [];
  for (const { provider, model } of uniqueBy(rows, (row) => `${row.provider}:${row.model}`)) {
    for (const arm of ARMS) {
      const cell = rows.filter((row) => row.provider === provider && row.model === model && row.arm === arm.id);
      if (!cell.length) continue;

      const failures = {};
      for (const row of cell)
        for (const kind of new Set(row.failures.map((failure) => failure.kind))) failures[kind] = (failures[kind] ?? 0) + 1;
      scores.push({
        provider,
        model,
        arm: arm.id,
        passAt1: Math.round(passAt1(cell) * 1000) / 1000,
        passed: cell.filter((row) => row.pass).length,
        total: cell.length,
        failures,
        toolCalls: cell.reduce((sum, row) => sum + row.toolCalls, 0),
        inputTokens: cell.reduce((sum, row) => sum + row.inputTokens, 0),
        outputTokens: cell.reduce((sum, row) => sum + row.outputTokens, 0),
      });
    }
  }

  return {
    schema: SCHEMA,
    ranAt,
    library: generatedBy?.version ?? version,
    revision: generatedBy?.revision ?? null,
    taskCount: new Set(rows.map((row) => row.task)).size,
    samples,
    models: models ?? uniqueBy(rows, (row) => `${row.provider}:${row.model}`).map((row) => `${row.provider}:${row.model}`),
    scores,
    results: rows.map((row) => ({
      task: row.task,
      provider: row.provider,
      model: row.model,
      arm: row.arm,
      sample: row.sample,
      pass: row.pass,
      failures: uniqueBy(row.failures, (failure) => failure.code).map((failure) => ({
        kind: failure.kind,
        code: failure.code,
        message: messageFor(failure.code, allTasks) ?? 'unknown failure',
      })),
    })),
  };
}

function uniqueBy(items, key) {
  const seen = new Map();
  for (const item of items) if (!seen.has(key(item))) seen.set(key(item), item);
  return [...seen.values()];
}

const slug = (text) => text.replace(/[^a-z0-9.-]+/gi, '-');

/** Runs `work` over `items` with at most `limit` in flight. After the first failure nothing new starts, and it rethrows. */
async function pool(items, limit, work) {
  let next = 0;
  let failed;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (!failed && next < items.length) {
        try {
          await work(items[next++]);
        } catch (error) {
          failed ??= { error };
        }
      }
    }),
  );
  if (failed) throw failed.error;
}

function notice(message) {
  console.log(process.env.GITHUB_ACTIONS ? `::notice title=AI eval skipped::${message}` : `ℹ ${message}`);
}

export async function generate({ out, models, arms, tasks, samples, concurrency, tokenLimit }) {
  const runnable = models.filter((entry) => process.env[PROVIDERS[entry.provider].key]);
  for (const entry of models.filter((candidate) => !runnable.includes(candidate))) {
    notice(`${entry.provider}:${entry.model} skipped — ${PROVIDERS[entry.provider].key} is not set.`);
  }
  if (!runnable.length) {
    notice('No ANTHROPIC_API_KEY or OPENAI_API_KEY is set, so no model was asked and eval/results.json is unchanged.');
    return null;
  }

  mkdirSync(out, { recursive: true });
  const answers = [];
  const budget = createBudget(tokenLimit);

  for (const armId of arms) {
    const arm = await openArm(armId, ROOT);
    try {
      const jobs = runnable.flatMap((entry) =>
        tasks.flatMap((task) => Array.from({ length: samples }, (_, sample) => ({ ...entry, task, sample }))),
      );
      await pool(jobs, concurrency, async ({ provider, model, task, sample }) => {
        const reply = await PROVIDERS[provider].converse(model, {
          system: arm.system,
          prompt: taskPrompt(task, version),
          tools: arm.tools,
          callTool: arm.callTool,
          budget,
        });

        const code = extractCode(reply.text);
        const file = join(out, slug(`${provider}-${model}`), armId, `${task.id}-${sample}.tsx`);
        if (code) {
          mkdirSync(join(file, '..'), { recursive: true });
          writeFileSync(file, code);
        }
        answers.push({
          task: task.id,
          provider,
          model,
          arm: armId,
          sample,
          file: code ? relative(out, file) : null,
          toolCalls: reply.toolCalls,
          inputTokens: reply.inputTokens,
          outputTokens: reply.outputTokens,
        });
        console.log(`${code ? '·' : '∅'} ${provider}:${model} ${armId} ${task.id}#${sample}`);
      });
    } finally {
      await arm.close();
    }
  }

  const order = (answer) =>
    [answer.provider, answer.model, ARMS.findIndex((arm) => arm.id === answer.arm), answer.task, answer.sample].join('\u0000');
  answers.sort((a, b) => (order(a) < order(b) ? -1 : 1));
  if (budget.spent > tokenLimit)
    throw new BudgetExceeded(`${budget.spent} tokens is over the limit of ${tokenLimit}: no manifest was written.`);
  const manifest = {
    ranAt: new Date().toISOString().slice(0, 10),
    generator: generator(),
    // What was asked for, skipped models included, so a run missing one of them is never published as complete.
    models: models.map((entry) => `${entry.provider}:${entry.model}`),
    arms,
    tasks: tasks.map((task) => task.id),
    samples,
    answers,
  };
  writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\n${answers.length} answers in ${relative(ROOT, out)}, ${budget.spent.toLocaleString('en-US')} tokens.`);

  return manifest;
}

/**
 * Grades a generated directory into `directory/results.json` (the publishable shape) and `directory/diagnostics.json`
 * (every failure with what the compiler, the bundler or the answer said: kept in the ignored work directory). It
 * refuses a directory generated by another version or commit, whose prompts and MCP server were not these.
 */
export async function grade(directory) {
  const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'));
  const here = generator();
  if (manifest.generator?.version !== here.version || manifest.generator?.revision !== here.revision) {
    throw new Error(
      `${relative(ROOT, directory)} was generated by @box-kite/react ${manifest.generator?.version ?? '?'} at ${manifest.generator?.revision ?? 'an unknown commit'}, ` +
        `but this checkout is ${here.version} at ${here.revision ?? 'an unknown commit'}. Grade it from the commit that generated it.`,
    );
  }

  const byId = new Map(allTasks.map((task) => [task.id, task]));
  const grades = await gradeAll(
    manifest.answers.map((answer) => ({ task: byId.get(answer.task), path: answer.file && join(directory, answer.file) })),
    { workDirectory: join(directory, '.grading') },
  );
  const results = summarize({
    ranAt: manifest.ranAt,
    answers: manifest.answers,
    grades,
    samples: manifest.samples,
    models: manifest.models,
    generatedBy: manifest.generator,
  });
  writeFileSync(join(directory, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);
  writeFileSync(
    join(directory, 'diagnostics.json'),
    `${JSON.stringify(
      manifest.answers.map((answer, index) => ({
        task: answer.task,
        model: answer.model,
        arm: answer.arm,
        sample: answer.sample,
        ...grades[index],
      })),
      null,
      2,
    )}\n`,
  );

  console.log(`\nAI eval — @box-kite/react ${results.library}, ${results.taskCount} tasks, ${results.ranAt}`);
  console.table(
    results.scores.map((score) => ({
      model: score.model,
      arm: score.arm,
      'pass@1': score.passAt1,
      passed: `${score.passed}/${score.total}`,
    })),
  );
  console.log(
    `Wrote ${relative(ROOT, join(directory, 'results.json'))}; the compiler's and the answers' own words are in diagnostics.json.`,
  );

  return results;
}

/**
 * What keeps a graded run from being published: every requested model (at least two), every arm, every task and
 * every sample, each exactly once, from a known commit. An empty list means the run is the whole benchmark.
 */
export function incomplete(results) {
  const problems = [];
  if (results.schema !== SCHEMA) problems.push(`schema ${results.schema}, not ${SCHEMA}`);
  if (!results.revision) problems.push('no commit recorded');
  const models = Array.isArray(results.models) ? results.models : [];
  if (new Set(models).size < 2) problems.push(`${new Set(models).size} model(s); the benchmark is at least two`);
  if (!Number.isInteger(results.samples) || results.samples < 1) problems.push('no sample count');

  const seen = new Map();
  for (const result of results.results ?? []) {
    const key = [`${result.provider}:${result.model}`, result.arm, result.task, result.sample].join(' ');
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  let missing = 0;
  let expected = 0;
  for (const model of models)
    for (const arm of ARMS)
      for (const task of allTasks)
        for (let sample = 0; sample < results.samples; sample += 1) {
          expected += 1;
          if (seen.get([model, arm.id, task.id, sample].join(' ')) !== 1) missing += 1;
        }
  if (missing) problems.push(`${missing} of ${expected} answers missing or duplicated`);
  if (seen.size !== expected) problems.push(`${seen.size} distinct answers where ${expected} were expected`);
  if (results.taskCount !== allTasks.length) problems.push(`${results.taskCount} tasks, not ${allTasks.length}`);

  return problems;
}

/**
 * Writes a graded run to eval/results.json, only if it is the whole matrix. Every failure message is written
 * again from its code, and an unknown code is refused, so nothing but the grader's own words is published.
 */
export function publish(directory, resultsPath = RESULTS_PATH) {
  const results = JSON.parse(readFileSync(join(directory, 'results.json'), 'utf8'));
  const problems = incomplete(results);
  if (problems.length) {
    throw new Error(
      `Not published: a partial run (${problems.join('; ')}). It stays in ${relative(ROOT, directory)} for diagnosis; eval/results.json is unchanged.`,
    );
  }
  for (const result of results.results) {
    result.failures = result.failures.map(({ kind, code }) => {
      const message = messageFor(code, allTasks);
      if (!message) throw new Error(`Not published: "${code}" is not a failure the grader writes.`);
      return { kind, code, message };
    });
  }
  writeFileSync(resultsPath, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`Published ${relative(ROOT, resultsPath)}.`);

  return results;
}

async function reference(tasks) {
  const grades = await gradeAll(tasks.map((task) => ({ task, path: join(ROOT, 'eval/reference', `${task.id}.tsx`) })));
  const failed = grades.map((result, index) => ({ ...result, task: tasks[index].id })).filter((result) => !result.pass);
  for (const result of failed)
    console.error(`✖ ${result.task}\n${result.failures.map((failure) => `  ${failure.kind}: ${failure.message}`).join('\n')}`);
  console.log(`${grades.length - failed.length}/${grades.length} reference answers pass.`);

  return failed.length === 0;
}

/** The environment a grading child gets: nothing that looks like a credential, since it runs generated code. */
const scrubbedEnvironment = () =>
  Object.fromEntries(Object.entries(process.env).filter(([name]) => !/KEY|TOKEN|SECRET|PASSWORD/i.test(name)));

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      models: { type: 'string', default: process.env.EVAL_MODELS || DEFAULT_MODELS },
      arms: { type: 'string', default: ARMS.map((arm) => arm.id).join(',') },
      tasks: { type: 'string' },
      samples: { type: 'string', default: '1' },
      concurrency: { type: 'string', default: '4' },
      'token-limit': { type: 'string', default: process.env.EVAL_TOKEN_LIMIT || '4000000' },
      out: { type: 'string' },
      in: { type: 'string' },
    },
  });
  const command = positionals[0] ?? 'all';
  const wanted = values.tasks?.split(',');
  const tasks = wanted ? allTasks.filter((task) => wanted.includes(task.id)) : allTasks;
  const arms = values.arms.split(',').filter(Boolean);
  for (const arm of arms) if (!ARMS.some((known) => known.id === arm)) throw new Error(`No arm called "${arm}".`);

  if (command === 'reference') {
    process.exitCode = (await reference(tasks)) ? 0 : 1;
    return;
  }
  if (command === 'grade' || command === 'publish') {
    if (!values.in) throw new Error(`${command} needs --in <directory>, the one generate wrote.`);
    if (command === 'grade') await grade(resolve(values.in));
    else publish(resolve(values.in));
    return;
  }
  if (command !== 'generate' && command !== 'all')
    throw new Error(`Unknown command "${command}": all, generate, grade, publish or reference.`);

  const out = resolve(values.out ?? join(ROOT, 'eval/.work', new Date().toISOString().replace(/[:.]/g, '-')));
  const manifest = await generate({
    out,
    models: parseModels(values.models),
    arms,
    tasks,
    samples: Math.max(1, Number(values.samples)),
    concurrency: Math.max(1, Number(values.concurrency)),
    tokenLimit: Number(values['token-limit']),
  });
  if (!manifest || command === 'generate') return;

  const child = spawnSync(process.execPath, [import.meta.filename, 'grade', '--in', out], { stdio: 'inherit', env: scrubbedEnvironment() });
  if (child.status !== 0) {
    process.exitCode = child.status ?? 1;
    return;
  }
  publish(out);
}

if (import.meta.filename === resolve(process.argv[1] ?? '')) {
  main().catch((error) => {
    console.error(`\n✖ ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
