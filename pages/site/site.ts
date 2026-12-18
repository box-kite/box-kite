/**
 * Where the docs site lives. Everything address-bound is built from `SITE_URL` — the canonical links,
 * `sitemap.xml`, `robots.txt`, the `CNAME` — so a move is this constant plus the DNS records
 * (checklist in `docs/WEBSITE.md`). Nothing else in `pages/` may hard-code a host.
 */
export const SITE_URL = 'https://www.box-kite.dev';

/** The repository, which is where a page's own source and the release notes are edited. */
export const REPO_URL = 'https://github.com/box-kite/box-kite';

/** The owner's analytics dashboard: unlisted, and never counted by the analytics it shows. */
export const ADMIN_PATH = '/admin';

/** Second half of every document title, and the Open Graph site name. */
export const SITE_NAME = 'Box Kite';

export interface SiteRoute {
  /** The path react-router matches, and the one the sitemap prints. */
  path: string;
  /** First half of the document title — `Dropdown — Box Kite`. */
  name: string;
  /** The meta description, and the Open Graph description. */
  description: string;
  /** The whole `<title>`, for a route the `<name> — Box Kite` form does not suit. */
  title?: string;
  /** Unlisted demos set this to `false`: out of the sitemap, and `noindex` for crawlers. */
  indexable?: boolean;
  /** The card a shared link shows, when the page has one of its own. */
  image?: SocialImage;
  /** Structured data beyond the breadcrumbs, which every page deep enough to show them gets anyway. */
  jsonLd?: readonly object[];
  /** `bare` is a template's demo: the page alone, with no sidebar, bars or footer around it. */
  chrome?: 'docs' | 'bare';
}

export interface SocialImage {
  /** Site-relative: `/og.png`. */
  path: string;
  width: number;
  height: number;
  alt: string;
}

/**
 * Every route the site serves, in nav order. Adding a page means adding an entry here: `app.tsx`
 * maps this list to its `<Route>` elements through an exhaustive record, so a route with no
 * metadata does not compile, and the sitemap can never fall behind the router.
 */
