import { CLASS_PIPELINES, ENTRY_PIPELINE, FALLBACK_CLASS_UID } from '../domain/class-pipelines.ts';
import type { MappingLookupSource, PackInspector } from './ports.ts';

export type StructureError =
  | 'NotExactlyOneRoute'
  | 'RouteDoesNotTargetEntry'
  | 'PipelineWithoutLeadingComment'
  | 'FinalInClassPipeline'
  | 'ClassPipelineNotChained'
  | 'EntityManagementNotLastChain'
  | 'LookupClassWithoutPipeline'
  | 'PipelineMissingOrEmpty';

export interface StructureFinding {
  error: StructureError;
  pipeline?: string;
}

export interface CheckPackStructureResponse {
  successful: boolean;
  errors: StructureFinding[];
}

export class CheckPackStructure {
  private readonly inspector: PackInspector;
  private readonly lookup: MappingLookupSource;

  constructor(inspector: PackInspector, lookup: MappingLookupSource) {
    this.inspector = inspector;
    this.lookup = lookup;
  }

  async execute(): Promise<CheckPackStructureResponse> {
    const errors: StructureFinding[] = [];
    const routes = await this.inspector.routes();
    const pipelines = await this.inspector.pipelines();
    const { rows, overrides } = await this.lookup.load();
    const byId = new Map(pipelines.map((p) => [p.id, p]));
    const classPipelineIds = Object.values(CLASS_PIPELINES);

    if (routes.length !== 1) {
      errors.push({ error: 'NotExactlyOneRoute' });
    } else if (routes[0]?.pipeline !== ENTRY_PIPELINE || routes[0]?.final !== true) {
      errors.push({ error: 'RouteDoesNotTargetEntry' });
    }

    for (const id of [ENTRY_PIPELINE, ...classPipelineIds]) {
      const pipeline = byId.get(id);
      if (!pipeline || pipeline.functions.length === 0) {
        errors.push({ error: 'PipelineMissingOrEmpty', pipeline: id });
        continue;
      }
      if (pipeline.functions[0]?.id !== 'comment') errors.push({ error: 'PipelineWithoutLeadingComment', pipeline: id });
      if (id !== ENTRY_PIPELINE && pipeline.functions.some((f) => f.final)) errors.push({ error: 'FinalInClassPipeline', pipeline: id });
    }

    const chained = (byId.get(ENTRY_PIPELINE)?.functions ?? []).filter((f) => f.id === 'chain').map((f) => f.processor);
    for (const id of classPipelineIds) {
      if (!chained.includes(id)) errors.push({ error: 'ClassPipelineNotChained', pipeline: id });
    }
    if (chained.length > 0 && chained[chained.length - 1] !== CLASS_PIPELINES[FALLBACK_CLASS_UID]) {
      errors.push({ error: 'EntityManagementNotLastChain' });
    }

    const lookupClasses = [...new Set([...rows, ...overrides].map((r) => r.classUid))];
    for (const classUid of lookupClasses) {
      if (!CLASS_PIPELINES[classUid]) errors.push({ error: 'LookupClassWithoutPipeline', pipeline: String(classUid) });
    }

    return { successful: errors.length === 0, errors };
  }
}
