import { readFileSync } from "node:fs";
import { parse } from "yaml";

export interface Step {
  name?: string;
  id?: string;
  uses?: string;
  run?: string;
  if?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
  "continue-on-error"?: boolean;
}

export interface Trigger {
  branches?: string[];
  types?: string[];
}

export interface Concurrency {
  group: string;
  "cancel-in-progress"?: boolean | string;
  queue?: string;
}

export interface Job {
  name?: string;
  if?: string;
  needs?: string | string[];
  "runs-on"?: string;
  permissions?: Record<string, string>;
  concurrency?: Concurrency;
  env?: Record<string, string>;
  steps: Step[];
}

export interface Workflow {
  name?: string;
  on: Record<string, Trigger | null>;
  permissions?: Record<string, string>;
  concurrency?: Concurrency;
  env?: Record<string, string>;
  jobs: Record<string, Job>;
}

export const yaml = <T>(path: string): T =>
  parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")) as T;

export const workflow = (name: string) => yaml<Workflow>(`.github/workflows/${name}.yml`);
