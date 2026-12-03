import { compileSchema } from '../domain/ocsf/compile-schema.ts';
import type { OcsfSchema } from '../domain/ocsf/schema.ts';
import type { SchemaSource } from '../use-cases/ports.ts';
import { loadRawSchemaFiles } from './cached-ocsf-schema-files.ts';

export class CachedSchemaSource implements SchemaSource {
  private readonly dir: string;
  private schema: OcsfSchema | undefined;

  constructor(dir: string) {
    this.dir = dir;
  }

  async load(): Promise<OcsfSchema> {
    this.schema ??= compileSchema(loadRawSchemaFiles(this.dir));
    return this.schema;
  }
}
