import { spawnSync } from 'node:child_process';
import { harnessRoot } from './inputs.ts';

interface Step {
  name: string;
  command: string[];
  minimumTests?: number;
}

const steps: Step[] = [
  { name: 'typecheck', command: ['npx', 'tsc', '--noEmit'] },
  { name: 'unit and guards', command: ['node', '--test', 'tests/unit/**/*.test.ts', 'tests/guards/**/*.test.ts'], minimumTests: 89 },
  { name: 'integration', command: ['node', '--test', '--test-concurrency=1', 'tests/integration/**/*.test.ts'], minimumTests: 24 },
  { name: 'acceptance', command: ['node', '--test', '--test-concurrency=1', 'tests/acceptance/**/*.test.ts'], minimumTests: 3 },
];

function summary(output: string, label: string): number | undefined {
  const match = output.match(new RegExp(`^ℹ ${label} (\\d+)$`, 'm'));
  return match ? Number(match[1]) : undefined;
}

let failed = false;
for (const step of steps) {
  const [command, ...args] = step.command;
  const result = spawnSync(command ?? '', args, { cwd: harnessRoot, encoding: 'utf8' });
  const output = `${result.stdout}${result.stderr}`;
  const tests = summary(output, 'tests');
  const failures = summary(output, 'fail');
  const tooFew = step.minimumTests !== undefined && (tests ?? 0) < step.minimumTests;
  const ok = result.status === 0 && !tooFew;
  const counts = tests === undefined ? '' : ` (${tests} tests, ${failures ?? 0} failed${tooFew ? `, expected at least ${step.minimumTests}` : ''})`;
  console.log(`${ok ? 'pass' : 'FAIL'}: ${step.name}${counts}`);
  if (!ok) {
    console.log(output.split('\n').slice(-60).join('\n'));
    failed = true;
    break;
  }
}
process.exit(failed ? 1 : 0);
