import { existsSync } from 'node:fs';

/**
 * The one way the HTTP suites start the built Nitro server.
 *
 * It spawns with `PORT=0` and reads the port Nitro reports (`Listening on
 * http://127.0.0.1:<port>`) instead of reserving a port, closing it and hoping
 * nobody takes it in between: that TOCTOU made the suites flaky under a parallel
 * run. The child's streams are drained continuously, so `stdout()`/`stderr()` are
 * available for assertions and a chatty server can never block on a full pipe.
 */
export const OUTPUT_ENTRY = '.output/server/index.mjs';
export const hasBuild = existsSync(OUTPUT_ENTRY);

const LISTENING = /Listening on http:\/\/127\.0\.0\.1:(\d+)/;
const START_TIMEOUT_MS = 45_000;
/** How long a suite waits for a log line the server writes after a response. */
const OUTPUT_WAIT_MS = 3_000;
/** A port in a `data-region` list, so the readiness probe asks a real scene. */
const READY_PATH = '/scenes/just-chatting/default';

export interface OverlayServer {
  readonly origin: string;
  readonly port: number;
  stdout(): string;
  stderr(): string;
  stop(): Promise<void>;
}

/** A developer machine must never reach a real feed or a real deployment. */
export function cleanEnv(
  overrides: Record<string, string>,
): Record<string, string> {
  const env: Record<string, string> = {};

  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined) env[name] = value;
  }

  env.NUXT_GUILLIMAN_FEED_URL = '';
  env.NUXT_GUILLIMAN_FEED_TOKEN = '';

  return { ...env, ...overrides };
}

/**
 * Waits for a log line to reach the child's stream before a suite reads it.
 *
 * The server writes `status=<n>` to stderr while answering, and the browser
 * already holds that response, so reading `stderr()` once right after the fetch
 * races the pipe: it usually wins locally and can lose on a slow CI runner.
 * Polling with a bounded deadline closes the race without softening the
 * assertion that follows.
 */
export async function waitForOutput(
  read: () => string,
  predicate: (output: string) => boolean,
  timeoutMs = OUTPUT_WAIT_MS,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (!predicate(read()) && Date.now() < deadline) await Bun.sleep(20);
}

async function drain(
  stream: ReadableStream<Uint8Array> | undefined,
  push: (chunk: string) => void,
): Promise<void> {
  if (!stream) return;

  const reader = stream.getReader();
  const decoder = new TextDecoder();

  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    push(decoder.decode(value, { stream: true }));
  }
}

export async function startOverlayServer(
  overrides: Record<string, string> = {},
): Promise<OverlayServer> {
  if (!hasBuild) {
    throw new Error(`missing ${OUTPUT_ENTRY}: run \`bun run build\` first`);
  }

  const child = Bun.spawn(['node', OUTPUT_ENTRY], {
    env: cleanEnv({ PORT: '0', HOST: '127.0.0.1', ...overrides }),
    stdout: 'pipe',
    stderr: 'pipe',
  });

  let out = '';
  let err = '';
  void drain(child.stdout, (chunk) => {
    out += chunk;
  });
  void drain(child.stderr, (chunk) => {
    err += chunk;
  });

  const deadline = Date.now() + START_TIMEOUT_MS;
  let port: number | null = null;

  while (Date.now() < deadline && port === null) {
    const match = LISTENING.exec(out);
    if (match) {
      port = Number(match[1]);
      break;
    }
    if (child.exitCode !== null) {
      throw new Error(`server exited with code ${child.exitCode}: ${err}`);
    }
    await Bun.sleep(50);
  }

  if (port === null) {
    child.kill();
    await child.exited;
    throw new Error(`server never reported a port: ${err}`);
  }

  const origin = `http://127.0.0.1:${port}`;

  // The listening line is printed before the renderer is warm, so wait for one
  // real answer instead of sleeping a fixed time.
  let ready = false;
  while (Date.now() < deadline && !ready) {
    if (child.exitCode !== null) {
      throw new Error(`server exited with code ${child.exitCode}: ${err}`);
    }
    try {
      const response = await fetch(`${origin}${READY_PATH}`);
      ready = response.status === 200;
    } catch {
      /* not listening yet */
    }
    if (!ready) await Bun.sleep(50);
  }

  if (!ready) {
    child.kill();
    await child.exited;
    throw new Error(`${origin}${READY_PATH} never answered 200: ${err}`);
  }

  return {
    origin,
    port,
    stdout: () => out,
    stderr: () => err,
    stop: async () => {
      child.kill();
      await child.exited;
    },
  };
}
