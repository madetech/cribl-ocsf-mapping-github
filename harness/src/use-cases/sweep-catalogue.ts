import { type OcsfViolation, validateOcsfEvent } from '../domain/ocsf/validate.ts';
import { resolve } from '../domain/lookup.ts';
import { normaliseOutput } from '../domain/output.ts';
import { synthesiseEvent } from '../domain/synthesise-event.ts';
import type { CatalogueSource, MappingLookupSource, PackRunner, SchemaSource } from './ports.ts';

export type SweepError = 'CategoryNotInLookup' | 'SchemaViolation' | 'EventMissing' | 'ClassDiffersFromLookup' | 'PackReportedErrors' | 'PackDidNotRun';

export interface SweepFailure {
  action: string;
  errors: SweepError[];
  violations: OcsfViolation[];
}

export interface SweepCatalogueResponse {
  successful: boolean;
  actionsChecked: number;
  failures: SweepFailure[];
}

const BATCH_SIZE = 500;
const PACK_ID = 'github-audit-ocsf';

export class SweepCatalogue {
  private readonly catalogue: CatalogueSource;
  private readonly lookup: MappingLookupSource;
  private readonly runner: PackRunner;
  private readonly schema: SchemaSource;

  constructor(catalogue: CatalogueSource, lookup: MappingLookupSource, runner: PackRunner, schema: SchemaSource) {
    this.catalogue = catalogue;
    this.lookup = lookup;
    this.runner = runner;
    this.schema = schema;
  }

  async execute(): Promise<SweepCatalogueResponse> {
    const schema = await this.schema.load();
    const { rows, overrides } = await this.lookup.load();
    const unique = new Map((await this.catalogue.load()).map((action) => [action.action, action]));
    const actions = [...unique.values()];
    const failures: SweepFailure[] = [];

    for (let start = 0; start < actions.length; start += BATCH_SIZE) {
      const batch = actions.slice(start, start + BATCH_SIZE);
      const run = await this.runner.run(batch.map((action, index) => synthesiseEvent(action, start + index)));
      const outputByIndex = new Map(run.events.map((event, position) => [typeof event['__id'] === 'number' ? event['__id'] : position, event]));

      batch.forEach((action, index) => {
        const errors: SweepError[] = [];
        let violations: OcsfViolation[] = [];
        const expected = resolve(rows, overrides, action.action);
        const output = outputByIndex.get(index);
        if (!expected) errors.push('CategoryNotInLookup');
        if (run.errors.length > 0) {
          errors.push('PackReportedErrors');
        } else if (!output) {
          errors.push('EventMissing');
        } else if (output['__packId'] !== PACK_ID) {
          errors.push('PackDidNotRun');
        } else {
          if (expected && output['class_uid'] !== expected.classUid) errors.push('ClassDiffersFromLookup');
          violations = validateOcsfEvent(schema, normaliseOutput(output));
          if (violations.length > 0) errors.push('SchemaViolation');
        }
        if (errors.length > 0) failures.push({ action: action.action, errors, violations });
      });
    }

    return { successful: failures.length === 0, actionsChecked: actions.length, failures };
  }
}
