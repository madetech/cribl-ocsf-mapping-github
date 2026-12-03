import type { ExpectedOutput, Sample } from '../domain/expected-output.ts';
import { type OcsfViolation, validateOcsfEvent } from '../domain/ocsf/validate.ts';
import { diffEvents, normaliseOutput } from '../domain/output.ts';
import type { ExpectedOutputSource, PackRunner, SampleSource, SchemaSource } from './ports.ts';

export type VerifySamplesError =
  | 'SampleHasNoFixture'
  | 'FixtureHasNoSample'
  | 'OutputDiffersFromFixture'
  | 'SchemaViolation'
  | 'EventCountMismatch'
  | 'PackReportedErrors'
  | 'PackDidNotRun';

export interface SampleResult {
  sample: string;
  errors: VerifySamplesError[];
  differences: string[];
  violations: OcsfViolation[];
}

export interface VerifySamplesResponse {
  successful: boolean;
  results: SampleResult[];
}

const PACK_ID = 'github-audit-ocsf';

export class VerifySamples {
  private readonly samples: SampleSource;
  private readonly expected: ExpectedOutputSource;
  private readonly runner: PackRunner;
  private readonly schema: SchemaSource;

  constructor(samples: SampleSource, expected: ExpectedOutputSource, runner: PackRunner, schema: SchemaSource) {
    this.samples = samples;
    this.expected = expected;
    this.runner = runner;
    this.schema = schema;
  }

  async execute(): Promise<VerifySamplesResponse> {
    const schema = await this.schema.load();
    const samples = await this.samples.list();
    const fixtures = await this.expected.list();
    const fixtureBySample = new Map(fixtures.map((f) => [f.sample, f]));
    const sampleNames = new Set(samples.map((s) => s.name));
    const results = new Map<string, SampleResult>();
    const result = (name: string): SampleResult => {
      let entry = results.get(name);
      if (!entry) {
        entry = { sample: name, errors: [], differences: [], violations: [] };
        results.set(name, entry);
      }
      return entry;
    };

    const groups = new Map<string, { variables: Record<string, string>; pairs: { sample: Sample; fixture: ExpectedOutput }[] }>();
    for (const sample of samples) {
      const fixture = fixtureBySample.get(sample.name);
      if (!fixture) {
        result(sample.name).errors.push('SampleHasNoFixture');
        continue;
      }
      const variables = fixture.variables ?? {};
      const key = JSON.stringify(Object.entries(variables).sort());
      const group = groups.get(key) ?? { variables, pairs: [] };
      group.pairs.push({ sample, fixture });
      groups.set(key, group);
      result(sample.name);
    }
    for (const fixture of fixtures) {
      if (!sampleNames.has(fixture.sample)) result(fixture.sample).errors.push('FixtureHasNoSample');
    }

    for (const group of groups.values()) {
      const inputs: Record<string, unknown>[] = [];
      const owner: string[] = [];
      for (const { sample } of group.pairs) {
        for (const event of sample.events) {
          inputs.push(event);
          owner.push(sample.name);
        }
      }
      const run = await this.runner.run(inputs, group.variables);
      const outputsBySample = new Map<string, Record<string, unknown>[]>();
      run.events.forEach((output, position) => {
        const index = typeof output['__id'] === 'number' ? output['__id'] : position;
        const name = owner[index];
        if (name === undefined) return;
        outputsBySample.set(name, [...(outputsBySample.get(name) ?? []), output]);
      });

      for (const { sample, fixture } of group.pairs) {
        const entry = result(sample.name);
        if (run.errors.length > 0) {
          entry.errors.push('PackReportedErrors');
          continue;
        }
        const outputs = outputsBySample.get(sample.name) ?? [];
        if (outputs.some((o) => o['__packId'] !== PACK_ID)) {
          entry.errors.push('PackDidNotRun');
          continue;
        }
        if (outputs.length !== fixture.expected.length) {
          entry.errors.push('EventCountMismatch');
          continue;
        }
        outputs.forEach((output, index) => {
          const actual = normaliseOutput(output);
          const prefix = fixture.expected.length > 1 ? `[${index}].` : '';
          entry.differences.push(...diffEvents(fixture.expected[index] ?? {}, actual).map((d) => prefix + d));
          if (output['__ocsf_mapped'] !== false) entry.violations.push(...validateOcsfEvent(schema, actual));
        });
        if (entry.differences.length > 0) entry.errors.push('OutputDiffersFromFixture');
        if (entry.violations.length > 0) entry.errors.push('SchemaViolation');
      }
    }

    const ordered = [...results.values()];
    return { successful: ordered.every((r) => r.errors.length === 0), results: ordered };
  }
}
