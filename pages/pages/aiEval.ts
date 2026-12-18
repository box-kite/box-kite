import raw from '../../eval/results.json';
import tasks, { EvalTask } from '../../eval/tasks.mjs';

/** The arms, in the order the page reads them: what an agent knows with no help, then each kind of help. */
export const ARMS = [
  { id: 'bare', label: 'Bare', description: 'The package name and nothing else — what the model remembers.' },
  { id: 'skill', label: 'Skill', description: 'The box-kite skill: SKILL.md loaded, its references/ readable on demand.' },
  { id: 'mcp', label: 'MCP', description: 'The @box-kite/mcp server, built from the same commit: its instructions and its six tools.' },
] as const;

export type ArmId = (typeof ARMS)[number]['id'];

/** What `eval/run.mjs` writes for one model in one arm. */
export interface EvalScore {
  provider: string;
  model: string;
  arm: ArmId;
  passAt1: number;
  passed: number;
  total: number;
  failures: Partial<Record<FailureKind, number>>;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
}

export type FailureKind = 'no-code' | 'type' | 'render' | 'style-verdict' | 'rule' | 'check';

export interface EvalResult {
  task: string;
  provider: string;
  model: string;
  arm: ArmId;
  sample: number;
  pass: boolean;
  /** `code` and `message` are the grader's own fixed words, never what a compiler or an answer said. */
  failures: { kind: FailureKind; code: string; message: string }[];
}

export interface EvalResults {
  schema: 2;
  /** `null` until the first run is committed. */
  ranAt: string | null;
  /** The library version and the commit the answers were generated and graded at. */
  library: string;
  revision: string | null;
  taskCount: number;
  samples: number;
  /** Every `provider:model` the run asked; a run is only published when each answered every task in every arm. */
  models: string[];
  scores: EvalScore[];
  results: EvalResult[];
}

/** A JSON import widens every string, so the shape is asserted once here rather than at each read. */
export const evalResults = raw as EvalResults;

export { tasks };
export type { EvalTask };

export const FAILURE_LABELS: Record<FailureKind, string> = {
  'no-code': 'no code',
  type: 'type error',
  render: 'render failed',
  'style-verdict': 'style verdict',
  rule: 'rule broken',
  check: 'task check',
};

export const percent = (share: number) => `${Math.round(share * 100)}%`;

/** One row per model, one cell per arm — the table the page leads with. */
export function scoreRows(results: EvalResults) {
  const models = [...new Map(results.scores.map((score) => [`${score.provider}:${score.model}`, score])).values()];

  return models.map(({ provider, model }) => ({
    provider,
    model,
    cells: ARMS.map((arm) => results.scores.find((score) => score.provider === provider && score.model === model && score.arm === arm.id)),
  }));
}

/** Why the answers that failed did, most common first: `type error 4 · style verdict 2`. */
export function failureSummary(score: EvalScore): string {
  return (Object.entries(score.failures) as [FailureKind, number][])
    .sort((a, b) => b[1] - a[1])
    .map(([kind, count]) => `${FAILURE_LABELS[kind]} ${count}`)
    .join(' · ');
}

/** Per task and arm, how many answers passed out of how many — across every model. */
export function taskPasses(results: EvalResults, task: string, arm: ArmId): { passed: number; total: number } {
  const answers = results.results.filter((result) => result.task === task && result.arm === arm);

  return { passed: answers.filter((result) => result.pass).length, total: answers.length };
}
