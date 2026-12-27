import { readFileSync } from "node:fs";
import { parse } from "yaml";

export interface Step {
  uses?: string;
  run?: string;
  if?: string;
  with?: Record<string, unknown>;
  "continue-on-error"?: boolean;
}

export interface Workflow {
  on: Record<string, { branches: string[] }>;
  jobs: Record<string, { if?: string; steps: Step[] }>;
}

export const yaml = <T>(path: string): T =>
  parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")) as T;

export const workflow = (name: string) => yaml<Workflow>(`.github/workflows/${name}.yml`);
