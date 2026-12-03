import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

export interface CriblVariable {
  id: string;
  type: string;
  value: string;
  description?: string;
}

export interface CriblPipeline {
  id: string;
  conf: { functions?: { id: string; final?: boolean; filter?: string; conf?: { processor?: string } }[] };
}

export interface CriblRouteTable {
  id: string;
  routes: { id: string; pipeline: string; final: boolean; filter: string }[];
}

export class CriblClient {
  private readonly baseUrl: string;
  private token: string | undefined;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async login(username: string, password: string): Promise<void> {
    const response = await this.request<{ token: string }>('POST', '/api/v1/auth/login', JSON.stringify({ username, password }), 'application/json', false);
    this.token = response.token;
  }

  async installPack(crblPath: string): Promise<string> {
    const upload = await this.request<{ source: string }>('PUT', `/api/v1/packs?filename=${encodeURIComponent(basename(crblPath))}`, new Uint8Array(readFileSync(crblPath)), 'application/octet-stream');
    const installed = await this.request<{ items: { id: string }[] }>('POST', '/api/v1/packs', JSON.stringify({ source: upload.source, force: true }), 'application/json');
    const id = installed.items[0]?.id;
    if (!id) throw new Error('Cribl did not return an installed pack id');
    return id;
  }

  async preview(packId: string, events: object[]): Promise<{ items: Record<string, unknown>[]; stderr: string }> {
    const body = JSON.stringify({ mode: 'pipe', pipelineId: `pack:${packId}`, sampleId: '', events });
    const response = await this.request<{ items?: Record<string, unknown>[]; stderr?: string }>('POST', '/api/v1/preview', body, 'application/json');
    return { items: response.items ?? [], stderr: response.stderr ?? '' };
  }

  async pipelines(packId: string): Promise<CriblPipeline[]> {
    return (await this.request<{ items: CriblPipeline[] }>('GET', `/api/v1/p/${packId}/pipelines`)).items;
  }

  async routeTables(packId: string): Promise<CriblRouteTable[]> {
    return (await this.request<{ items: CriblRouteTable[] }>('GET', `/api/v1/p/${packId}/routes`)).items;
  }

  async variable(packId: string, id: string): Promise<CriblVariable> {
    const items = (await this.request<{ items: CriblVariable[] }>('GET', `/api/v1/p/${packId}/lib/vars/${id}`)).items;
    const variable = items[0];
    if (!variable) throw new Error(`pack ${packId} has no variable ${id}`);
    return variable;
  }

  async setVariable(packId: string, variable: CriblVariable): Promise<void> {
    await this.request('PATCH', `/api/v1/p/${packId}/lib/vars/${variable.id}`, JSON.stringify(variable), 'application/json');
  }

  private async request<T>(method: string, path: string, body?: string | Uint8Array<ArrayBuffer>, contentType?: string, authenticated = true): Promise<T> {
    const headers: Record<string, string> = {};
    if (contentType) headers['content-type'] = contentType;
    if (authenticated) {
      if (!this.token) throw new Error('CriblClient.login must run before other calls');
      headers['authorization'] = `Bearer ${this.token}`;
    }
    const init: RequestInit = { method, headers };
    if (body !== undefined) init.body = body;
    const response = await fetch(`${this.baseUrl}${path}`, init);
    const text = await response.text();
    if (!response.ok) throw new Error(`Cribl ${method} ${path} returned HTTP ${response.status}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }
}
