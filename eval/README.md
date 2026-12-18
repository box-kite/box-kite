# The AI eval

How often an AI agent gets Box Kite right first time — roadmap step AI7, published at
[box-kite.dev/ai-eval](https://www.box-kite.dev/ai-eval/). Each task in `tasks.mjs` is asked of each model in three
arms, once, and every answer is graded by the library's own judgement. No model grades another.

| Arm     | What the agent has besides the task                                                                   |
| ------- | ----------------------------------------------------------------------------------------------------- |
| `bare`  | The package name and nothing else.                                                                    |
| `skill` | The box-kite skill: `SKILL.md` in the system prompt, `references/*.md` readable through one tool.     |
| `mcp`   | `@box-kite/mcp` built from this commit (`dist-mcp/`), over stdio: its instructions and its six tools. |

## How an answer is graded (`grade.mjs`)

An answer passes only when every step is clean:

1. **Code**: the last ` ```tsx ` block of the answer, a module with a default-exported component.
2. **Type check**: one TypeScript program over every answer, with `@box-kite/react/*` mapped to `src/`.
3. **Render**: `renderToStaticMarkup` in Node, each answer in a fresh Vite module runner so the library — and the
   engine's once-per-value warnings — start clean for every answer.
4. **Style verdicts**: any `[box-kite]` warning the engine writes during that render (a rejected value, an HTML
   attribute outside `props`, a misread number). These are the verdicts `check_styles` gives.
5. **Rules**: from the syntax tree, the ones a render cannot see — `style=`, `<Box tag>` for an element with a
   component, `<Box display="flex|grid">`, and no `@box-kite/react` import at all.
6. **Task checks**: patterns over the source, the HTML and the CSS the engine wrote (`padding:1rem`, `href="/pricing"`).

Each task has a reference answer in `reference/`, and `eval.test.ts` grades all of them on every `npm test`, along with
one broken answer per failure kind — so a task cannot ask for something the library cannot do, and the grader cannot
quietly stop catching a trap.

## Running it

```sh
npm run build:mcp                                  # the MCP arm speaks to dist-mcp/
ANTHROPIC_API_KEY=… OPENAI_API_KEY=… npm run eval  # generate, grade, write eval/results.json
npm run eval:reference                             # grade the reference answers; no key needed
```

| Flag / variable                      | Default                                    | What it does                                                                 |
| ------------------------------------ | ------------------------------------------ | ---------------------------------------------------------------------------- |
| `--models` / `EVAL_MODELS`           | `anthropic:claude-sonnet-5-5,openai:gpt-5` | `provider:model` pairs. A model whose key is unset is skipped with a notice. |
| `--arms`                             | `bare,skill,mcp`                           |                                                                              |
| `--tasks`                            | all                                        | Task ids, comma-separated.                                                   |
| `--samples`                          | `1`                                        | Answers per task, model and arm; pass@1 is averaged per task.                |
| `--concurrency`                      | `4`                                        | Requests in flight.                                                          |
| `--token-limit` / `EVAL_TOKEN_LIMIT` | `4000000`                                  | Stops the run, writing nothing, once this many tokens are spent.             |

`generate --out <dir>` and `grade --in <dir>` are the two halves. They are separate because grading **runs code a
model wrote**: `npm run eval` grades in a child process whose environment has no key, token or secret in it, and the
workflow grades in a step that has no secret at all.

With no key set, `npm run eval` prints a notice and exits 0 without touching `results.json`.

## The workflow

`eval/workflow.yml` is the workflow, kept here as a template: copy it to `.github/workflows/eval.yml` to turn it on
(pushing a workflow file needs a GitHub token with the `workflow` scope). It runs on the first of each month and by
hand (with models, tasks and samples as inputs).
It needs `ANTHROPIC_API_KEY` and/or `OPENAI_API_KEY` as repository secrets — set a monthly spending cap on each key
at the provider — and reads `EVAL_MODELS` and `EVAL_TOKEN_LIMIT` from repository variables. Without either secret it
prints a notice and succeeds. With one, it proposes the new `results.json` as a pull request; a pull request opened
with the workflow's own token starts no other workflow, so close and reopen it to run CI on it.

## What is committed

`results.json`: per model and arm, pass@1, passed/total, why answers failed by kind, tool calls and tokens; and per
answer, pass or fail with the grader's messages. Never the generated code and never a transcript — those stay in
`eval/.work/`, which is ignored.
