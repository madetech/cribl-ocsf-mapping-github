import type { OcsfSchema } from '../domain/ocsf/schema.ts';

export interface SchemaSource {
  load(): Promise<OcsfSchema>;
}
