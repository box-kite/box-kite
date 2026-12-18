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

1. **Code**: the last ` ```tsx ` block of the answer, a module whose default export is a React component (a function,
   a class, or `memo`/`forwardRef` around one; never an element).
2. **Type check**: one TypeScript program over every answer, with exactly the package's public exports (`package.json`
   `exports`) mapped to `src/`. `@box-kite/react/box` or a relative path into the repository resolves to nothing.
3. **Style verdicts, from the source**: the MCP server's own `check_styles` on every prop of every `Box`, `Flex`,
   `Grid` and semantic element: an unknown prop, a value no prop takes, an HTML attribute at the top level, a misread
   number. It does not depend on any warning being switched on.
4. **Rules**: from the syntax tree, the ones a render cannot see: `style=`, `<Box tag>` for an element with a
   component, `<Box display="flex|grid">`, no `@box-kite/react` import, and `Box.configure({ warnings })`.
5. **Render, sandboxed** (`sandbox.mjs`): the answer is bundled with a fresh copy of the library, in development mode
   whatever `NODE_ENV` the grader was started with. Only the public exports, `react`, `react-dom` and `lucide-react`
   resolve. The bundle is rendered in its own Node process under the permission model: it can read the bundle and
   `node_modules` and nothing else, write nothing, start no process or worker, load no addon, has an empty
   environment, and is killed after 20 seconds. `fetch`, `WebSocket` and `process.getBuiltinModule` are gone before
   the answer loads, and on a Node with the network permission (`--allow-net`) it gets no network either. The engine's
   `[box-kite]` warnings during that render are style verdicts too.
6. **Task checks**: patterns over the HTML, and over the CSS of the element the task is about (16px of padding is
   `padding:1rem` on every side of the card, however it was spelled). A task about behaviour also has interactions,
   run in a DOM in the same sandbox: the menu opens with its three commands, Save shows the toast, focus shows the
   tooltip.

Each task has a reference answer in `reference/`, and `eval.test.ts` grades all of them on every `npm test`, along with
one broken answer per failure kind and a near miss for each rubric that is easy to half-meet, so a task cannot ask for
something the library cannot do, and the grader cannot quietly stop catching a trap.

## Running it

```sh
npm run build:mcp                                  # the MCP arm speaks to dist-mcp/
ANTHROPIC_API_KEY=… OPENAI_API_KEY=… npm run eval  # generate, grade, then publish eval/results.json if complete
npm run eval:reference                             # grade the reference answers; no key needed
```

| Flag / variable                      | Default                                    | What it does                                                                 |
| ------------------------------------ | ------------------------------------------ | ---------------------------------------------------------------------------- |
| `--models` / `EVAL_MODELS`           | `anthropic:claude-sonnet-5-5,openai:gpt-5` | `provider:model` pairs. A model whose key is unset is skipped with a notice. |
| `--arms`                             | `bare,skill,mcp`                           |                                                                              |
| `--tasks`                            | all                                        | Task ids, comma-separated.                                                   |
| `--samples`                          | `1`                                        | Answers per task, model and arm; pass@1 is averaged per task.                |
| `--concurrency`                      | `4`                                        | Requests in flight.                                                          |
| `--token-limit` / `EVAL_TOKEN_LIMIT` | `4000000`                                  | The run's budget, checked before every request and charged after every one.  |

The token limit is shared by every conversation. Once a response takes the run over it, nothing new starts, the run
fails and no manifest is written, so nothing from it can be graded or published.

There are three steps, and each one can be run alone:

- `generate --out <dir>` asks the models and writes one `.tsx` per answer and `manifest.json`: the answers, what was
  asked for (models, arms, tasks, samples), and the library version and commit that generated them.
- `grade --in <dir>` refuses a directory generated by another version or commit. It writes `<dir>/results.json` and
  `<dir>/diagnostics.json` (what the compiler, the bundler and the answers said, which stays in the ignored work
  directory). `npm run eval` grades in a child process whose environment has no key, token or secret in it.
- `publish --in <dir>` writes `eval/results.json` only when the run is the whole benchmark: at least two models, every
  model, arm, task and sample once, from a known commit. A partial run (one key set, a task subset, a failed model)
  stays in its directory for diagnosis.

With no key set, `npm run eval` prints a notice and exits 0 without touching `results.json`.

## The workflow

`eval/workflow.yml` is the workflow, kept here as a template: copy it to `.github/workflows/eval.yml` to turn it on
(pushing a workflow file needs a GitHub token with the `workflow` scope). It runs on the first of each month and by
hand (with models, tasks and samples as inputs), in four jobs so the model-written code never shares a runner with a
key or a write token: `keys` prints a notice and stops when neither secret is set; `generate` has the keys and a
read-only token; `grade` has no secret and a read-only token, and grades in a read-only checkout; `publish` has the
write token, runs no answer, checks the run is complete and opens a pull request changing `results.json`. A run with
a task subset stops after `grade`.

It needs `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` as repository secrets — set a monthly spending cap on each key at the
provider — and reads `EVAL_MODELS` and `EVAL_TOKEN_LIMIT` from repository variables. A pull request opened with the
workflow's own token starts no other workflow, so close and reopen it to run CI on it.

## What is committed

`results.json`: the library version and commit, the models asked, per model and arm pass@1, passed/total, why answers
failed by kind, tool calls and tokens; and per answer, pass or fail with each failure's code and the grader's fixed
message for it. Never the generated code, never a transcript and never what a compiler or an answer said — those stay
in `eval/.work/`, which is ignored.
