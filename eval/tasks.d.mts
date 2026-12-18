export interface Check {
  in: 'source' | 'html' | 'css';
  match: RegExp;
  why: string;
  absent?: boolean;
}

export interface EvalTask {
  id: string;
  title: string;
  area: string;
  prompt: string;
  traps: string[];
  checks: Check[];
}

declare const tasks: EvalTask[];
export default tasks;
