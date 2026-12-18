/**
 * Runs one model-written answer, already bundled by `grade.mjs`, in a process of its own. The parent starts it
 * under Node's permission model (read access to the bundle and `node_modules` only: no writes, no child process,
 * no worker, no addon, and on a Node with `--allow-net` no network) with an empty environment and a time limit.
 * Here, before the answer loads, the network globals go and its imports are limited to the app's packages.
 *
 *   node eval/sandbox.mjs <bundle> render              server render: the HTML, the CSS and the engine's verdicts
 *   node eval/sandbox.mjs <bundle> interact <task id>  render in a DOM and run the task's interactions
 *
 * The one reply goes to the parent over IPC; nothing the answer prints is read.
 */
import { isBuiltin, registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const [bundle, mode, taskId] = process.argv.slice(2);
const bundleUrl = pathToFileURL(bundle).href;
const PACKAGES = /^(react|react-dom|lucide-react)(\/|$)/;
// The process's own global, kept before the DOM is installed: happy-dom's window takes over `globalThis` itself.
const GLOBAL = globalThis;

let replied = false;
function reply(message) {
  if (replied) return;
  replied = true;
  process.send?.(message, () => process.exit(0));
}

// The verdicts are captured before the answer runs, and the answer cannot put console.warn back.
const warnings = [];
Object.defineProperty(console, 'warn', {
  value: (...args) => {
    const text = args.map(String).join(' ');
    if (text.startsWith('[box-kite]')) warnings.push(text.slice('[box-kite] '.length));
  },
  writable: false,
  configurable: false,
});

/** A DOM for the interactions, with every way of loading something over the network switched off. */
async function installDom() {
  const { Window } = await import('happy-dom');
  const window = new Window({
    url: 'http://localhost/',
    settings: {
      disableJavaScriptFileLoading: true,
      disableJavaScriptEvaluation: true,
      disableCSSFileLoading: true,
      disableIframePageLoading: true,
      navigation: { disableMainFrameNavigation: true, disableChildFrameNavigation: true, disableChildPageNavigation: true },
    },
  });
  // Node's own DOMException must stay: replacing it on the process global trips an assertion inside Node.
  const keep = new Set(['undefined', 'NaN', 'Infinity', 'process', 'console', 'DOMException']);
  for (const key of Object.getOwnPropertyNames(window)) {
    if (keep.has(key)) continue;
    try {
      Object.defineProperty(GLOBAL, key, { value: window[key], configurable: true, writable: true });
    } catch {
      // A few of Node's own globals are not configurable; the DOM does not need them.
    }
  }
  window.IS_REACT_ACT_ENVIRONMENT = true;
  GLOBAL.IS_REACT_ACT_ENVIRONMENT = true;

  return window;
}

/** No network from here on, and no module the app does not have. */
function lockDown() {
  const refuse = (name) =>
    function () {
      throw new Error(`${name} is not available while grading`);
    };
  for (const target of new Set([GLOBAL, globalThis, GLOBAL.window].filter(Boolean))) {
    for (const name of ['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest']) {
      Object.defineProperty(target, name, { value: refuse(name), configurable: false, writable: false });
    }
  }
  for (const name of ['getBuiltinModule', 'binding', '_linkedBinding', 'dlopen']) {
    Object.defineProperty(process, name, { value: refuse(`process.${name}`), configurable: false, writable: false });
  }
  registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL === bundleUrl && (isBuiltin(specifier) || !PACKAGES.test(specifier))) {
        throw new Error(`the answer imports "${specifier}", which is not one of the app's packages`);
      }
      return next(specifier, context);
    },
  });
}

/** A component React can render: a function or class, or `memo`/`forwardRef` around one. Never an element. */
function isComponentType(value) {
  if (typeof value === 'function') return true;
  return (
    typeof value === 'object' &&
    value !== null &&
    (value.$$typeof === Symbol.for('react.memo') || value.$$typeof === Symbol.for('react.forward_ref'))
  );
}

const fail = (code, error) => reply({ error: { code, detail: error instanceof Error ? error.message : String(error) } });

async function main() {
  if (mode !== 'render' && mode !== 'interact') throw new Error(`unknown mode ${mode}`);

  const window = mode === 'interact' ? await installDom() : null;
  const React = await import('react');
  const server = mode === 'render' ? await import('react-dom/server') : null;
  const client = mode === 'interact' ? await import('react-dom/client') : null;
  await import('lucide-react');
  const task = mode === 'interact' ? (await import('./tasks.mjs')).default.find((candidate) => candidate.id === taskId) : null;
  lockDown();

  let answer;
  try {
    answer = await import(bundleUrl);
  } catch (error) {
    return fail('render-threw', error);
  }
  if (!isComponentType(answer.default)) return fail('no-component', 'the default export is not a React component');

  if (server) {
    try {
      const html = server.renderToStaticMarkup(React.createElement(answer.default));
      // A warning's prose is imported on demand, so it lands a tick after the render.
      await new Promise((settle) => setTimeout(settle, 30));
      return reply({ html, css: answer.getStyles(), warnings });
    } catch (error) {
      return fail('render-threw', error);
    }
  }

  const container = document.createElement('div');
  document.body.append(container);
  try {
    await React.act(async () => client.createRoot(container).render(React.createElement(answer.default)));
  } catch (error) {
    return fail('render-threw', error);
  }

  const page = createPage(window, React.act);
  const failed = [];
  for (const [index, interaction] of (task?.interactions ?? []).entries()) {
    let passed = false;
    try {
      passed = Boolean(await interaction.run(page));
    } catch {
      passed = false;
    }
    if (!passed) failed.push(index);
  }

  return reply({ failed });
}

/** What an interaction can do: find by role and name, click, focus, and wait for React and the timers. */
function createPage(window, act) {
  const nameOf = (element) => (element.getAttribute('aria-label') ?? element.textContent ?? '').replace(/\s+/g, ' ').trim();
  const settle = (ms = 50) => act(() => new Promise((done) => setTimeout(done, ms)));

  const page = {
    document,
    all: (role) =>
      [...document.querySelectorAll(role === 'button' ? 'button, [role="button"]' : `[role="${role}"]`)].filter(
        (element) => role !== 'button' || !element.getAttribute('role') || element.getAttribute('role') === 'button',
      ),
    get: (role, name) => page.all(role).find((element) => (name instanceof RegExp ? name.test(nameOf(element)) : nameOf(element) === name)),
    nameOf,
    settle,
    async click(element) {
      await act(async () => {
        element.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true }));
        element.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true }));
        element.click();
      });
      await settle();
    },
    async focus(element) {
      await act(async () => element.focus());
      await settle();
    },
  };

  return page;
}

main().catch((error) => fail('render-threw', error));
