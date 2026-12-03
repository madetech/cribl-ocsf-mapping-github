import type { AttributeSpec, BaseJsonType, ClassSpec, Constraints, ObjectSpec, OcsfSchema, RawSchemaFiles, Requirement } from './schema.ts';

type Json = Record<string, unknown>;

interface RawAttribute {
  type?: string;
  is_array?: boolean;
  requirement?: Requirement;
  enum?: Record<string, { caption?: string }>;
  sibling?: string;
}

interface RawDefinition {
  name?: string;
  caption?: string;
  category?: string;
  uid?: number;
  extends?: string;
  attributes?: Record<string, unknown>;
  constraints?: { at_least_one?: string[]; just_one?: string[] };
}

const baseTypes: Record<string, BaseJsonType> = {
  string_t: 'string',
  integer_t: 'integer',
  long_t: 'integer',
  float_t: 'number',
  boolean_t: 'boolean',
  json_t: 'json',
};

function asJson(value: unknown): Json {
  return value !== null && typeof value === 'object' ? (value as Json) : {};
}

function enumCaptions(raw: RawAttribute['enum']): Record<string, string> | undefined {
  if (!raw) return undefined;
  return Object.fromEntries(Object.entries(raw).map(([id, value]) => [id, value.caption ?? '']));
}

function mergeEnums(...enums: (Record<string, string> | undefined)[]): Record<string, string> | undefined {
  const present = enums.filter((e): e is Record<string, string> => e !== undefined);
  return present.length === 0 ? undefined : Object.assign({}, ...present);
}

function sortedEnum(values: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!values) return undefined;
  return Object.fromEntries(Object.entries(values).sort(([a], [b]) => Number(a) - Number(b)));
}

