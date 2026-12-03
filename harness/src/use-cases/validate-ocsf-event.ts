import { type OcsfViolation, type ViolationCode, validateOcsfEvent } from '../domain/ocsf/validate.ts';
import type { SchemaSource } from './ports.ts';

export interface ValidateOcsfEventRequest {
  event: Record<string, unknown>;
}

export interface ValidateOcsfEventResponse {
  successful: boolean;
  errors: ViolationCode[];
  violations: OcsfViolation[];
}

export class ValidateOcsfEvent {
  private readonly schemaSource: SchemaSource;

  constructor(schemaSource: SchemaSource) {
    this.schemaSource = schemaSource;
  }

  async execute(request: ValidateOcsfEventRequest): Promise<ValidateOcsfEventResponse> {
    const violations = validateOcsfEvent(await this.schemaSource.load(), request.event);
    const errors = [...new Set(violations.map((v) => v.code))];
    return { successful: violations.length === 0, errors, violations };
  }
}
