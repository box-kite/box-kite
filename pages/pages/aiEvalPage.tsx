import { Target } from 'lucide-react';
import { ReactNode } from 'react';
import Box from '../../src/box';
import Flex from '../../src/components/flex';
import { H2, Li, Link, Ul } from '../../src/components/semantics';
import Code from '../components/code';
import Mono from '../components/mono';
import PageHeader from '../components/pageHeader';
import Reveal from '../components/reveal';
import SiteLink from '../components/siteLink';
import { Cell, HeadCell, Table, TableBody, TableHead, TableRow } from '../components/table';
import useTableOfContents from '../hooks/useTableOfContents';
import { REPO_URL } from '../site/site';
import { ARMS, EvalResults, evalResults, EvalScore, failureSummary, percent, scoreRows, taskPasses, tasks } from './aiEval';

export default function AiEvalPage() {
  useTableOfContents(sidebarLinks);

  return (
    <Box>
      <PageHeader
        icon={Target}
        title="AI eval"
        description="How often an AI agent gets Box Kite right first time: the same tasks, asked of each model bare, with the skill and with the MCP server, graded by the library itself."
      />

      <Reveal delay={0.1}>
        <Flex d="column" gap={10}>
          <Box fontSize={15} lineHeight={26} theme={textTheme}>
            The tagline says this is the React library your AI already knows. This page is the claim with a number attached: {tasks.length}{' '}
            UI tasks — a card, a form, a dialog, a data grid, dark mode — each asked once of each model, and graded by the type checker, a
            server render and the engine&rsquo;s own verdicts. No model judges another, and the harness, the tasks and every grade are in
            the repository.
          </Box>

          <Section id="results" title="First time right">
            <Results results={evalResults} />
          </Section>

          <Section id="arms" title="Three arms">
            <Box mb={4}>Every arm gets the same prompt and the same tasks. Only the help differs:</Box>
            <Ul pl={5} listStyle="disc">
              {ARMS.map((arm) => (
                <Li key={arm.id} mb={2}>
                  <Mono>{arm.label}</Mono> — {arm.description}
                </Li>
              ))}
            </Ul>
            <Box mt={4}>
              What the skill and the server are, and how to install them, is on{' '}
              <SiteLink to="/ai-context" {...linkStyles}>
                Built for AI
              </SiteLink>
              .
            </Box>
          </Section>

          <Section id="grading" title="How an answer is graded">
            <Box mb={4}>An answer passes only when every one of these is clean:</Box>
            <Ul pl={5} listStyle="decimal">
              <Li mb={2}>It is one file whose default export is a component.</Li>
              <Li mb={2}>
                It type-checks against the package&rsquo;s public exports, the way an app installing the package would, and imports nothing
                else.
              </Li>
              <Li mb={2}>
                It renders on a server without throwing, in a sandboxed process with no network, no file writes and a time limit.
              </Li>
              <Li mb={2}>
                It draws no style verdict: the MCP server&rsquo;s <Mono>check_styles</Mono> passes every prop it writes, and the engine,
                with its development warnings switched on by the grader, writes no <Mono>[box-kite]</Mono> verdict while it renders — a
                value no prop takes, an HTML attribute outside <Mono>props</Mono>, or a number in a unit it almost certainly did not mean,
                such as <Mono>fontSize=&#123;4&#125;</Mono>.
              </Li>
              <Li mb={2}>
                It breaks none of the rules a render cannot see: no <Mono>style</Mono> attribute, no <Mono>&lt;Box tag&gt;</Mono> for an
                element that has a component, no <Mono>&lt;Box display=&quot;flex&quot;&gt;</Mono>.
              </Li>
              <Li>
                It meets the task&rsquo;s own checks: patterns over the rendered HTML and over the CSS of the element the task is about —
                16px of padding is <Mono>padding:1rem</Mono> on every side, however it was spelled — and, where a task is about behaviour,
                an interaction in a DOM: the menu opens with its commands, Save shows the toast, focus shows the tooltip.
              </Li>
            </Ul>
            <Box mt={4}>
              Every task has a reference answer that passes all six, and the test suite grades them on every change, so no task asks for
              something the library cannot do.
            </Box>
          </Section>

          <Section id="tasks" title={`The ${tasks.length} tasks`}>
            <Box mb={5}>Each task names the traps it is there to catch.</Box>
            <TaskTable results={evalResults} />
          </Section>

          <Section id="reproduce" title="Run it yourself">
            <Box mb={4}>
              From a clone of the{' '}
              <Link props={{ href: `${REPO_URL}/tree/main/eval` }} {...linkStyles}>
                repository
              </Link>
              , with a key for each provider. Without one it prints a notice and changes nothing. Numbers are only published from a complete
              run — every model, arm, task and sample — and the monthly workflow in <Mono>eval/workflow.yml</Mono> runs it and proposes them
              as a pull request.
            </Box>
            <Code
              label="From a clone of the repository"
              language="shell"
              code={`npm run build:mcp\nANTHROPIC_API_KEY=… OPENAI_API_KEY=… npm run eval\n\n# every task's reference answer, graded — no key needed\nnpm run eval:reference`}
            />
          </Section>
        </Flex>
      </Reveal>
    </Box>
  );
}

