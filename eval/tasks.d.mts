export interface Check {
  in: 'source' | 'html' | 'css' | 'element';
  /** For `element`: the text of the element whose own CSS is checked. */
  of?: string;
  match: RegExp | ((text: string) => boolean);
  why: string;
  absent?: boolean;
}

export interface Interaction {
  why: string;
  run: (page: unknown) => Promise<boolean>;
}

export interface EvalTask {
  id: string;
  title: string;
  area: string;
  prompt: string;
  traps: string[];
  checks: Check[];
  interactions?: Interaction[];
}

declare const tasks: EvalTask[];
export default tasks;
