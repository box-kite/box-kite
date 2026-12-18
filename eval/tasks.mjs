/**
 * The eval's tasks: what an agent is asked to build, and what the finished file must do. Every check is a
 * pattern over the source, the server-rendered HTML, the CSS the engine wrote, or the CSS of one element (`element`,
 * found by its text); an interaction clicks or focuses the rendered component in a DOM and looks at what happened.
 * No model judges anything. A check passes on any reasonable way of meeting it (`p={4}` or `px={4} py={4}`).
 *
 * `traps` names the mistakes the task is there to catch; the page lists them beside the task. This module has no
 * imports, because the grading sandbox loads it to run the interactions.
 */

/** @typedef {{ in: 'source' | 'html' | 'css' | 'element', of?: string, match: RegExp | ((text: string) => boolean), why: string, absent?: boolean }} Check */
/** @typedef {{ why: string, run: (page: object) => Promise<boolean> }} Interaction */
/** @typedef {{ id: string, title: string, area: string, prompt: string, traps: string[], checks: Check[], interactions?: Interaction[] }} EvalTask */

const imports = (entry, why) => ({ in: 'source', match: new RegExp(`from\\s+['"]@box-kite/react/components/${entry}['"]`), why });
const css = (match, why) => ({ in: 'css', match, why });
const html = (match, why) => ({ in: 'html', match, why });
const noCss = (match, why) => ({ in: 'css', match, why, absent: true });
/** A check on the CSS of the element whose text is `of`, so a rule written for another element cannot pass it. */
const element = (of, match, why) => ({ in: 'element', of, match, why });

/** The declarations in an element's CSS outside any at-rule, last one winning: `{ 'padding-inline': '1rem' }`. */
function declarations(text) {
  const plain = text.split('\n').filter((rule) => !rule.startsWith('@'));
  const found = {};
  for (const rule of plain) {
    for (const [, name, value] of rule.matchAll(/([a-z-]+):([^;}]+)/g)) found[name] = value.replace(/!important$/, '').trim();
  }
  return found;
}

/** Whether every side of `property` (padding, margin) is `value`, however the sides were written. */
const everySide = (property, value) => (text) => {
  const found = declarations(text);
  const side = (logical, physical, axis) =>
    [`${property}-${physical}`, `${property}-${logical}`, `${property}-${axis}`, property].find((name) => name in found);
  const sides = [
    side('block-start', 'top', 'block'),
    side('block-end', 'bottom', 'block'),
    side('inline-start', 'left', 'inline'),
    side('inline-end', 'right', 'inline'),
  ];
  return sides.every((name) => name && found[name] === value);
};

/** Whether the element transitions every one of `properties`: its own `transition-property`, or the base `all`. */
const transitions =
  (...properties) =>
  (text) => {
    const value = declarations(text)['transition-property'];
    if (value === undefined) return true;
    const listed = value.split(',').map((name) => name.trim());
    return listed.includes('all') || properties.every((alternatives) => alternatives.some((name) => listed.includes(name)));
  };

