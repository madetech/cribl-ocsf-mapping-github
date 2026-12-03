export interface RawSchemaFiles {
  version: string;
  dictionary: unknown;
  categories: unknown;
  events: Record<string, unknown>;
  objects: Record<string, unknown>;
  profiles: Record<string, unknown>;
}
