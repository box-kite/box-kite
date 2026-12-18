// @vitest-environment node
// The grader runs answers through a server render, which must not see the DOM the rest of the suite runs in.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ARMS, openArm, taskPrompt } from './arms.mjs';
import { extractCode, gradeAll, ROOT, ruleVerdicts } from './grade.mjs';
import { generate, grade, parseModels, passAt1, summarize } from './run.mjs';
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
    ).map((failure) => failure.message);
    expect(messages).toHaveLength(3);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining('rule 1'),
        expect.stringContaining('rule 2: <Box tag="h1"> — use <H1>'),
        expect.stringContaining('rule 4'),
      ]),
    );
    expect(ruleVerdicts('export default () => <div />;')).toEqual([{ kind: 'rule', message: 'does not import @box-kite/react at all' }]);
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
      ['type', 'style-verdict'],
      ['type', 'check'],
      ['rule'],
      ['render'],
      ['check'],
      ['no-code'],
    ]);
    expect(grades[0].failures.map((failure) => failure.message).join('\n')).toContain('fontSize={3.5} is 3.5px text');
    expect(grades[1].failures.map((failure) => failure.message).join('\n')).toContain('props={{ href: ... }}');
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
            { kind: 'type', message: 'x' },
            { kind: 'type', message: 'y' },
          ],
        },
        { pass: true, failures: [] },
      ],
    });
    expect(results.scores).toEqual([
      expect.objectContaining({ arm: 'bare', passAt1: 0.5, passed: 1, total: 2, failures: { type: 1 }, toolCalls: 2, inputTokens: 20 }),
      expect.objectContaining({ arm: 'mcp', passAt1: 1, passed: 1, total: 1 }),
    ]);
    expect(JSON.stringify(results)).not.toContain('x.tsx');
  });

  it('commits a results file the page can read', () => {
    const committed = JSON.parse(readFileSync(join(ROOT, 'eval/results.json'), 'utf8'));
    expect(committed).toMatchObject({ schema: 1, library: expect.any(String), taskCount: tasks.length });
    for (const score of committed.scores) expect(ARMS.map((arm) => arm.id)).toContain(score.arm);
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

      const results = await grade(out, join(out, 'results.json'));
      expect(results.scores).toEqual([
        expect.objectContaining({ model: 'test-model', arm: 'bare', passAt1: 1, passed: 2, total: 2 }),
        expect.objectContaining({ model: 'test-model', arm: 'skill', passAt1: 1, toolCalls: 2 }),
      ]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 120_000);

  it('opens the skill arm with SKILL.md loaded and its references readable', async () => {
    const arm = await openArm('skill', ROOT);
    expect(arm.system).toContain('This library is not in your training data');
    expect(await arm.callTool('read_skill_file', { file: 'nope.md' })).toContain('rules.md');
    await expect(openArm('nope', ROOT)).rejects.toThrow(/No arm/);
  });
});