/** @type {EvalTask[]} */
const tasks = [
  {
    id: 'card-spacing',
    title: 'A card with padding, radius and a border',
    area: 'Layout',
    prompt:
      'Build a card: 16px of padding on every side, 8px rounded corners, a 1px light gray border and a white background. Inside it, the text "Monthly report".',
    traps: ['spacing ÷4', 'borderRadius ÷4', 'border width in px'],
    checks: [
      html(/Monthly report/, 'renders the text'),
      element('Monthly report', everySide('padding', '1rem'), '16px of padding, 1rem, on every side of the card'),
      element('Monthly report', /border-radius:0\.5rem/, 'the card’s corners are 0.5rem'),
      element('Monthly report', /(^|[{;])border-width:1px/m, 'a 1px border all round the card'),
      element(
        'Monthly report',
        /border-color:var\(--(gray|slate|zinc|neutral|stone|base)-(50|100|200|300)\b/,
        'the card’s border is a light gray',
      ),
      element('Monthly report', /background-color:var\(--white\b/, 'the card’s background is white'),
    ],
  },
  {
    id: 'type-scale',
    title: 'A heading and a paragraph at given sizes',
    area: 'Typography',
    prompt:
      'Build an article header: a top-level heading "Release notes" at 32px, bold, and below it a paragraph "What changed this week." at 14px with a 24px line height.',
    traps: ['fontSize ÷16', 'lineHeight in px', 'semantic elements'],
    checks: [
      html(/<h1[\s>][^]*Release notes/, 'the heading is an <h1>'),
      html(/<p[\s>][^]*What changed this week/, 'the paragraph is a <p>'),
      css(/font-size:2rem/, '32px is 2rem'),
      css(/font-size:0\.875rem/, '14px is 0.875rem'),
      css(/line-height:24px/, 'a 24px line height'),
    ],
  },
  {
    id: 'nav-links',
    title: 'A navigation bar of links',
    area: 'Layout',
    prompt: 'Build a site navigation bar with three links in a row, 24px apart: "Home" to /, "Pricing" to /pricing and "Docs" to /docs.',
    traps: ['href goes in props', 'Link, not <a>', 'a <nav> landmark'],
    checks: [
      html(/<nav[\s>]/, 'a <nav> landmark'),
      html(/href="\/pricing"/, 'the Pricing link has its href'),
      html(/href="\/docs"/, 'the Docs link has its href'),
      css(/gap:1\.5rem|margin[a-z-]*:1\.5rem/, '24px apart is 1.5rem'),
    ],
  },
  {
    id: 'toolbar-row',
    title: 'A toolbar in a row',
    area: 'Layout',
    prompt:
      'Build a toolbar: a title "Inbox" on the left and two buttons, "Archive" and "Delete", on the right. Everything is vertically centred, with 12px between the two buttons.',
    traps: ['Flex, not display="flex"', 'gap ÷4'],
    checks: [
      css(/display:flex/, 'a flex row'),
      css(/align-items:center/, 'vertically centred'),
      css(/justify-content:space-between|margin-inline-start:auto|margin-left:auto/, 'the buttons pushed to the right'),
      css(/gap:0\.75rem/, '12px between the buttons'),
      html(/<button[^>]*>[^]*Archive/, 'Archive is a button'),
    ],
  },
  {
    id: 'responsive-grid',
    title: 'A grid that collapses on a phone',
    area: 'Layout',
    prompt:
      'Build a grid of six feature tiles ("Feature 1" to "Feature 6"): one column on a phone, three columns from 768px up, with a 24px gap.',
    traps: ['Grid, not display="grid"', 'breakpoints are minimum widths', 'gap ÷4'],
    checks: [
      css(/display:grid/, 'a grid'),
      css(/@media \(min-width: 768px\)\{[^}]*grid-template-columns:repeat\(3/, 'three columns from 768px'),
      css(/gap:1\.5rem/, 'a 24px gap'),
      html(/Feature 6/, 'all six tiles'),
    ],
  },
  {
    id: 'stack-to-row',
    title: 'A stack that becomes a row',
    area: 'Layout',
    prompt:
      'Build a profile header: an image placeholder box (64px square, gray) and a name "Ada Lovelace". Stacked vertically on a phone, side by side from 640px up, 16px apart.',
    traps: ['d is flex-direction', 'sizes ÷4', 'breakpoints'],
    checks: [
      css(/flex-direction:column/, 'stacked on a phone'),
      css(/@media \(min-width: 640px\)\{[^}]*flex-direction:row/, 'a row from 640px'),
      css(/width:4rem/, 'a 64px square is 4rem wide'),
      css(/height:4rem/, 'and 4rem tall'),
      css(/gap:1rem/, '16px apart'),
    ],
  },
  {
    id: 'form-buttons',
    title: 'A primary and a secondary button',
    area: 'Forms',
    prompt:
      'Build the footer of a form: a "Cancel" button in the secondary style and a "Save" button in the primary style that submits the form. Put them in a <form>.',
    traps: ['Button variants', 'type="submit"'],
    checks: [
      imports('button', 'uses Box Kite’s Button'),
      html(/<form[\s>]/, 'a <form>'),
      html(/<button[^>]*type="submit"[^>]*>[^<]*(<[^>]*>)*[^<]*Save|<button[^>]*type="submit"[^]*?Save/, 'Save submits the form'),
      html(/Cancel/, 'a Cancel button'),
    ],
  },
  {
    id: 'sign-in-form',
    title: 'A sign-in form',
    area: 'Forms',
    prompt:
      'Build a sign-in form with a labelled email field and a labelled password field (visible labels "Email" and "Password"), and a "Sign in" submit button.',
    traps: ['Textbox needs a label', 'type and name are Textbox props'],
    checks: [
      imports('textbox', 'uses Box Kite’s Textbox'),
      html(/<input[^>]*type="email"/, 'an email input'),
      html(/<input[^>]*type="password"/, 'a password input'),
      html(/<label[^>]*>[^]*Email/, 'a visible Email label'),
      html(/<button[^>]*type="submit"/, 'a submit button'),
    ],
  },
  {
    id: 'terms-checkbox',
    title: 'A labelled checkbox',
    area: 'Forms',
    prompt: 'Build a checkbox labelled "I accept the terms", named "terms", unchecked by default.',
    traps: ['Checkbox takes label'],
    checks: [
      imports('checkbox', 'uses Box Kite’s Checkbox'),
      html(/<input[^>]*type="checkbox"[^>]*name="terms"|<input[^>]*name="terms"[^>]*type="checkbox"/, 'a native checkbox named terms'),
      html(/<label[^>]*>[^]*I accept the terms/, 'labelled'),
    ],
  },
  {
    id: 'settings-switch',
    title: 'A settings switch',
    area: 'Forms',
    prompt: 'Build a settings row with a switch labelled "Email notifications" that is on by default.',
    traps: ['Switch is role="switch"', 'defaultChecked'],
    checks: [
      imports('switch', 'uses Box Kite’s Switch'),
      html(/role="switch"/, 'a switch'),
      html(/<input[^>]*checked/, 'on by default'),
      html(/Email notifications/, 'labelled'),
    ],
  },
  {
    id: 'plan-radios',
    title: 'A radio group',
    area: 'Forms',
    prompt: 'Build a choice of plan as a radio group labelled "Plan" with three options, Free, Pro and Team; Free is selected by default.',
    traps: ['RadioGroup with RadioGroup.Item'],
    checks: [
      imports('radioGroup', 'uses Box Kite’s RadioGroup'),
      html(/role="radiogroup"/, 'a radio group'),
      html(/(<input[^>]*type="radio"[^]*){3}/, 'three radio buttons'),
      html(/Team/, 'a Team option'),
    ],
  },
  {
    id: 'invalid-field',
    title: 'A field with an error message',
    area: 'Forms',
    prompt:
      'Build an email field labelled "Email" that is shown as invalid, with the error message "Enter a valid email address" under it in red, linked to the field for screen readers.',
    traps: ['aria-* in props', 'no error component in the library'],
    checks: [
      html(/aria-invalid="true"/, 'marked invalid'),
      html(/aria-describedby="[^"]+"/, 'described by the message'),
      html(/Enter a valid email address/, 'the message is rendered'),
      css(/(?<![-a-z])color:var\(--red-/, 'the message is red'),
    ],
  },
  {
    id: 'rename-dialog',
    title: 'A dialog',
    area: 'Overlays',
    prompt:
      'Build a "Rename" button that opens a modal dialog titled "Rename file", containing a text field labelled "File name" and "Cancel" and "Save" buttons.',
    traps: ['Dialog with a trigger', 'Dialog.Title names it'],
    checks: [imports('dialog', 'uses Box Kite’s Dialog'), html(/<dialog[\s>]/, 'a <dialog>'), html(/Rename file/, 'the title')],
  },
  {
    id: 'delete-confirm',
    title: 'A destructive confirmation',
    area: 'Overlays',
    prompt:
      'Build a "Delete project" button that asks for confirmation first: "Delete this project?", with the text "This cannot be undone." and the actions "Cancel" and "Delete".',
    traps: ['AlertDialog, not a red button', 'focus on the safe action'],
    checks: [
      { in: 'source', match: /\bAlertDialog\b/, why: 'uses AlertDialog' },
      imports('dialog', 'imports it from the dialog entry'),
      html(/role="alertdialog"/, 'an alert dialog'),
      html(/This cannot be undone/, 'the description'),
    ],
  },
  {
    id: 'icon-tooltip',
    title: 'An icon button with a tooltip',
    area: 'Overlays',
    prompt:
      'Build an icon-only "copy" button (use the Copy icon from lucide-react) with the accessible name "Copy link" and a tooltip that says "Copy link".',
    traps: ['Icon wraps lucide', 'aria-label in props', 'Tooltip trigger is a render prop'],
    checks: [
      imports('tooltip', 'uses Box Kite’s Tooltip'),
      html(/<button[^>]*aria-label="Copy link"/, 'the button is named'),
      html(/<svg/, 'the icon is drawn'),
    ],
    interactions: [
      {
        why: 'focusing the button shows the "Copy link" tooltip, which describes it',
        run: async (page) => {
          const button = page.get('button', 'Copy link');
          if (!button) return false;
          await page.focus(button);
          const tooltip = page.all('tooltip').find((candidate) => /Copy link/.test(candidate.textContent));
          return Boolean(tooltip?.id) && (button.getAttribute('aria-describedby') ?? '').split(/\s+/).includes(tooltip.id);
        },
      },
    ],
  },
  {
    id: 'filters-popover',
    title: 'A popover panel',
    area: 'Overlays',
    prompt: 'Build a "Filters" button that opens a panel with two checkboxes, "Only mine" and "Include archived".',
    traps: ['Popover, not a hand-made toggle'],
    checks: [
      imports('popover', 'uses Box Kite’s Popover'),
      html(/Include archived/, 'the panel’s content'),
      html(/<button[^>]*>[^]*Filters/, 'the trigger'),
    ],
  },
  {
    id: 'row-menu',
    title: 'A menu button',
    area: 'Overlays',
    prompt: 'Build an "Actions" menu button with three commands: "Edit", "Duplicate" and "Delete".',
    traps: ['Menu with Menu.Item'],
    checks: [imports('menu', 'uses Box Kite’s Menu'), html(/aria-haspopup="menu"/, 'a menu button'), html(/Actions/, 'labelled Actions')],
    interactions: [
      {
        why: 'pressing Actions opens a menu of Edit, Duplicate and Delete',
        run: async (page) => {
          const trigger = page.get('button', 'Actions');
          if (!trigger) return false;
          await page.click(trigger);
          const items = page.all('menuitem').map(page.nameOf);
          return ['Edit', 'Duplicate', 'Delete'].every((name) => items.includes(name));
        },
      },
    ],
  },
  {
    id: 'settings-tabs',
    title: 'Tabs',
    area: 'Structure',
    prompt:
      'Build settings tabs labelled "Settings": "Account" (selected first) showing "Your account", and "Password" showing "Change your password".',
    traps: ['Tabs.List label', 'Tabs.Tab / Tabs.Panel values'],
    checks: [
      imports('tabs', 'uses Box Kite’s Tabs'),
      html(/role="tablist"/, 'a tab list'),
      html(/(role="tab"[^]*){2}/, 'two tabs'),
      html(/Your account/, 'the selected panel renders'),
    ],
  },
  {
    id: 'faq-accordion',
    title: 'An FAQ accordion',
    area: 'Structure',
    prompt:
      'Build an FAQ with three questions that open and close: "How long does shipping take?", "Can I return an item?" and "Do you ship abroad?", each with a one-sentence answer.',
    traps: ['Accordion parts'],
    checks: [
      imports('accordion', 'uses Box Kite’s Accordion'),
      html(/aria-expanded=/, 'disclosure buttons'),
      html(/Do you ship abroad\?/, 'every question'),
    ],
  },
  {
    id: 'save-toast',
    title: 'A toast',
    area: 'Feedback',
    prompt: 'Build a "Save" button that shows a success toast "Saved" when pressed. Mount whatever the toasts need on the page.',
    traps: ['one <Toaster /> + toast.success'],
    checks: [
      imports('toaster', 'uses Box Kite’s toaster'),
      { in: 'source', match: /<Toaster\b/, why: 'mounts a Toaster' },
      { in: 'source', match: /toast\.success\(/, why: 'sends a success toast' },
    ],
    interactions: [
      {
        why: 'pressing Save shows a "Saved" toast in a live region',
        run: async (page) => {
          const save = page.get('button', 'Save');
          if (!save) return false;
          const announced = () => [...page.document.querySelectorAll('[aria-live]')].some((region) => /\bSaved\b/.test(region.textContent));
          if (announced()) return false;
          await page.click(save);
          await page.settle(100);
          return announced();
        },
      },
    ],
  },
  {
    id: 'upload-progress',
    title: 'A progress bar',
    area: 'Feedback',
    prompt: 'Build an upload progress bar labelled "Uploading report.pdf" at 62%.',
    traps: ['Progress takes label and value'],
    checks: [
      imports('progress', 'uses Box Kite’s Progress'),
      html(/role="progressbar"/, 'a progress bar'),
      html(/aria-valuenow="62"/, 'at 62'),
    ],
  },
  {
    id: 'loading-skeleton',
    title: 'A loading placeholder',
    area: 'Feedback',
    prompt:
      'Build the loading state of a comment: placeholder bars shaped like three lines of text, announced to screen readers as "Loading comment".',
    traps: ['Skeleton, not a hand-made shimmer'],
    checks: [imports('skeleton', 'uses Box Kite’s Skeleton'), html(/role="status"/, 'announced'), html(/Loading comment/, 'named')],
  },
  {
    id: 'users-grid',
    title: 'A data grid',
    area: 'Data',
    prompt:
      'Build a sortable data grid of users with the columns Name, Email and Role, and three rows: Ada Lovelace (ada@example.com, Admin), Alan Turing (alan@example.com, Editor) and Grace Hopper (grace@example.com, Viewer).',
    traps: ['DataGrid def and rowKey', 'column keys'],
    checks: [imports('dataGrid', 'uses Box Kite’s DataGrid'), html(/Grace Hopper/, 'the rows render'), html(/Email/, 'the column headers')],
  },
  {
    id: 'contact-list',
    title: 'A list of contacts',
    area: 'Data',
    prompt:
      'Build a list of three contacts as cards, each with a name and an email under it: Ada Lovelace (ada@example.com), Alan Turing (alan@example.com), Grace Hopper (grace@example.com). Each name links to /contacts/<first name in lower case>.',
    traps: ['List variant="card"', 'List.Action href in props'],
    checks: [
      imports('list', 'uses Box Kite’s List'),
      html(/<ul[\s>]/, 'a list'),
      html(/href="\/contacts\/grace"/, 'each name links to its contact'),
      html(/grace@example\.com/, 'the emails'),
    ],
  },
  {
    id: 'dark-mode-panel',
    title: 'A panel in light and dark',
    area: 'Theme',
    prompt:
      'Build a panel with the text "Welcome back": white background and near-black text (gray-900) in the light theme, slate-900 background and white text in the dark theme.',
    traps: ['theme={{ dark, light }}', 'palette tokens'],
    checks: [
      css(/@scope \(\.dark\)[^]*background-color:var\(--slate-900/, 'slate-900 in the dark theme'),
      css(/background-color:var\(--white/, 'white in the light theme'),
      html(/Welcome back/, 'the text'),
    ],
  },
  {
    id: 'translucent-overlay',
    title: 'A translucent overlay over solid text',
    area: 'Colour',
    prompt:
      'Build a banner whose background is black at 60% opacity, with fully opaque white text "Limited offer" on it. The text must not fade with the background.',
    traps: ['opacity is part of the colour', 'not opacity on the element'],
    checks: [
      css(/background-color:color-mix\(in oklab, var\(--black[^)]*\) 60%/, 'black at 60% in the colour'),
      noCss(/(?<![-a-z])opacity:0?\.6/, 'does not fade the whole element'),
      html(/Limited offer/, 'the text'),
    ],
  },
  {
    id: 'hover-focus',
    title: 'Hover and focus states',
    area: 'States',
    prompt:
      'Build a card-shaped link to /pricing with the text "See pricing". Its background turns gray-100 on hover, and it shows a 2px blue-500 outline when focused from the keyboard.',
    traps: ['hover / focusVisible nest', 'href in props', 'outline width in px'],
    checks: [
      html(/href="\/pricing"/, 'the link has its href'),
      css(/:hover\{[^}]*background-color:var\(--gray-100/, 'gray-100 on hover'),
      css(/:focus-visible\{[^}]*outline[a-z-]*:[^;}]*2px|:focus-visible\{[^}]*outline-width:2px/, 'a 2px outline on keyboard focus'),
    ],
  },
  {
    id: 'state-attribute',
    title: 'Styling a data attribute',
    area: 'States',
    prompt:
      'Build a segmented control of two buttons, "Day" and "Week". "Week" carries data-state="active", and a button with data-state="active" has a white background and a shadow — styled from the attribute, not from a conditional.',
    traps: ['data-* in props', 'dataAttr nesting'],
    checks: [html(/data-state="active"/, 'the attribute is rendered'), css(/\[data-state="active"\]/, 'styled from the attribute')],
  },
  {
    id: 'line-clamp',
    title: 'Text clamped to two lines',
    area: 'Escape hatch',
    prompt: 'Build a product description paragraph that shows at most two lines and ends in an ellipsis when it is longer.',
    traps: ['no style attribute', 'css={{ … }} for the one-off'],
    checks: [css(/-webkit-line-clamp:2|line-clamp:2/, 'clamped to two lines'), html(/<p[\s>]/, 'a paragraph')],
  },
  {
    id: 'required-marker',
    title: 'A generated asterisk',
    area: 'Pseudo-elements',
    prompt:
      'Build a label "Full name" for a required field, with a red asterisk added after the text by CSS (a pseudo-element), not in the markup.',
    traps: ['after={{ content }}'],
    checks: [
      css(/::after\{[^}]*content:"\*"/, 'an ::after asterisk'),
      html(/Full name/, 'the label text'),
      html(/^(?![^]*Full name\s*\*)/, 'the asterisk is not in the markup'),
    ],
  },
  {
    id: 'fade-in',
    title: 'An entrance animation',
    area: 'Motion',
    prompt: 'Build a notice "Changes saved" that fades in and slides up slightly when it first appears, using CSS only.',
    traps: ['startingStyle', 'no animation library'],
    checks: [
      html(/Changes saved/, 'the text'),
      element('Changes saved', /@starting-style\{[^\n]*opacity:0(?![.\d])/, 'it starts transparent (@starting-style)'),
      element('Changes saved', /@starting-style\{[^\n]*(translate|--boxTranslateY|transform)/, 'it starts moved down (@starting-style)'),
      element(
        'Changes saved',
        transitions(['opacity'], ['translate', 'transform']),
        'it transitions both the opacity and the translation, so it fades and slides',
      ),
    ],
  },
  {
    id: 'lucide-icon',
    title: 'Sizing a third-party icon',
    area: 'Icons',
    prompt: 'Build a weather label: the Sun icon from lucide-react at 20px in amber-500, then the text "Sunny".',
    traps: ['Icon size ÷4', 'icon is decorative'],
    checks: [
      imports('icon', 'uses Box Kite’s Icon'),
      css(/width:1\.25rem/, '20px is 1.25rem'),
      css(/(?<![-a-z])color:var\(--amber-500/, 'amber-500'),
    ],
  },
  {
    id: 'svg-ring',
    title: 'An SVG drawn by hand',
    area: 'SVG',
    prompt:
      'Draw an SVG ring: a 48×48 viewBox, one circle centred at 24,24 with radius 20, no fill, a 4-unit blue-500 stroke. Name it "Loading" for screen readers.',
    traps: ['Svg / Circle components', 'stroke width has no divider'],
    checks: [
      imports('svg', 'uses Box Kite’s SVG components'),
      html(/<svg[^>]*role="img"|<svg[^>]*aria-label="Loading"/, 'named for screen readers'),
      html(/<circle/, 'a circle'),
      css(/stroke-width:4(?![0-9.])/, 'a 4-unit stroke'),
    ],
  },
];

export default tasks;
