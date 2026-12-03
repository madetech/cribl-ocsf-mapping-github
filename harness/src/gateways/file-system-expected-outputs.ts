import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ExpectedOutput } from '../domain/expected-output.ts';
import type { ExpectedOutputSource } from '../use-cases/ports.ts';

export class FileSystemExpectedOutputs implements ExpectedOutputSource {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  async list(): Promise<ExpectedOutput[]> {
    return readdirSync(this.dir)
      .filter((file) => file.endsWith('.json'))
      .sort()
      .map((file) => JSON.parse(readFileSync(join(this.dir, file), 'utf8')) as ExpectedOutput);
  }
}
