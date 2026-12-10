import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import type { ServerResponse } from 'node:http';
import { createServer, request as httpRequest } from 'node:http';

/**
 * The fake upstream and the SSE client the proxy suites share.
 *
 * The fake is a `node:http` server, not `Bun.serve`: Bun closes a
 * `ReadableStream` response that has not produced a chunk yet, so an upstream
 * that stays silent (which is exactly the "hung Guilliman" case) cannot be faked
 * with it. The client is `node:http` too, because Bun's `fetch` resolves only
 * once a response body completes, and an SSE body never does.
 */

export interface SeenRequest {
  readonly url: string;
  readonly headers: Record<string, string>;
}

type Mode =
  | { readonly kind: 'hang' }
  | { readonly kind: 'fail'; readonly status: number }
  | { readonly kind: 'echo-auth' }
  | { readonly kind: 'partial' }
  | { readonly kind: 'end-after-frames' }
  | { readonly kind: 'kill' }
  | { readonly kind: 'redirect'; readonly location: string };

export interface FakeUpstream {
  readonly origin: string;
  readonly seen: SeenRequest[];
  /** How many upstream connections the proxy has released. */
  readonly closed: () => number;
  /** Counts this request, then never answers (a hung Guilliman). */
  hangNext(): void;
  /** Answers the next request with `status` and a token-bearing body. */
  failNext(status: number): void;
  /** Echoes the received Authorization header in the next response's headers. */
  echoAuthNext(): void;
  /** Writes a truncated frame and ends the response. */
  partialNext(): void;
  /** Writes one complete frame, then ends the body cleanly. */
  endAfterFramesNext(): void;
  /** Writes one complete frame, then kills the socket abruptly. */
  killNext(): void;
  /** Redirects the next request to `location`. */
  redirectNext(location: string): void;
  emit(frame: string): void;
  stop(): void;
}

const TOKEN_BEARING_BODY = 'upstream secret body ovft_upstream_leak';

export async function startUpstream(): Promise<FakeUpstream> {
  const seen: SeenRequest[] = [];
  const clients = new Set<ServerResponse>();
  let closed = 0;
  let next: Mode | null = null;

  const server = createServer((request, response) => {
    const mode = next;
    next = null;

    seen.push({
      url: request.url ?? '',
      headers: Object.fromEntries(
        Object.entries(request.headers).map(([name, value]) => [
          name,
          String(value),
        ]),
      ),
    });

    // Every request counts as one release, whatever the mode: a hung upstream
    // never enters `clients`, and its socket closing is exactly what the
    // "client left while Guilliman was thinking" test has to observe.
    let released = false;
    const release = () => {
      clients.delete(response);
      if (released) return;
      released = true;
      closed += 1;
    };
    request.on('close', release);
    response.on('close', release);

    if (mode?.kind === 'hang') return;

    if (mode?.kind === 'fail') {
      response.writeHead(mode.status, {
        'content-type': 'text/plain',
        'x-echo-auth': request.headers.authorization ?? 'none',
      });
      response.end(TOKEN_BEARING_BODY);
      return;
    }

    if (mode?.kind === 'redirect') {
      response.writeHead(302, { location: mode.location });
      response.end();
      return;
    }

    response.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
      ...(mode?.kind === 'echo-auth'
        ? { 'x-echo-auth': request.headers.authorization ?? 'none' }
        : {}),
    });
    response.flushHeaders();

    if (mode?.kind === 'echo-auth') {
      response.write('event: status\ndata: {"resync":false}\n\n');
      response.end();
      return;
    }

    if (mode?.kind === 'partial') {
      response.write('id: e-1\nevent: chat\ndata: {"partial":');
      response.end();
      return;
    }

    if (mode?.kind === 'end-after-frames') {
      response.write('id: e-9\nevent: chat\ndata: {"eventId":"last"}\n\n');
      response.end();
      return;
    }

    if (mode?.kind === 'kill') {
      response.write('id: e-9\nevent: chat\ndata: {"eventId":"last"}\n\n');
      // An abrupt death: no FIN, no chunk terminator, no goodbye.
      response.socket?.destroy();
      return;
    }

    clients.add(response);
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;

  return {
    origin: `http://127.0.0.1:${address.port}`,
    seen,
    closed: () => closed,
    hangNext() {
      next = { kind: 'hang' };
    },
    failNext(status) {
      next = { kind: 'fail', status };
    },
    echoAuthNext() {
      next = { kind: 'echo-auth' };
    },
    partialNext() {
      next = { kind: 'partial' };
    },
    endAfterFramesNext() {
      next = { kind: 'end-after-frames' };
    },
    killNext() {
      next = { kind: 'kill' };
    },
    redirectNext(location) {
      next = { kind: 'redirect', location };
    },
    emit(frame) {
      for (const client of clients) client.write(frame);
    },
    stop() {
      server.closeAllConnections();
      server.close();
    },
  };
}

export type StreamEnd = 'end' | 'closed' | 'error';

export interface StreamResponse {
  readonly status: number;
  readonly headers: Record<string, string>;
  text(): string;
  readUntil(needle: string, timeoutMs?: number): Promise<string>;
  /** How the response finished, or `null` while it is still open. */
  endKind(): StreamEnd | null;
  /** Resolves with the end kind, or `null` if it is still open at the deadline. */
  waitEnd(timeoutMs?: number): Promise<StreamEnd | null>;
  /** Resolves when the response finishes, whatever the reason. */
  done(): Promise<void>;
  abort(): void;
}

/** An SSE client built on `node:http`, so bytes are read as they arrive. */
export function streamRequest(url: string): Promise<StreamResponse> {
  return new Promise((resolve, reject) => {
    const request = httpRequest(url, { method: 'GET' }, (response) => {
      const chunks: Buffer[] = [];
      let finished = false;
      let end: StreamEnd | null = null;

      const mark = (kind: StreamEnd) => {
        if (end === null) end = kind;
        finished = true;
      };

      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => mark('end'));
      response.on('close', () => mark('closed'));
      response.on('aborted', () => mark('closed'));
      response.on('error', () => mark('error'));

      const text = () => Buffer.concat(chunks).toString('utf8');

      resolve({
        status: response.statusCode ?? 0,
        headers: Object.fromEntries(
          Object.entries(response.headers).map(([name, value]) => [
            name,
            Array.isArray(value) ? value.join(', ') : String(value),
          ]),
        ),
        text,
        async readUntil(needle: string, timeoutMs = 4_000) {
          const deadline = Date.now() + timeoutMs;

          while (Date.now() < deadline) {
            if (text().includes(needle) || finished) break;
            await Bun.sleep(20);
          }

          return text();
        },
        endKind: () => end,
        async waitEnd(timeoutMs = 2_000) {
          const deadline = Date.now() + timeoutMs;

          while (!finished && Date.now() < deadline) await Bun.sleep(20);

          return end;
        },
        async done() {
          while (!finished) await Bun.sleep(20);
        },
        abort() {
          request.destroy();
          response.destroy();
        },
      });
    });

    request.on('error', reject);
    request.end();
  });
}

/** A raw GET whose response the caller never reads, used to test disconnects. */
export function fireAndForget(url: string): { destroy(): void } {
  const pending = httpRequest(url, { method: 'GET' }, () => undefined);

  pending.on('error', () => undefined);
  pending.end();

  return {
    destroy() {
      pending.destroy();
    },
  };
}