export function compileSchema(files: RawSchemaFiles): OcsfSchema {
  const dictionary = asJson(files.dictionary);
  const dictionaryAttributes = asJson(dictionary['attributes']) as Record<string, RawAttribute>;
  const rawTypes = asJson(asJson(dictionary['types'])['attributes']) as Record<string, { type?: string }>;
  const categories = asJson(asJson(files.categories)['attributes']) as Record<string, { uid?: number; caption?: string }>;

  const scalarTypes = new Map<string, BaseJsonType>();
  const resolveScalar = (name: string, seen: Set<string> = new Set()): BaseJsonType | undefined => {
    if (baseTypes[name]) return baseTypes[name];
    const parent = rawTypes[name]?.type;
    if (!parent || seen.has(name)) return undefined;
    seen.add(name);
    return resolveScalar(parent, seen);
  };
  for (const name of Object.keys(rawTypes)) {
    const base = resolveScalar(name);
    if (base) scalarTypes.set(name, base);
  }

  const toSpec = (name: string, local: RawAttribute, inherited: AttributeSpec | undefined, profile: string | undefined): AttributeSpec => {
    const fromDictionary = dictionaryAttributes[name] ?? {};
    const type = fromDictionary.type ?? inherited?.type ?? 'string_t';
    const spec: AttributeSpec = {
      name,
      type,
      isArray: Boolean(fromDictionary.is_array),
      requirement: local.requirement ?? inherited?.requirement ?? 'optional',
    };
    if (!scalarTypes.has(type)) spec.objectType = type;
    const enumValues = sortedEnum(mergeEnums(enumCaptions(fromDictionary.enum), inherited?.enumValues, enumCaptions(local.enum)));
    if (enumValues) spec.enumValues = enumValues;
    const sibling = fromDictionary.sibling ?? inherited?.siblingOf;
    if (sibling) spec.siblingOf = sibling;
    if (profile) spec.profile = profile;
    return spec;
  };

  const applyAttributes = (target: Map<string, AttributeSpec>, rawAttributes: Record<string, unknown> | undefined): void => {
    if (!rawAttributes) return;
    const includes = rawAttributes['$include'];
    for (const include of Array.isArray(includes) ? includes : []) {
      const profileName = String(include).replace(/^profiles\//, '').replace(/\.json$/, '');
      const profile = files.profiles[profileName] as RawDefinition | undefined;
      for (const [name, local] of Object.entries(profile?.attributes ?? {})) {
        if (name.startsWith('$')) continue;
        target.set(name, toSpec(name, local as RawAttribute, target.get(name), profileName));
      }
    }
    for (const [name, local] of Object.entries(rawAttributes)) {
      if (name.startsWith('$')) continue;
      target.set(name, toSpec(name, local as RawAttribute, target.get(name), undefined));
    }
  };

  const toConstraints = (raw: RawDefinition['constraints']): Constraints => {
    const constraints: Constraints = {};
    if (raw?.at_least_one) constraints.atLeastOne = raw.at_least_one;
    if (raw?.just_one) constraints.justOne = raw.just_one;
    return constraints;
  };

  const resolveChain = (findByName: (name: string) => RawDefinition | undefined, start: RawDefinition): RawDefinition[] => {
    const chain: RawDefinition[] = [start];
    let current = start;
    while (current.extends) {
      const parent = findByName(current.extends);
      if (!parent || chain.includes(parent)) break;
      chain.unshift(parent);
      current = parent;
    }
    return chain;
  };

  const objectsByName = files.objects as Record<string, RawDefinition>;
  const objects = new Map<string, ObjectSpec>();
  for (const [key, definition] of Object.entries(objectsByName)) {
    const name = definition.name ?? key;
    const chain = resolveChain((n) => objectsByName[n], definition);
    const attributes = new Map<string, AttributeSpec>();
    let constraints: Constraints = {};
    for (const link of chain) {
      applyAttributes(attributes, link.attributes);
      if (link.constraints) constraints = toConstraints(link.constraints);
    }
    objects.set(name, { name, attributes, constraints });
  }

  const observableTypes: Record<string, string> = {};
  const collectObservable = (definition: unknown): void => {
    const { observable, caption } = asJson(definition);
    if (typeof observable === 'number') observableTypes[String(observable)] = String(caption ?? '');
  };
  [...Object.values(rawTypes), ...Object.values(dictionaryAttributes), ...Object.values(files.objects)].forEach(collectObservable);
  const observableTypeId = objects.get('observable')?.attributes.get('type_id');
  if (observableTypeId) {
    observableTypeId.enumValues = sortedEnum({ ...observableTypes, ...observableTypeId.enumValues });
  }

  const eventsByName = new Map<string, RawDefinition>();
  for (const definition of Object.values(files.events) as RawDefinition[]) {
    if (definition.name) eventsByName.set(definition.name, definition);
  }
  const classes = new Map<number, ClassSpec>();
  for (const definition of eventsByName.values()) {
    if (definition.uid === undefined) continue;
    const chain = resolveChain((n) => eventsByName.get(n), definition);
    const categoryName = [...chain].reverse().find((link) => link.category)?.category;
    const category = categoryName ? categories[categoryName] : undefined;
    if (category?.uid === undefined) continue;
    const attributes = new Map<string, AttributeSpec>();
    let constraints: Constraints = {};
    for (const link of chain) {
      applyAttributes(attributes, link.attributes);
      if (link.constraints) constraints = toConstraints(link.constraints);
    }
    const uid = category.uid * 1000 + definition.uid;
    const pinEnum = (name: string, values: Record<string, string>): void => {
      const spec = attributes.get(name);
      if (spec) attributes.set(name, { ...spec, enumValues: values });
    };
    pinEnum('class_uid', { [String(uid)]: definition.caption ?? '' });
    pinEnum('category_uid', { [String(category.uid)]: category.caption ?? '' });
    const activities = attributes.get('activity_id')?.enumValues ?? {};
    pinEnum('type_uid', Object.fromEntries(Object.entries(activities).map(([activity, caption]) => [String(uid * 100 + Number(activity)), `${definition.caption ?? ''}: ${caption}`])));
    classes.set(uid, {
      uid,
      name: definition.name ?? '',
      caption: definition.caption ?? '',
      categoryUid: category.uid,
      categoryName: category.caption ?? '',
      attributes,
      constraints,
    });
  }

  return { version: files.version, classes, objects, scalarTypes };
}
