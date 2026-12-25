/**
 * Splits a simulation script's work across every core: the script runs itself once per part
 * with `--part i/n`, and each part prints one JSON line per result.
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

/**
 * This process's part as [i, n] when it runs `script` as one part, or undefined for the main run
 * and when `script` is only imported by another part.
 */
export function partOf(
  argv: readonly string[],
  script: string,
): readonly [number, number] | undefined {
  if (argv[1] !== script) return undefined;
  const at = argv.indexOf('--part');
  if (at < 0) return undefined;
  return argv[at + 1]!.split('/').map(Number) as [number, number];
}

/** Runs `script` once per core with `args` and `--part i/n`, and parses every line they print. */
export async function runParts<Line>(script: string, args: readonly string[]): Promise<Line[]> {
  const parts = availableParallelism();
  const outputs = await Promise.all(
    Array.from({ length: parts }, (_, part) => {
      const child = spawn(
        process.execPath,
        [...process.execArgv, script, ...args, `--part`, `${part}/${parts}`],
        { stdio: ['ignore', 'pipe', 'inherit'] },
      );
      let out = '';
      child.stdout.on('data', (chunk: Buffer) => (out += chunk));
      // 'close' waits for the part's output to drain; 'exit' can come first.
      return new Promise<string>((resolve, reject) =>
        child.on('close', (code) =>
          code === 0 ? resolve(out) : reject(new Error(`part ${part} failed`)),
        ),
      );
    }),
  );
  return outputs.flatMap((out) =>
    out
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Line),
  );
}

/** The trial count from the command line, or `fallback`; exits on one that is not a whole number above 0. */
export function trialsArg(argv: readonly string[], fallback: number): number {
  const trials = Number(argv[2] ?? fallback);
  if (!Number.isInteger(trials) || trials < 1) {
    console.error(`trials must be a whole number above 0, not ${argv[2]}`);
    process.exit(1);
  }
  return trials;
}
