import type { PackInspector, PackRunResult, PackRunner, PipelineSummary, RouteSummary } from '../use-cases/ports.ts';
import type { CriblClient, CriblVariable } from './cribl-client.ts';

function errorLines(stderr: string): string[] {
  return stderr.split('\n').filter((line) => line.includes('"level":"error"'));
}

export class CriblPackRunner implements PackRunner, PackInspector {
  private readonly client: CriblClient;
  private readonly packId: string;

  constructor(client: CriblClient, packId: string) {
    this.client = client;
    this.packId = packId;
  }

  async run(events: Record<string, unknown>[], variables: Record<string, string> = {}): Promise<PackRunResult> {
    const originals: CriblVariable[] = [];
    try {
      for (const [id, value] of Object.entries(variables)) {
        const original = await this.client.variable(this.packId, id);
        originals.push(original);
        await this.client.setVariable(this.packId, { ...original, value });
      }
      const result = await this.client.preview(this.packId, events);
      return { events: result.items, errors: errorLines(result.stderr) };
    } finally {
      for (const original of originals) await this.client.setVariable(this.packId, original);
    }
  }

  async pipelines(): Promise<PipelineSummary[]> {
    return (await this.client.pipelines(this.packId)).map((pipeline) => ({
      id: pipeline.id,
      functions: (pipeline.conf.functions ?? []).map((fn) => {
        const summary: PipelineSummary['functions'][number] = { id: fn.id, final: fn.final === true };
        if (fn.filter !== undefined) summary.filter = fn.filter;
        if (fn.conf?.processor !== undefined) summary.processor = fn.conf.processor;
        return summary;
      }),
    }));
  }

  async routes(): Promise<RouteSummary[]> {
    return (await this.client.routeTables(this.packId)).flatMap((table) =>
      table.routes.map((route) => ({ id: route.id, pipeline: route.pipeline, final: route.final, filter: route.filter })),
    );
  }
}
