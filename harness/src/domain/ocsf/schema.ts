export interface RawSchemaFiles {
  version: string;
  dictionary: unknown;
  categories: unknown;
  events: Record<string, unknown>;
  objects: Record<string, unknown>;
  profiles: Record<string, unknown>;
}

export type Requirement = 'required' | 'recommended' | 'optional';

export type BaseJsonType = 'string' | 'integer' | 'number' | 'boolean' | 'json';

export interface AttributeSpec {
  name: string;
  type: string;
  objectType?: string;
  isArray: boolean;
  requirement: Requirement;
  enumValues?: Record<string, string>;
  profile?: string;
  siblingOf?: string;
}

export interface Constraints {
  atLeastOne?: string[];
  justOne?: string[];
}

export interface ObjectSpec {
  name: string;
  attributes: Map<string, AttributeSpec>;
  constraints: Constraints;
}

export interface ClassSpec {
  uid: number;
  name: string;
  caption: string;
  categoryUid: number;
  categoryName: string;
  attributes: Map<string, AttributeSpec>;
  constraints: Constraints;
}

export interface OcsfSchema {
  version: string;
  classes: Map<number, ClassSpec>;
  objects: Map<string, ObjectSpec>;
  scalarTypes: Map<string, BaseJsonType>;
}
