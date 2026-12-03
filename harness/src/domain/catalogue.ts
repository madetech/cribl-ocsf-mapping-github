export interface CatalogueAction {
  action: string;
  category: string;
  fields: string[];
  catalogue: string;
}

export function parseCatalogue(id: string, json: unknown): CatalogueAction[] {
  if (!Array.isArray(json)) throw new Error(`catalogue ${id} is not a list`);
  return json.map((entry: unknown, index) => {
    const record = (entry ?? {}) as { action?: unknown; fields?: unknown };
    if (typeof record.action !== 'string') throw new Error(`catalogue ${id} entry ${index} has no action`);
    const fields = Array.isArray(record.fields) ? record.fields.filter((f): f is string => typeof f === 'string') : [];
    return { action: record.action, category: record.action.split('.')[0] ?? record.action, fields, catalogue: id };
  });
}

export function categoriesOf(actions: CatalogueAction[]): string[] {
  return [...new Set(actions.map((a) => a.category))].sort();
}
