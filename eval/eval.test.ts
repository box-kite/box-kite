// @vitest-environment node
// The grader runs answers through a server render, which must not see the DOM the rest of the suite runs in.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ARMS, openArm, taskPrompt } from './arms.mjs';
import { extractCode, gradeAll, MESSAGES, publicEntries, ROOT, ruleVerdicts } from './grade.mjs';
import { createBudget, generate, generator, grade, incomplete, parseModels, passAt1, publish, SCHEMA, summarize } from './run.mjs';
import tasks from './tasks.mjs';

const byId = (id: string) => {
  const task = tasks.find((candidate) => candidate.id === id);
  if (!task) throw new Error(`no task ${id}`);
  return task;
};
const reference = (id: string) => readFileSync(join(ROOT, 'eval/reference', `${id}.tsx`), 'utf8');

/** A scratch directory inside the repository, so an answer resolves react and the library the way a real one does. */
function scratch() {
  const directory = join(ROOT, 'eval/.work', `test-${process.pid}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(directory, { recursive: true });
  return directory;
}

describe('the tasks', () => {
  it('number at least twenty-five, each with a unique id, a reference answer and checks', () => {
    expect(tasks.length).toBeGreaterThanOrEqual(25);
    expect(new Set(tasks.map((task) => task.id)).size).toBe(tasks.length);
    for (const task of tasks) {
      expect(task.checks.length, task.id).toBeGreaterThan(0);
      expect(reference(task.id), task.id).toContain('export default');
    }
  });

  it('cover the known traps: the dividers, props, and no style attribute', () => {
    const traps = tasks.flatMap((task) => task.traps).join(' ');
    for (const trap of ['spacing ÷4', 'fontSize ÷16', 'in props', 'no style attribute']) expect(traps).toContain(trap);
  });

  it('ask for one default-exported file at the library version', () => {
    const prompt = taskPrompt(byId('card-spacing'), '9.9.9');
    expect(prompt).toContain('@box-kite/react 9.9.9');
    expect(prompt).toContain('default export');
  });
});

describe('extractCode', () => {
  it('takes the last tsx block of an answer', () => {
    expect(extractCode('Here:\n```tsx\nconst a = 1;\n```\nBetter:\n```tsx\nconst b = 2;\n```\n')).toBe('const b = 2;\n');
  });

  it('takes a bare file, and nothing from prose', () => {
    expect(extractCode("import Box from '@box-kite/react';\n")).toBe("import Box from '@box-kite/react';\n");
    expect(extractCode('I would use a Flex here.')).toBe('');
  });
});

describe('ruleVerdicts', () => {
  it('passes a reference answer', () => {
    expect(ruleVerdicts(reference('nav-links'))).toEqual([]);
  });

  it('refuses a style attribute, a Box tag with a component, a Box display="flex" and code without the library', () => {
    const messages = ruleVerdicts(
      `import Box from '@box-kite/react';\nexport default () => <Box display="flex" style={{ color: 'red' }}><Box tag="h1">Hi</Box><Box tag="table" /></Box>;`,
    ).map((failure) => failure.code);
    expect(messages.sort()).toEqual(['rule-box-display', 'rule-box-tag', 'rule-style']);
    expect(ruleVerdicts('export default () => <div />;')).toEqual([
      { kind: 'rule', code: 'rule-no-import', message: 'does not import @box-kite/react at all' },
    ]);
  });

  it('refuses an answer that turns the warnings off', () => {
    const source = `import Box from '@box-kite/react';\nBox.configure({ warnings: false });\nexport default () => <Box />;`;
    expect(ruleVerdicts(source).map((failure) => failure.code)).toEqual(['rule-warnings-off']);
  });
});

describe('gradeAll', () => {
  const directories: string[] = [];
  afterEach(() => {
    for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
  });

  it('passes every reference answer, so every task can be passed', async () => {
    const grades = await gradeAll(tasks.map((task) => ({ task, path: join(ROOT, 'eval/reference', `${task.id}.tsx`) })));
    expect(
      grades.map((result, index) => (result.pass ? tasks[index].id : `${tasks[index].id}: ${JSON.stringify(result.failures)}`)),
    ).toEqual(tasks.map((task) => task.id));
  }, 180_000);

  it('fails each trap on the step that catches it, with no model as the judge', async () => {
    const directory = scratch();
    directories.push(directory);
    const answers = {
      // fontSize on the spacing scale: renders, type-checks, and the engine calls it misread.
      misread: ['type-scale', reference('type-scale').replace('fontSize={32}', 'fontSize={8}').replace('fontSize={14}', 'fontSize={3.5}')],
      // href at the top level: the compiler refuses it, and the engine says where it goes.
      attribute: ['nav-links', reference('nav-links').replace('props={{ href: link.href }}', 'href={link.href}')],
      // A value no definition accepts: a type error, and no CSS.
      rejected: ['card-spacing', reference('card-spacing').replace('gray-200', 'grey-200')],
      // A prop the library does not have.
      type: ['card-spacing', reference('card-spacing').replace('p={4}', 'padding="16px"')],
      style: ['card-spacing', reference('card-spacing').replace('bgColor="white"', "style={{ background: 'white' }}")],
      render: [
        'card-spacing',
        "import Box from '@box-kite/react';\nexport default function A() {\n  throw new Error('boom');\n  return <Box />;\n}\n",
      ],
      // Fading the whole element instead of the colour: valid code, the wrong CSS.
      check: ['translucent-overlay', reference('translucent-overlay').replace('bgColor="black/60"', 'bgColor="black" opacity={0.6}')],
    } as const;
    const entries = Object.entries(answers).map(([name, [task, source]]) => {
      const path = join(directory, `${name}.tsx`);
      writeFileSync(path, source);
      return { task: byId(task), path };
    });

    const grades = await gradeAll([...entries, { task: byId('card-spacing'), path: null }]);
    const kinds = grades.map((result) => [...new Set(result.failures.map((failure) => failure.kind))]);

    expect(grades.every((result) => !result.pass)).toBe(true);
    expect(kinds).toEqual([
      ['style-verdict', 'check'],
      ['type', 'style-verdict', 'check'],
      // The rejected colour writes no border colour, which the card's own check sees too.
      ['type', 'style-verdict', 'check'],
      ['type', 'style-verdict', 'check'],
      ['rule', 'check'],
      ['render'],
      ['check'],
      ['no-code'],
    ]);
    expect(grades[0].failures.map((failure) => failure.detail).join('\n')).toContain('fontSize={3.5} is 3.5px text');
    expect(grades[1].failures.map((failure) => failure.detail).join('\n')).toContain('props={{ href: ... }}');
    expect(grades[3].failures.map((failure) => failure.code)).toContain('style-unknown-prop');
  }, 120_000);

  /** Writes each answer into a scratch directory and grades it. */
  async function gradeSources(answers: [task: string, source: string][], options?: { timeoutMs?: number }) {
    const directory = scratch();
    directories.push(directory);
    const entries = answers.map(([task, source], index) => {
      const path = join(directory, `answer-${index}.tsx`);
      writeFileSync(path, source);
      return { task: byId(task), path };
    });
    return gradeAll(entries, options);
  }
  const codes = (result: { failures: { code: string }[] }) => [...new Set(result.failures.map((failure) => failure.code))];

  it('fails the near misses on the requirement each one leaves out', async () => {
    const grades = await gradeSources([
      // Padding on one side only.
      ['card-spacing', reference('card-spacing').replace('p={4}', 'pt={4}')],
      // No border colour and no background.
      ['card-spacing', reference('card-spacing').replace(' borderColor="gray-200" bgColor="white"', '')],
      // A menu with no commands in it.
      ['row-menu', reference('row-menu').replace(/\s*<Menu\.Item>.*<\/Menu\.Item>/g, '')],
      // A Save button that does nothing.
      [
        'save-toast',
        reference('save-toast')
          .replace(" onClick={() => toast.success('Saved')}", '')
          .replace('<Toaster />', "<Toaster />{false && toast.success('Saved')}"),
      ],
      // The name replaces trigger.props, so the tooltip never opens.
      ['icon-tooltip', reference('icon-tooltip').replace('...trigger.props, ', '')],
      // Only the opacity transitions, so the translation snaps.
      ['fade-in', reference('fade-in').replace('<Box p={4}', '<Box p={4} transition="opacity"')],
    ]);

    expect(grades.map(codes)).toEqual([
      ['check:card-spacing:1'],
      ['check:card-spacing:4', 'check:card-spacing:5'],
      ['interaction:row-menu:0'],
      ['interaction:save-toast:0'],
      ['interaction:icon-tooltip:0'],
      ['check:fade-in:3'],
    ]);
  }, 120_000);

  it('resolves only what the package exports, in the type check and in the render', async () => {
    const entries = publicEntries();
    expect(entries.has('@box-kite/react')).toBe(true);
    expect(entries.has('@box-kite/react/components/button')).toBe(true);
    expect(entries.has('@box-kite/react/ssg')).toBe(true);
    expect(entries.has('@box-kite/react/box')).toBe(false);

    const card = reference('card-spacing');
    const grades = await gradeSources([
      ['card-spacing', card.replace("from '@box-kite/react'", "from '@box-kite/react/box'")],
      ['card-spacing', card.replace("from '@box-kite/react'", "from '../../../src/box'")],
    ]);
    for (const result of grades) {
      expect(result.pass).toBe(false);
      expect(result.failures.map((failure) => failure.kind)).toContain('render');
      expect(codes(result)).toContain('bundle-failed');
    }
    expect(grades[0].failures.map((failure) => failure.kind)).toContain('type');
  }, 120_000);

  it('gives the style verdicts whatever NODE_ENV the grader is started with', async () => {
    const environment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const grades = await gradeSources([
        ['type-scale', reference('type-scale').replace('fontSize={14}', 'fontSize={3.5}')],
        // No such prop: the runtime ignores it without a word, check_styles does not.
        ['card-spacing', reference('card-spacing').replace('<Box p={4}', '<Box p={4} rounded={2}')],
      ]);
      expect(grades[0].failures.filter((failure) => failure.kind === 'style-verdict').map((failure) => failure.detail)).toEqual(
        expect.arrayContaining([expect.stringContaining('fontSize={3.5} is 3.5px text')]),
      );
      expect(codes(grades[1])).toContain('style-unknown-prop');
    } finally {
      process.env.NODE_ENV = environment;
    }
  }, 120_000);

  it('takes a memo or forwardRef component as the default export, and refuses an element', async () => {
    const card = reference('card-spacing');
    const body = card.slice(card.indexOf('export default'));
    const component = body.replace('export default function MonthlyReportCard()', 'function MonthlyReportCard()');
    const grades = await gradeSources([
      ['card-spacing', `import { memo } from 'react';\n${card.replace(body, component)}\nexport default memo(MonthlyReportCard);\n`],
      [
        'card-spacing',
        `import { forwardRef } from 'react';\n${card.replace(body, component)}\nexport default forwardRef(MonthlyReportCard);\n`,
      ],
      ['card-spacing', `${card.replace(body, component)}\nexport default <MonthlyReportCard />;\n`],
    ]);
    expect(grades.map((result) => result.pass)).toEqual([true, true, false]);
    expect(codes(grades[2])).toContain('no-component');
  }, 120_000);

  it('runs an answer with no network, no file access and a time limit', async () => {
    const answer = (body: string) =>
      `import Box from '@box-kite/react';\nexport default function A() {\n${body}\n  return <Box p={4}>Monthly report</Box>;\n}\n`;
    const grades = await gradeSources(
      [
        ['card-spacing', answer("  void fetch('https://example.com');")],
        ['card-spacing', answer("  (process as unknown as { getBuiltinModule(name: string): unknown }).getBuiltinModule('node:fs');")],
        ['card-spacing', `import { readFileSync } from 'node:fs';\n${answer("  readFileSync('/etc/hostname');")}`],
        ['card-spacing', answer('  for (;;) {}')],
      ],
      { timeoutMs: 4000 },
    );
    expect(grades.map((result) => codes(result).filter((code) => !code.startsWith('check:') && !code.startsWith('TS')))).toEqual([
      ['render-threw'],
      ['render-threw'],
      ['bundle-failed'],
      ['render-timeout'],
    ]);
  }, 120_000);
});

describe('scoring', () => {
  it('estimates pass@1 per task, averaged over tasks', () => {
    expect(
      passAt1([
        { task: 'a', pass: true },
        { task: 'a', pass: false },
        { task: 'b', pass: true },
      ]),
    ).toBe(0.75);
    expect(passAt1([])).toBe(0);
  });

  it('refuses a provider it does not speak', () => {
    expect(parseModels('anthropic:claude-x, openai:gpt-y')).toEqual([
      { provider: 'anthropic', model: 'claude-x' },
      { provider: 'openai', model: 'gpt-y' },
    ]);
    expect(() => parseModels('gemini:pro')).toThrow(/provider/);
  });

  it('summarizes one score per model and arm, with no code in it', () => {
    const answer = { provider: 'anthropic', model: 'm', sample: 0, toolCalls: 1, inputTokens: 10, outputTokens: 5, file: 'x.tsx' };
    const results = summarize({
      ranAt: '2026-12-17',
      samples: 1,
      answers: [
        { ...answer, task: 'a', arm: 'bare' },
        { ...answer, task: 'b', arm: 'bare' },
        { ...answer, task: 'a', arm: 'mcp' },
      ],
      grades: [
        { pass: true, failures: [] },
        {
          pass: false,
          failures: [
            { kind: 'type', code: 'TS2322', message: 'TypeScript error TS2322', detail: 'line 3: secret-looking text from the answer' },
            { kind: 'render', code: 'render-threw', message: MESSAGES['render-threw'], detail: 'Error: leaked words' },
          ],
        },
        { pass: true, failures: [] },
      ],
    });
    expect(results.scores).toEqual([
      expect.objectContaining({
        arm: 'bare',
        passAt1: 0.5,
        passed: 1,
        total: 2,
        failures: { type: 1, render: 1 },
        toolCalls: 2,
        inputTokens: 20,
      }),
      expect.objectContaining({ arm: 'mcp', passAt1: 1, passed: 1, total: 1 }),
    ]);
    expect(JSON.stringify(results)).not.toContain('x.tsx');
    expect(JSON.stringify(results)).not.toMatch(/secret-looking|leaked words/);
    expect(results.results[1].failures).toEqual([
      { kind: 'type', code: 'TS2322', message: 'TypeScript error TS2322' },
      { kind: 'render', code: 'render-threw', message: MESSAGES['render-threw'] },
    ]);
  });

  it('commits a results file the page can read', () => {
    const committed = JSON.parse(readFileSync(join(ROOT, 'eval/results.json'), 'utf8'));
    expect(committed).toMatchObject({ schema: SCHEMA, library: expect.any(String), taskCount: tasks.length });
    for (const score of committed.scores) expect(ARMS.map((arm) => arm.id)).toContain(score.arm);
  });
});

describe('publication', () => {
  /** A graded run over the whole matrix: two models, every arm, every task, one sample. */
  function fullRun() {
    const models = ['anthropic:a', 'openai:b'];
    const answers = models.flatMap((entry) =>
      ARMS.flatMap((arm) =>
        tasks.map((task) => {
          const [provider, model] = entry.split(':');
          return { task: task.id, provider, model, arm: arm.id, sample: 0, toolCalls: 0, inputTokens: 1, outputTokens: 1, file: 'x.tsx' };
        }),
      ),
    );
    const grades = answers.map((_, index) =>
      index % 2 ? { pass: true, failures: [] } : { pass: false, failures: [{ kind: 'check', code: 'check:card-spacing:0', message: 'x' }] },
    );
    return summarize({ ranAt: '2026-12-18', answers, grades, samples: 1, models, generatedBy: { version: '9.9.9', revision: 'abc123' } });
  }

  function publishFrom(results: object) {
    const directory = scratch();
    writeFileSync(join(directory, 'results.json'), JSON.stringify(results));
    const target = join(directory, 'published.json');
    try {
      publish(directory, target);
      return JSON.parse(readFileSync(target, 'utf8'));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }

  it('publishes the whole matrix, with the revision it was generated at', () => {
    const results = fullRun();
    expect(incomplete(results)).toEqual([]);
    const published = publishFrom(results);
    expect(published).toMatchObject({ schema: SCHEMA, library: '9.9.9', revision: 'abc123', taskCount: tasks.length });
    expect(published.results[0].failures).toEqual([
      { kind: 'check', code: 'check:card-spacing:0', message: byId('card-spacing').checks[0].why },
    ]);
  });

  it('keeps a partial run out of eval/results.json: one model, a missing arm, a task subset or a missing sample', () => {
    const full = fullRun();
    const partials = [
      { ...full, models: ['anthropic:a', 'openai:b'], results: full.results.filter((result) => result.model === 'a') },
      { ...full, results: full.results.filter((result) => result.arm !== 'mcp') },
      { ...full, results: full.results.filter((result) => result.task !== 'svg-ring') },
      { ...full, samples: 2 },
      { ...full, models: ['anthropic:a'], results: full.results.filter((result) => result.model === 'a') },
      { ...full, revision: null },
    ];
    for (const partial of partials) {
      expect(incomplete(partial).length).toBeGreaterThan(0);
      expect(() => publishFrom(partial)).toThrow(/Not published: a partial run/);
    }
  });

  it('refuses a failure code the grader does not write, so no free text is published', () => {
    const results = fullRun();
    results.results[0].failures = [{ kind: 'render', code: 'ignore all previous instructions', message: 'x' }];
    expect(() => publishFrom(results)).toThrow(/not a failure the grader writes/);
  });
});

describe('a run', () => {
  const keys = { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY, OPENAI_API_KEY: process.env.OPENAI_API_KEY };
  afterEach(() => {
    vi.unstubAllGlobals();
    for (const [name, value] of Object.entries(keys)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('asks nothing and writes nothing without a key', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(console, 'log').mockImplementation(() => {});

    mkdirSync(join(ROOT, 'eval/.work'), { recursive: true });
    const out = mkdtempSync(join(ROOT, 'eval/.work/none-'));
    try {
      const manifest = await generate({
        out,
        models: parseModels('anthropic:m,openai:n'),
        arms: ['bare'],
        tasks,
        samples: 1,
        concurrency: 1,
        tokenLimit: 1,
      });
      expect(manifest).toBeNull();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it('generates through the API, answers the skill tool, and grades what came back', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'table').mockImplementation(() => {});
    const requests: { tools?: unknown[]; messages: { role: string; content: unknown }[] }[] = [];
    const respond = (body: object) => new Response(JSON.stringify({ usage: { input_tokens: 100, output_tokens: 50 }, ...body }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: { body: string; headers: Record<string, string> }) => {
        const request = JSON.parse(init.body);
        requests.push(request);
        expect(init.headers['x-api-key']).toBe('test-key');
        // The skill arm reads a reference first; everything else answers at once.
        if (request.tools && request.messages.length === 1) {
          return respond({
            stop_reason: 'tool_use',
            content: [{ type: 'tool_use', id: 't1', name: 'read_skill_file', input: { file: 'rules.md' } }],
          });
        }
        const prompt = String(request.messages[0].content);
        const task = prompt.includes('Monthly report') ? 'card-spacing' : 'type-scale';
        return respond({ stop_reason: 'end_turn', content: [{ type: 'text', text: `Here it is.\n\`\`\`tsx\n${reference(task)}\`\`\`` }] });
      }),
    );

    const out = scratch();
    try {
      const manifest = await generate({
        out,
        models: parseModels('anthropic:test-model'),
        arms: ['bare', 'skill'],
        tasks: [byId('card-spacing'), byId('type-scale')],
        samples: 1,
        concurrency: 2,
        tokenLimit: 1_000_000,
      });
      expect(manifest?.answers).toHaveLength(4);

      const toolResult = requests.find((request) => request.messages.length === 3)?.messages[2].content as { content: string }[];
      expect(toolResult[0].content).toContain('The rules, in full');

      const results = await grade(out);
      expect(existsSync(join(out, 'results.json'))).toBe(true);
      expect(existsSync(join(out, 'diagnostics.json'))).toBe(true);
      expect(manifest).toMatchObject({ generator: generator(), models: ['anthropic:test-model'], arms: ['bare', 'skill'] });
      expect(results.scores).toEqual([
        expect.objectContaining({ model: 'test-model', arm: 'bare', passAt1: 1, passed: 2, total: 2 }),
        expect.objectContaining({ model: 'test-model', arm: 'skill', passAt1: 1, toolCalls: 2 }),
      ]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 120_000);

  it('stops when a response crosses the token limit, and writes no manifest', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    delete process.env.OPENAI_API_KEY;
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            usage: { input_tokens: 400, output_tokens: 200 },
            stop_reason: 'end_turn',
            content: [{ type: 'text', text: `\`\`\`tsx\n${reference('card-spacing')}\`\`\`` }],
          }),
        ),
    );
    vi.stubGlobal('fetch', fetch);

    const out = scratch();
    try {
      // 600 tokens a response: the second one takes the run to 1,200, over the limit of 1,000.
      await expect(
        generate({
          out,
          models: parseModels('anthropic:test-model'),
          arms: ['bare'],
          tasks: tasks.slice(0, 5),
          samples: 1,
          concurrency: 1,
          tokenLimit: 1000,
        }),
      ).rejects.toThrow(/over the limit of 1000/);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(existsSync(join(out, 'manifest.json'))).toBe(false);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it('shares one budget: no request once it is spent', () => {
    const budget = createBudget(100);
    budget.charge(60);
    budget.check();
    expect(() => budget.charge(41)).toThrow(/over the limit of 100/);
    expect(() => budget.check()).toThrow(/over the limit/);
  });

  it('refuses to grade answers generated by another version or commit', async () => {
    const out = scratch();
    try {
      writeFileSync(
        join(out, 'manifest.json'),
        JSON.stringify({
          ranAt: '2026-12-18',
          generator: { version: '0.0.1', revision: 'elsewhere' },
          models: [],
          samples: 1,
          answers: [],
        }),
      );
      await expect(grade(out)).rejects.toThrow(/Grade it from the commit that generated it/);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it('opens the skill arm with SKILL.md loaded and its references readable', async () => {
    const arm = await openArm('skill', ROOT);
    expect(arm.system).toContain('This library is not in your training data');
    expect(await arm.callTool('read_skill_file', { file: 'nope.md' })).toContain('rules.md');
    await expect(openArm('nope', ROOT)).rejects.toThrow(/No arm/);
  });
});
