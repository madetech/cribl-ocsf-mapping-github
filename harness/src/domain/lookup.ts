export interface LookupRow {
  key: string;
  classUid: number;
  activityId?: number;
  severityId?: number;
  entityType?: string;
}

const HEADER = 'key,class_uid,activity_id,severity_id,entity_type';

export function parseLookupCsv(text: string): LookupRow[] {
  const [header, ...lines] = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (header !== HEADER) throw new Error(`unexpected lookup header: ${header ?? ''}`);
  return lines.map((line, index) => {
    const [key = '', classUid = '', activityId = '', severityId = '', entityType = ''] = line.split(',');
    const row: LookupRow = { key, classUid: Number(classUid) };
    if (classUid === '' || Number.isNaN(row.classUid)) throw new Error(`lookup row ${index + 1} has class_uid "${classUid}"`);
    if (activityId !== '') row.activityId = Number(activityId);
    if (severityId !== '') row.severityId = Number(severityId);
    if (entityType !== '') row.entityType = entityType;
    return row;
  });
}

export function categoryKey(action: string): string {
  return `${action.split('.')[0] ?? action}.*`;
}

export function resolve(rows: LookupRow[], overrides: LookupRow[], action: string): LookupRow | undefined {
  const find = (table: LookupRow[], key: string) => table.find((row) => row.key === key);
  const category = categoryKey(action);
  return find(overrides, action) ?? find(overrides, category) ?? find(rows, action) ?? find(rows, category);
}
