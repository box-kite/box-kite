/**
 * The three arms: what the agent has besides the task. Every arm gets the same prompt; only the help differs.
 *
 * - `bare`: the package name and nothing else — what a model remembers.
 * - `skill`: the box-kite skill as `npx skills add box-kite/box-kite` installs it — `SKILL.md` loaded, and its
 *   `references/` readable on demand, the way an agent with skills opens one.
 * - `mcp`: `@box-kite/mcp` built from this commit, spoken to over stdio — its instructions and its six tools.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

export const ARMS = [
  { id: 'bare', label: 'Bare', description: 'The package name and nothing else.' },
  { id: 'skill', label: 'Skill', description: 'The box-kite skill: SKILL.md loaded, its references readable on demand.' },
  { id: 'mcp', label: 'MCP', description: 'The @box-kite/mcp server: its instructions and its six tools.' },
];

const BASE_SYSTEM = [
  'You are a senior React developer working in a Vite + React 19 + TypeScript app.',
  'The app styles everything with the UI library @box-kite/react, which is installed. Also installed: react, react-dom and lucide-react. Nothing else is.',
  'Write the code yourself; there is no one to ask.',
].join('\n');

/** What every arm is asked: the task, and the shape of the answer the grader reads. */
export function taskPrompt(task, version) {
  return [
    task.prompt,
    '',
    `Use @box-kite/react ${version} for every element and every style.`,
    'Answer with exactly one file: a TSX module whose default export is a React component that takes no props.',
    'Put the whole file in a single ```tsx code block at the end of your answer.',
  ].join('\n');
}

const skillDirectory = (root) => join(root, '.claude/skills/box-kite');

/** @returns {Promise<{ system: string, tools: import('./providers.mjs').Tool[], callTool: (name: string, input: object) => Promise<string>, close: () => Promise<void> }>} */
export async function openArm(id, root) {
  if (id === 'bare') return { system: BASE_SYSTEM, tools: [], callTool: async () => 'There are no tools.', close: async () => {} };

  if (id === 'skill') {
    const directory = skillDirectory(root);
    const references = readdirSync(join(directory, 'references')).filter((name) => name.endsWith('.md'));
    const skill = readFileSync(join(directory, 'SKILL.md'), 'utf8');

    return {
      system: `${BASE_SYSTEM}\n\nThe "box-kite" skill is installed, and its SKILL.md is loaded below. Read a file from its references/ folder with read_skill_file.\n\n<skill name="box-kite">\n${skill}\n</skill>`,
      tools: [
        {
          name: 'read_skill_file',
          description: "Read one file from the box-kite skill's references/ folder.",
          inputSchema: { type: 'object', properties: { file: { type: 'string', enum: references } }, required: ['file'] },
        },
      ],
      callTool: async (_name, input) => {
        const file = typeof input.file === 'string' ? input.file : '';
        return references.includes(file)
          ? readFileSync(join(directory, 'references', file), 'utf8')
          : `No such file. The files are: ${references.join(', ')}.`;
      },
      close: async () => {},
    };
  }

  if (id === 'mcp') {
    const server = join(root, 'dist-mcp/mcp.mjs');
    if (!existsSync(server)) throw new Error('dist-mcp/mcp.mjs is not built — run `npm run build:mcp` first.');

    const client = new Client({ name: 'box-kite-eval', version: '1' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [server], stderr: 'ignore' }));
    const { tools } = await client.listTools();
    const instructions = client.getInstructions() ?? '';

    return {
      system: `${BASE_SYSTEM}\n\nThe "box-kite" MCP server is connected. Its instructions:\n\n${instructions}`,
      tools: tools.map((tool) => ({ name: tool.name, description: tool.description ?? '', inputSchema: tool.inputSchema })),
      callTool: async (name, input) => {
        try {
          const result = await client.callTool({ name, arguments: input });
          return (Array.isArray(result.content) ? result.content : [])
            .filter((part) => part.type === 'text')
            .map((part) => part.text)
            .join('\n');
        } catch (error) {
          return `The tool failed: ${error instanceof Error ? error.message : String(error)}`;
        }
      },
      close: () => client.close(),
    };
  }

  throw new Error(`No arm called "${id}". The arms are ${ARMS.map((arm) => arm.id).join(', ')}.`);
}
