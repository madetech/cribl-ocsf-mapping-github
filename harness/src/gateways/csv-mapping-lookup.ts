import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type LookupRow, parseLookupCsv } from '../domain/lookup.ts';
import type { MappingLookupSource } from '../use-cases/ports.ts';

export class CsvMappingLookup implements MappingLookupSource {
  private readonly lookupsDir: string;

  constructor(lookupsDir: string) {
    this.lookupsDir = lookupsDir;
  }

  async load(): Promise<{ rows: LookupRow[]; overrides: LookupRow[] }> {
    const read = (file: string) => parseLookupCsv(readFileSync(join(this.lookupsDir, file), 'utf8'));
    return { rows: read('github_audit_ocsf_actions.csv'), overrides: read('github_audit_ocsf_actions_overrides.csv') };
  }
}
