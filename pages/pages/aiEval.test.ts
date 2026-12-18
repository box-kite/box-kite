import { describe, expect, it } from 'vitest';
import { ARMS, EvalResults, evalResults, failureSummary, percent, scoreRows, taskPasses, tasks } from './aiEval';

const score = (model: string, arm: 'bare' | 'skill' | 'mcp', passAt1: number) => ({
  provider: 'anthropic',
  model,
  arm,
  passAt1,
  passed: Math.round(passAt1 * 2),
  total: 2,
  failures: { check: 1, type: 2 },
  toolCalls: 0,
  inputTokens: 0,
  outputTokens: 0,
});

const sample: EvalResults = {
  schema: 2,
  ranAt: '2026-12-17',
  library: '2.4.2',
  revision: 'abc1234',
  taskCount: 2,
  samples: 1,
  models: ['anthropic:a', 'anthropic:b'],
  scores: [score('a', 'bare', 0.5), score('a', 'mcp', 1), score('b', 'skill', 0)],
  results: [
    { task: 'card-spacing', provider: 'anthropic', model: 'a', arm: 'bare', sample: 0, pass: true, failures: [] },
    { task: 'card-spacing', provider: 'anthropic', model: 'b', arm: 'bare', sample: 0, pass: false, failures: [] },
  ],
};

describe('the AI eval page model', () => {
  it('reads the committed results, which describe every task the harness has', () => {
    expect(evalResults.schema).toBe(2);
    expect(evalResults.taskCount).toBe(tasks.length);
    expect(ARMS.map((arm) => arm.id)).toEqual(['bare', 'skill', 'mcp']);
  });

  it('lays out one row per model with a cell per arm, empty where an arm did not run', () => {
    const rows = scoreRows(sample);
    expect(rows.map((row) => row.model)).toEqual(['a', 'b']);
    expect(rows[0].cells.map((cell) => cell?.passAt1)).toEqual([0.5, undefined, 1]);
    expect(rows[1].cells.map((cell) => cell?.passAt1)).toEqual([undefined, 0, undefined]);
  });

  it('says why answers failed, the commonest reason first', () => {
    expect(failureSummary(sample.scores[0])).toBe('type error 2 · task check 1');
    expect(percent(0.836)).toBe('84%');
  });

  it('counts each task’s passes per arm across models', () => {
    expect(taskPasses(sample, 'card-spacing', 'bare')).toEqual({ passed: 1, total: 2 });
    expect(taskPasses(sample, 'card-spacing', 'mcp')).toEqual({ passed: 0, total: 0 });
  });
});