export const siteRoutes = [
  {
    path: '/',
    name: 'Introduction',
    title: 'Box Kite — the React library your AI already knows',
    description:
      'A React library built to be written by an AI: the rules and the whole prop reference ship inside the package, and the compiler checks every value.',
  },
  {
    path: '/start-with-ai',
    name: 'Start with AI',
    title: 'Build a React app with AI in three prompts — Box Kite',
    description:
      'Copy three prompts into Claude Code, Cursor, Codex or Copilot: one sets up a React app with Box Kite, two more build a landing page and a product page.',
  },
  {
    path: '/start-a-project',
    name: 'Start a project',
    title: 'Start a Vite + React project with a design — Box Kite',
    description:
      'npm create @box-kite makes a Vite + React app with Box Kite, one of four designs and a sample page, in TypeScript or JavaScript.',
  },
  {
    path: '/installation',
    name: 'Installation',
    description: 'Install Box Kite and render your first Box: two dependencies, no bundler plugin, and no stylesheet to import.',
  },
  {
    path: '/ai-context',
    name: 'Built for AI',
    title: 'Box Kite for AI agents — AGENTS.md, skill and MCP server',
    description:
      'Set up Claude Code, Cursor, Copilot or Codex in one command: the rules, every prop and an MCP server that checks each style against the real engine. No API key.',
  },
  {
    path: '/ai-eval',
    name: 'AI eval',
    title: 'How often AI agents get Box Kite right first time — AI eval',
    description:
      'Tasks asked of each model bare, with the skill and with the MCP server, graded by type-check, render and the engine itself. pass@1 per model and arm.',
  },
  {
    path: '/registry',
    name: 'shadcn registry',
    title: 'Install React blocks with the shadcn CLI — Box Kite',
    description:
      'Every block on this site is a shadcn registry item: one command installs it into your own repository, as code you then own.',
  },
  {
    path: '/releases',
    name: 'Releases',
    description:
      'What changed in each version of Box Kite, written as it landed: new props and components, breaking changes with their migration notes, and fixes.',
  },
  {
    path: '/blog',
    name: 'Blog',
    title: 'Blog — building with Box Kite',
    description:
      'Articles on building with Box Kite: step-by-step guides for a first web page, and real problems experienced React developers hit, solved.',
  },
  {
    path: '/theme-setup',
    name: 'Theme Setup',
    description: 'Declare light and dark variants next to the styles they override, and switch them at runtime with Box.Theme.',
  },
  {
    path: '/server-components',
    name: 'React Server Components',
    description:
      "Box renders on the server with no 'use client', no provider and no stylesheet to import. Its CSS is part of the HTML React streams.",
  },
  {
    path: '/generative-ui',
    name: 'Generative UI',
    title: 'Generative UI — a model composes it, your app owns it',
    description:
      'A model composes the UI and the app still owns it: the catalog says what may be built, the renderer refuses the rest, and a colour stays a token.',
  },
  {
    path: '/interop',
    name: 'Interop',
    title: 'Ecosystem interop — AI SDK, assistant-ui, CopilotKit, A2UI',
    description:
      'Four agentic runtimes describe a tool call and a tree of components in words of their own. The mapping, verified against each package.',
  },
  {
    path: '/playground',
    name: 'Playground',
    title: 'Playground — edit the props, watch the CSS',
    description:
      'Edit a snippet, see it run against the real library, and read every CSS rule the engine wrote for it. Share the URL, or fork it into StackBlitz.',
  },
  {
    path: '/showcase',
    name: 'Showcase',
    title: 'Showcase — every component, in both themes',
    description:
      'Every component the library ships, on one page, drawn twice: a light theme and a dark one side by side, whatever theme you are reading in.',
  },
  {
    path: '/box',
    name: 'Box',
    description:
      'The foundational component, from scratch: what a Box is, the five things that are not what you would guess, and every prop with the CSS it writes.',
  },
  {
    path: '/box-functions',
    name: 'Box functions',
    title: 'Box functions — extend, components, keyframes, Theme',
    description:
      'Everything Box carries that is not a prop: Box.extend(), Box.components(), Box.keyframes(), Box.spring(), Box.Theme and Box.configure(), each with an example.',
  },
  {
    path: '/svg',
    name: 'SVG',
    description:
      'Fourteen SVG paint and stroke properties as typed Box props — dashes, caps, joins, fill rules and a stroke that ignores the scale, all themeable.',
  },
  {
    path: '/icon',
    name: 'Icon',
    description:
      'Box props on an icon somebody else drew — one adapter for lucide, Tabler, react-icons and a raw <svg>: sized on the ÷4 scale, themed, and named on purpose.',
  },
  {
    path: '/charts',
    name: 'Charts',
    description:
      'Sparklines, progress rings, gauges and mini donuts as Boxes — no chart library — plus the container that themes a Recharts chart with the variables it reads.',
  },
  {
    path: '/diagrams',
    name: 'Diagrams',
    description:
      "A React Flow canvas in the page's theme with no colour written anywhere: one container declares xyflow's variables from the palette, plus focus on custom nodes.",
  },
  {
    path: '/motion',
    name: 'Motion Showcase',
    title: 'Motion showcase — six effects, none of them JavaScript',
    description:
      'Springs, scroll-driven animation, view transitions and path drawing as typed props: six pieces of motion the browser runs, with no animation library.',
  },
  {
    path: '/variants',
    name: 'State Variants',
    description:
      'Style by a data-* or aria-* attribute, by what an element contains, by where it sits among its siblings, or by what an ancestor or a sibling is doing.',
  },
  {
    path: '/pseudo-elements',
    name: 'Pseudo-Elements',
    description:
      'before, after, placeholder, selection, marker and four more as nested props — with the content a generated element needs supplied for you.',
  },
  {
    path: '/container-queries',
    name: 'Container Queries',
    description:
      'A component that answers to the space it was given rather than to the window: cq, six sizes and their complements, against the nearest container or a named one.',
  },
  {
    path: '/anchor',
    name: 'Anchor Positioning',
    description:
      'A floating layer placed against its trigger by the browser: one hook, no measuring, and a measured fallback where the browser has none.',
  },
  {
    path: '/rtl',
    name: 'Right to Left',
    description:
      'One dir attribute mirrors the whole page: logical sides, arrow keys that follow the reading order, and pinned grid columns that hold their edges.',
  },
  {
    path: '/escape-hatch',
    name: 'Escape Hatch',
    description:
      'The css prop: a style object for the properties this library has no prop for, compiled into a shared class like every other prop — never an inline style.',
  },
  {
    path: '/animation',
    name: 'Animation',
    description:
      'Keyframes, presets and transitions as typed props: Box.keyframes() takes Box props as its steps, and a preset stops on its own under reduced motion.',
  },
  {
    path: '/button',
    name: 'Button',
    description: 'A real button element with variants, sizes and states, styled entirely through Box props.',
  },
  {
    path: '/textbox',
    name: 'Textbox',
    description: 'A labelled text input for collecting user data, with the states and customization Box props give every element.',
  },
  {
    path: '/textarea',
    name: 'Textarea',
    description: 'A labelled multiline input for longer user data.',
  },
  {
    path: '/checkbox',
    name: 'Checkbox',
    description: 'A native checkbox that turns an option on, off or mixed, with the label markup included.',
  },
  {
    path: '/radiobutton',
    name: 'Radio Button',
    description:
      'One choice out of a set. RadioGroup is the APG pattern — a named group, a shared field name, and arrow keys between options.',
  },
  {
    path: '/switch',
    name: 'Switch',
    description:
      'An on/off control: a real checkbox input wearing role=switch, so screen readers say on and off and forms still submit it.',
  },
  {
    path: '/tooltip',
    name: 'Tooltip',
    description:
      'A description that appears on hover and on focus, wired to its trigger with aria-describedby — the APG tooltip, WCAG 1.4.13 rules included.',
  },
  {
    path: '/popover',
    name: 'Popover',
    description:
      "A panel anchored to its trigger on the platform's Popover API: top layer, light dismiss and focus return, with no portal and no z-index.",
  },
  {
    path: '/dialog',
    name: 'Dialog',
    description:
      "A modal dialog on the native <dialog> element: the top layer, the backdrop, an inert page, Escape and focus containment are the browser's.",
  },
  {
    path: '/menu',
    name: 'Menu',
    description:
      "A menu button and its menu on the Popover API: APG's roles and keys, submenus as nested popovers, and no portal or focus trap.",
  },
  {
    path: '/accordion',
    name: 'Accordion',
    description: "APG's accordion and the disclosure under it, whose height animation is a shared class rather than a measured pixel.",
  },
  {
    path: '/list',
    name: 'List',
    description:
      'A list of things to read and pick from — one action covering each item — with swipe actions, drag to reorder and a windowed long list.',
  },
  {
    path: '/slider',
    name: 'Slider',
    description:
      "APG's slider and its multi-thumb sibling: the value's own shape decides how many thumbs there are, and the geometry is logical.",
  },
  {
    path: '/dates',
    name: 'Dates and times',
    description:
      'Dates, times and zones with no dependency: an ISO string per kind, conversions that say what they mean, and a server that renders.',
  },
  {
    path: '/date-field',
    name: 'DateField',
    description: "A date, a time or both, typed a segment at a time in the reader's own order, with the value's UTC reading beside it.",
  },
  {
    path: '/calendar',
    name: 'Calendar',
    description: "A month on APG's grid keys: one day or a range, the reader's week and names, and a day that is a string, not a Date.",
  },
  {
    path: '/date-picker',
    name: 'DatePicker',
    description: 'A date field with a calendar, a list of times or both behind it, a range picker on two months, and a time zone select.',
  },
  {
    path: '/progress',
    name: 'Progress',
    description:
      'A progress bar that reports the value it really has, sweeps when there is none, and renders on a server with no JavaScript.',
  },
  {
    path: '/toaster',
    name: 'Toaster',
    description:
      'Toasts in the top layer with no portal: one live region that was there before its content, and timers that stop on hover, on focus and off screen.',
  },
  {
    path: '/combobox',
    name: 'Combobox',
    description:
      "APG's editable combobox over your own rows: the value is the object, the filter composes, and the selection can be chips.",
  },
  {
    path: '/tabs',
    name: 'Tabs',
    description:
      'The APG tabs pattern: one list of tabs over one panel at a time, selection following focus, and arrows that follow the reading order.',
  },
  {
    path: '/overlay',
    name: 'Overlay',
    description:
      'A layer rendered where it is declared, in the top layer, so it escapes overflow: hidden, clipped ancestors and stacking contexts.',
  },
  {
    path: '/dropdown',
    name: 'Dropdown',
    description: 'The APG select-only combobox: choose one option or many, from the keyboard as well as the mouse.',
  },
  {
    path: '/agent',
    name: 'Agent',
    description:
      "An agent's turn in components: the tool call, the reasoning, the approval — and the text, the markdown and the skeleton it answers with.",
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    description:
      "A dashboard people rearrange and a model can write: the layout is JSON in cells, and a widget's place is a class rather than a measured pixel.",
  },
  {
    path: '/datagrid',
    name: 'Data Grid',
    description: 'A virtualized data grid with sorting, filtering, grouping, column resizing and full keyboard navigation.',
  },
  {
    path: '/benchmark',
    name: 'Benchmark',
    title: 'Data grid benchmark — 100,000 rows in your browser',
    description:
      'A hundred thousand rows by twenty columns, measured in your own browser: first render, scroll frames, filter, sort and grouped totals.',
  },
  {
    path: '/flex',
    name: 'Flex',
    description: 'A shortcut component for display: flex, with alignment, direction and spacing props.',
  },
  {
    path: '/grid',
    name: 'Grid',
    description: 'A shortcut component for display: grid, with template, gap and placement props.',
  },
  {
    path: '/style-grouping',
    name: 'Style Grouping',
    description: 'Group several CSS properties under a single prop, each with its own value. One prop, one class name, many declarations.',
  },
  {
    path: '/colors',
    name: 'Colors',
    description:
      'The complete colour palette in OKLCH — twenty-six families of eleven steps — and the opacity modifier every colour value takes.',
  },
  {
    path: '/gradients-shadows',
    name: 'Gradients & Effects',
    description:
      'A gradient written as a value, with palette tokens for stops — plus the shadow layers, filter functions and masks that stack instead of overwriting each other.',
  },
  {
    path: ADMIN_PATH,
    name: 'Analytics',
    description: 'What people do on box-kite.dev, read from the Supabase project its beacon writes to. Signed-in owners only.',
    indexable: false,
    chrome: 'bare',
  },
] as const satisfies readonly SiteRoute[];

/** The union of every path the site serves — `app.tsx` keys its route components by it. */
export type SiteRoutePath = (typeof siteRoutes)[number]['path'];

/**
 * Addresses a page used to have, and where it lives now. GitHub Pages cannot send a 301, so the build writes a
 * shell at the old address that a crawler reads as a permanent move, and the router forwards the same paths.
 */
export const MOVED_ROUTES: Readonly<Record<string, SiteRoutePath>> = {
  '/start': '/start-with-ai',
};
