export interface Sample {
  name: string;
  events: Record<string, unknown>[];
}

export interface ExpectedOutput {
  sample: string;
  variables?: Record<string, string>;
  expected: Record<string, unknown>[];
}
