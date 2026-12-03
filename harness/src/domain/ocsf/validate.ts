import type { AttributeSpec, Constraints, OcsfSchema } from './schema.ts';

export type ViolationCode =
  | 'UnknownClass'
  | 'CategoryMismatch'
  | 'TypeUidMismatch'
  | 'UnknownAttribute'
  | 'MissingRequired'
  | 'WrongType'
  | 'InvalidEnum'
  | 'CaptionMismatch'
  | 'ConstraintAtLeastOne'
  | 'ConstraintJustOne'
  | 'ProfileNotDeclared';

export interface OcsfViolation {
  code: ViolationCode;
  path: string;
  detail: string;
}

type Fields = Record<string, unknown>;

const OTHER = '99';

function isPlainObject(value: unknown): value is Fields {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function join(path: string, name: string): string {
  return path === '' ? name : `${path}.${name}`;
}

export function validateOcsfEvent(schema: OcsfSchema, event: Fields): OcsfViolation[] {
  const classSpec = schema.classes.get(event['class_uid'] as number);
  if (!classSpec) return [{ code: 'UnknownClass', path: 'class_uid', detail: `class ${String(event['class_uid'])} is not in OCSF ${schema.version}` }];

  const violations: OcsfViolation[] = [];
  const metadata = isPlainObject(event['metadata']) ? event['metadata'] : {};
  const declaredProfiles = new Set(Array.isArray(metadata['profiles']) ? (metadata['profiles'] as unknown[]).map(String) : []);

  if (event['category_uid'] !== classSpec.categoryUid) {
    violations.push({ code: 'CategoryMismatch', path: 'category_uid', detail: `expected ${classSpec.categoryUid}` });
  }
  const expectedTypeUid = classSpec.uid * 100 + Number(event['activity_id']);
  if (event['type_uid'] !== expectedTypeUid) {
    violations.push({ code: 'TypeUidMismatch', path: 'type_uid', detail: `expected ${expectedTypeUid}` });
  }

  const checkValue = (spec: AttributeSpec, value: unknown, path: string): void => {
    if (spec.objectType === 'object') {
      if (!isPlainObject(value)) violations.push({ code: 'WrongType', path, detail: 'expected an object' });
      return;
    }
    if (spec.objectType) {
      const objectSpec = schema.objects.get(spec.objectType);
      if (!isPlainObject(value)) {
        violations.push({ code: 'WrongType', path, detail: `expected a ${spec.objectType} object` });
        return;
      }
      if (objectSpec) checkFields(value, objectSpec.attributes, objectSpec.constraints, path);
      return;
    }
    const base = schema.scalarTypes.get(spec.type);
    const ok =
      base === 'json' ||
      (base === 'string' && typeof value === 'string') ||
      (base === 'integer' && Number.isInteger(value)) ||
      (base === 'number' && typeof value === 'number') ||
      (base === 'boolean' && typeof value === 'boolean');
    if (!ok) {
      violations.push({ code: 'WrongType', path, detail: `expected ${base ?? spec.type}` });
      return;
    }
    if (spec.enumValues && !(String(value) in spec.enumValues)) {
      violations.push({ code: 'InvalidEnum', path, detail: `${String(value)} is not a defined value` });
    }
  };

  const checkFields = (fields: Fields, attributes: Map<string, AttributeSpec>, constraints: Constraints, path: string): void => {
    for (const [name, value] of Object.entries(fields)) {
      const spec = attributes.get(name);
      const childPath = join(path, name);
      if (!spec) {
        violations.push({ code: 'UnknownAttribute', path: childPath, detail: 'not defined for this class or object' });
        continue;
      }
      if (spec.profile && !declaredProfiles.has(spec.profile)) {
        violations.push({ code: 'ProfileNotDeclared', path: childPath, detail: `needs profile ${spec.profile} in metadata.profiles` });
        continue;
      }
      if (spec.isArray) {
        if (!Array.isArray(value)) {
          violations.push({ code: 'WrongType', path: childPath, detail: 'expected an array' });
          continue;
        }
        value.forEach((element, index) => checkValue(spec, element, `${childPath}[${index}]`));
      } else {
        checkValue(spec, value, childPath);
      }
      if (spec.siblingOf && spec.enumValues && fields[spec.siblingOf] !== undefined && String(value) !== OTHER) {
        const caption = spec.enumValues[String(value)];
        if (caption !== undefined && fields[spec.siblingOf] !== caption) {
          violations.push({ code: 'CaptionMismatch', path: join(path, spec.siblingOf), detail: `expected ${caption}` });
        }
      }
    }

    for (const spec of attributes.values()) {
      if (spec.requirement !== 'required' || fields[spec.name] !== undefined) continue;
      if (spec.profile && !declaredProfiles.has(spec.profile)) continue;
      violations.push({ code: 'MissingRequired', path: join(path, spec.name), detail: 'required attribute is missing' });
    }

    if (constraints.atLeastOne && !constraints.atLeastOne.some((name) => fields[name] !== undefined)) {
      violations.push({ code: 'ConstraintAtLeastOne', path, detail: `needs one of ${constraints.atLeastOne.join(', ')}` });
    }
    if (constraints.justOne && constraints.justOne.filter((name) => fields[name] !== undefined).length !== 1) {
      violations.push({ code: 'ConstraintJustOne', path, detail: `needs exactly one of ${constraints.justOne.join(', ')}` });
    }
  };

  checkFields(event, classSpec.attributes, classSpec.constraints, '');
  return violations.filter((v) => !(v.code === 'InvalidEnum' && (v.path === 'category_uid' || v.path === 'type_uid')));
}
