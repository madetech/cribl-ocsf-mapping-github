import type { CatalogueAction } from '../domain/catalogue.ts';
import type { CatalogueSource } from '../use-cases/ports.ts';
import { loadCatalogues } from './cached-action-catalogue.ts';

export class CachedCatalogueSource implements CatalogueSource {
  private readonly cacheDir: string;
  private readonly catalogues: { id: string; file: string }[];

  constructor(cacheDir: string, catalogues: { id: string; file: string }[]) {
    this.cacheDir = cacheDir;
    this.catalogues = catalogues;
  }

  async load(): Promise<CatalogueAction[]> {
    return loadCatalogues(this.cacheDir, this.catalogues);
  }
}
