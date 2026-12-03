import { buildPack } from '../../src/delivery/build-pack.ts';
import { CriblClient } from '../../src/gateways/cribl-client.ts';
import { CriblPackRunner } from '../../src/gateways/cribl-pack-runner.ts';
import { type RunningCribl, startCribl } from './cribl-container.ts';

export interface InstalledPack {
  cribl: RunningCribl;
  client: CriblClient;
  runner: CriblPackRunner;
}

export async function startCriblWithPack(): Promise<InstalledPack> {
  const cribl = await startCribl();
  try {
    const client = new CriblClient(cribl.baseUrl);
    await client.login('admin', 'admin');
    const packId = await client.installPack(buildPack());
    return { cribl, client, runner: new CriblPackRunner(client, packId) };
  } catch (error) {
    await cribl.stop();
    throw error;
  }
}
