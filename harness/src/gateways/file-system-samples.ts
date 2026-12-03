import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Sample } from '../domain/expected-output.ts';
import type { SampleSource } from '../use-cases/ports.ts';

export class FileSystemSamples implements SampleSource {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  async list(): Promise<Sample[]> {
    return readdirSync(this.dir)
      .filter((file) => file.endsWith('.json'))
      .sort()
      .map((file) => {
        const events = JSON.parse(readFileSync(join(this.dir, file), 'utf8')) as unknown;
        if (!Array.isArray(events)) throw new Error(`sample ${file} is not a JSON array of events`);
        return { name: file.replace(/\.json$/, ''), events: events as Record<string, unknown>[] };
      });
  }
}
