import type { CatalogueAction } from '../domain/catalogue.ts';
import type { ExpectedOutput, Sample } from '../domain/expected-output.ts';
import type { LookupRow } from '../domain/lookup.ts';
import type { OcsfSchema } from '../domain/ocsf/schema.ts';

export interface SchemaSource {
  load(): Promise<OcsfSchema>;
}

export interface PackRunResult {
  events: Record<string, unknown>[];
  errors: string[];
}

export interface PackRunner {
  run(events: Record<string, unknown>[], variables?: Record<string, string>): Promise<PackRunResult>;
}

export interface PipelineFunctionSummary {
  id: string;
  final: boolean;
  filter?: string;
  processor?: string;
}

export interface PipelineSummary {
  id: string;
  functions: PipelineFunctionSummary[];
}

export interface RouteSummary {
  id: string;
  pipeline: string;
  final: boolean;
  filter: string;
}

export interface PackInspector {
  pipelines(): Promise<PipelineSummary[]>;
  routes(): Promise<RouteSummary[]>;
}

export interface SampleSource {
  list(): Promise<Sample[]>;
}

export interface ExpectedOutputSource {
  list(): Promise<ExpectedOutput[]>;
}

export interface MappingLookupSource {
  load(): Promise<{ rows: LookupRow[]; overrides: LookupRow[] }>;
}

export interface CatalogueSource {
  load(): Promise<CatalogueAction[]>;
}
