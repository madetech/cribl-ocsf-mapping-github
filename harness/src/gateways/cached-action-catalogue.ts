import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type CatalogueAction, parseCatalogue } from '../domain/catalogue.ts';

export function loadCatalogues(cacheDir: string, catalogues: { id: string; file: string }[]): CatalogueAction[] {
  return catalogues.flatMap(({ id, file }) => parseCatalogue(id, JSON.parse(readFileSync(join(cacheDir, file), 'utf8'))));
}
