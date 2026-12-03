import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { readInputsManifest } from '../../src/delivery/inputs.ts';

export interface RunningCribl {
  baseUrl: string;
  containerId: string;
  stop(): Promise<void>;
}

const healthDeadlineMs = 120_000;

async function isReady(baseUrl: string): Promise<boolean> {
  const login = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  });
  if (!login.ok) return false;
  const { token } = (await login.json()) as { token: string };
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const inputs = await fetch(`${baseUrl}/api/v1/system/inputs`, { headers });
  if (!inputs.ok) return false;
  const preview = await fetch(`${baseUrl}/api/v1/preview`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ mode: 'pipe', pipelineId: 'passthru', sampleId: '', events: [{ ready: true }] }),
  });
  if (!preview.ok) return false;
  const { count } = (await preview.json()) as { count?: number };
  return count === 1;
}

export async function startCribl(): Promise<RunningCribl> {
  const image = readInputsManifest().criblImage;
  const containerId = execFileSync('docker', ['run', '-d', '--rm', '-p', '127.0.0.1::9000', '-e', 'CRIBL_DIST_MODE=single', image], { encoding: 'utf8' }).trim();
  const stop = async (): Promise<void> => {
    execFileSync('docker', ['stop', containerId], { stdio: 'ignore' });
  };
  try {
    const mapping = execFileSync('docker', ['port', containerId, '9000/tcp'], { encoding: 'utf8' }).trim().split('\n')[0] ?? '';
    const baseUrl = `http://${mapping}`;
    const started = performance.now();
    for (;;) {
      try {
        if (await isReady(baseUrl)) break;
      } catch {
        // Cribl is still starting; the deadline below bounds the wait.
      }
      if (performance.now() - started > healthDeadlineMs) throw new Error(`Cribl container ${containerId} not ready after ${healthDeadlineMs} ms`);
      await delay(1000);
    }
    return { baseUrl, containerId, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