function Results({ results }: { results: EvalResults }) {
  if (!results.ranAt || !results.scores.length) {
    return (
      <Box p={5} b={1} borderRadius={2} theme={cardTheme}>
        No run has been published yet. The harness is in the repository and runs once the API keys are in place; until then this table stays
        empty rather than showing a number nobody measured.
      </Box>
    );
  }

  return (
    <Box>
      <Box mb={4}>
        Run on <Mono>{results.ranAt}</Mono> against <Mono>@box-kite/react {results.library}</Mono>
        {results.revision ? (
          <>
            {' '}
            at commit <Mono>{results.revision.slice(0, 7)}</Mono>
          </>
        ) : null}
        : {results.taskCount} tasks, {results.samples === 1 ? 'one answer' : `${results.samples} answers`} per task, model and arm. pass@1
        is the share of answers that passed every check on the first try.
      </Box>
      <Box overflowX="auto">
        <Table>
          <TableHead>
            <TableRow>
              <HeadCell>Model</HeadCell>
              {ARMS.map((arm) => (
                <HeadCell key={arm.id} textAlign="end">
                  {arm.label}
                </HeadCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {scoreRows(results).map((row) => (
              <TableRow key={`${row.provider}:${row.model}`}>
                <Cell theme={strongTheme}>
                  <Mono>{row.model}</Mono>
                </Cell>
                {row.cells.map((cell, index) => (
                  <Cell key={ARMS[index].id} textAlign="end" textWrap="nowrap">
                    <ScoreCell score={cell} />
                  </Cell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      <Box mt={5} fontSize={13} theme={mutedTheme}>
        Why answers failed, per model and arm — an answer can fail more than one way:
        <Ul mt={2} pl={5} listStyle="disc">
          {results.scores
            .filter((score) => score.passed < score.total)
            .map((score) => (
              <Li key={`${score.model}:${score.arm}`}>
                <Mono>{score.model}</Mono>, {ARMS.find((arm) => arm.id === score.arm)?.label}: {failureSummary(score)}
              </Li>
            ))}
        </Ul>
      </Box>
    </Box>
  );
}

function ScoreCell({ score }: { score: EvalScore | undefined }) {
  if (!score) return <>—</>;

  return (
    <Box>
      <Box fontSize={16} fontWeight={600} theme={strongTheme}>
        {percent(score.passAt1)}
      </Box>
      <Box fontSize={12}>
        {score.passed}/{score.total}
      </Box>
    </Box>
  );
}

function TaskTable({ results }: { results: EvalResults }) {
  const ran = results.results.length > 0;

  return (
    <Box overflowX="auto">
      <Table>
        <TableHead>
          <TableRow>
            <HeadCell>Task</HeadCell>
            <HeadCell>Traps</HeadCell>
            {ran &&
              ARMS.map((arm) => (
                <HeadCell key={arm.id} textAlign="end">
                  {arm.label}
                </HeadCell>
              ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {tasks.map((task) => (
            <TableRow key={task.id}>
              <Cell>
                <Box theme={strongTheme}>{task.title}</Box>
                <Box fontSize={12}>{task.area}</Box>
              </Cell>
              <Cell>{task.traps.join(' · ')}</Cell>
              {ran &&
                ARMS.map((arm) => {
                  const { passed, total } = taskPasses(results, task.id, arm.id);
                  return (
                    <Cell key={arm.id} textAlign="end" textWrap="nowrap">
                      {total ? `${passed}/${total}` : '—'}
                    </Cell>
                  );
                })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Box id={id}>
      <H2 fontSize={20} fontWeight={600} mb={4} theme={headingTheme}>
        {title}
      </H2>
      <Box fontSize={15} lineHeight={26} theme={textTheme}>
        {children}
      </Box>
    </Box>
  );
}

const sidebarLinks = [
  { id: 'results', label: 'First time right' },
  { id: 'arms', label: 'Three arms' },
  { id: 'grading', label: 'Grading' },
  { id: 'tasks', label: 'The tasks' },
  { id: 'reproduce', label: 'Run it yourself' },
];

const headingTheme = { dark: { color: 'white' }, light: { color: 'base-900' } } as const;
const textTheme = { dark: { color: 'base-400' }, light: { color: 'base-600' } } as const;
const strongTheme = { dark: { color: 'base-200' }, light: { color: 'base-800' } } as const;
const mutedTheme = { dark: { color: 'base-500' }, light: { color: 'base-500' } } as const;
const cardTheme = {
  dark: { bgColor: 'base-900', borderColor: 'base-800' },
  light: { bgColor: 'base-50', borderColor: 'base-200' },
} as const;
const linkStyles = {
  display: 'inline',
  theme: { dark: { color: 'accent-400' }, light: { color: 'accent-600' } },
  hover: { textDecoration: 'underline' },
} as const;
