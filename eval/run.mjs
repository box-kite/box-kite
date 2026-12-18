/**
 * The first-time-right eval: each task, asked of each model in each arm, graded by the library's own judgement.
 *
 *   node eval/run.mjs                      generate, then grade, then write eval/results.json
 *   node eval/run.mjs generate --out dir   ask the models only (needs a key), writing one .tsx per answer
 *   node eval/run.mjs grade --in dir       grade a generated directory and write eval/results.json
 *   node eval/run.mjs reference            grade the reference answers: every task must be passable
 *
 * Flags: --models anthropic:claude-sonnet-5-5,openai:gpt-5 (or EVAL_MODELS), --arms bare,skill,mcp, --tasks id,…,
 * --samples 1, --concurrency 4, --token-limit 4000000 (or EVAL_TOKEN_LIMIT). See eval/README.md.
 *
 * With no key at all it prints a notice and exits 0, so a fork or a run before the secrets exist stays green.
 * Answers are generated code only; no transcript is kept. Grading runs the generated code, so it runs in a
 * child process whose environment carries no key.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ARMS, openArm, taskPrompt } from './arms.mjs';
import { extractCode, gradeAll, ROOT } from './grade.mjs';
import { PROVIDERS } from './providers.mjs';
import allTasks from './tasks.mjs';

export const DEFAULT_MODELS = 'anthropic:claude-sonnet-5-5,openai:gpt-5';
export const RESULTS_PATH = join(ROOT, 'eval/results.json');
const version = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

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

/** The committed shape: one score per model and arm, and each task's verdict, with no generated code in it. */
export function summarize({ ranAt, answers, grades, samples }) {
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
    schema: 1,
    ranAt,
    library: version,
    taskCount: new Set(rows.map((row) => row.task)).size,
    samples,
    scores,
    results: rows.map((row) => ({
      task: row.task,
      provider: row.provider,
      model: row.model,
      arm: row.arm,
      sample: row.sample,
      pass: row.pass,
      // Messages are the grader's own words, a compiler's or the engine's; capped, since a type error can quote a whole union.
      failures: row.failures.map((failure) => ({ kind: failure.kind, message: failure.message.slice(0, 240) })),
    })),
  };
}

function uniqueBy(items, key) {
  const seen = new Map();
  for (const item of items) if (!seen.has(key(item))) seen.set(key(item), item);
  return [...seen.values()];
}

const slug = (text) => text.replace(/[^a-z0-9.-]+/gi, '-');

/** Runs `work` over `items` with at most `limit` in flight. */
async function pool(items, limit, work) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await work(items[next++]);
    }),
  );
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
  let tokens = 0;

  for (const armId of arms) {
    const arm = await openArm(armId, ROOT);
    try {
      const jobs = runnable.flatMap((entry) =>
        tasks.flatMap((task) => Array.from({ length: samples }, (_, sample) => ({ ...entry, task, sample }))),
      );
      await pool(jobs, concurrency, async ({ provider, model, task, sample }) => {
        if (tokens > tokenLimit)
          throw new Error(`stopped at ${tokens} tokens, over the limit of ${tokenLimit}: nothing was written to results.json.`);

        const reply = await PROVIDERS[provider].converse(model, {
          system: arm.system,
          prompt: taskPrompt(task, version),
          tools: arm.tools,
          callTool: arm.callTool,
        });
        tokens += reply.inputTokens + reply.outputTokens;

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
  const manifest = { ranAt: new Date().toISOString().slice(0, 10), samples, answers };
  writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\n${answers.length} answers in ${relative(ROOT, out)}, ${tokens.toLocaleString('en-US')} tokens.`);

  return manifest;
}

export async function grade(directory, resultsPath = RESULTS_PATH) {
  const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'));
  const byId = new Map(allTasks.map((task) => [task.id, task]));
  const grades = await gradeAll(
    manifest.answers.map((answer) => ({ task: byId.get(answer.task), path: answer.file && join(directory, answer.file) })),
  );
  const results = summarize({ ranAt: manifest.ranAt, answers: manifest.answers, grades, samples: manifest.samples });
  writeFileSync(resultsPath, `${JSON.stringify(results, null, 2)}\n`);

  console.log(`\nAI eval — @box-kite/react ${results.library}, ${results.taskCount} tasks, ${results.ranAt}`);
  console.table(
    results.scores.map((score) => ({
      model: score.model,
      arm: score.arm,
      'pass@1': score.passAt1,
      passed: `${score.passed}/${score.total}`,
    })),
  );
  console.log(`Wrote ${relative(ROOT, resultsPath)}.`);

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
  if (command === 'grade') {
    if (!values.in) throw new Error('grade needs --in <directory>, the one generate wrote.');
    await grade(resolve(values.in));
    return;
  }
  if (command !== 'generate' && command !== 'all') throw new Error(`Unknown command "${command}": all, generate, grade or reference.`);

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
  process.exitCode = child.status ?? 1;
}

if (import.meta.filename === resolve(process.argv[1] ?? '')) {
  main().catch((error) => {
    console.error(`\n✖ ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
