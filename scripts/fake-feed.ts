/**
 * A local fake of Guilliman's feed, so the overlay can be worked on without the
 * API. It speaks the same SSE contract (guilliman spec, Feed API) and needs no
 * dependencies:
 *
 *   bun scripts/fake-feed.ts
 *   NUXT_GUILLIMAN_FEED_URL=http://127.0.0.1:4010/api/v1/streaming/feed \
 *   NUXT_GUILLIMAN_FEED_TOKEN=ovft_local_fake bun run dev
 *
 * It is a development aid only: it ignores the token, ignores `Last-Event-ID`,
 * and lives outside the image (`.dockerignore`).
 */
const PORT = Number(process.env.FAKE_FEED_PORT ?? 4010);
const CHAT_INTERVAL_MS = 3_000;
const ALERT_INTERVAL_MS = 12_000;
const HEARTBEAT_INTERVAL_MS = 15_000;

const EPOCH = crypto.randomUUID();
let seq = 0;

const VIEWERS = [
  { login: 'viewer', displayName: 'Viewer', color: '#1E90FF' },
  { login: 'lurker', displayName: 'Lurker', color: '#E8C86B' },
  { login: 'mod', displayName: 'ModGrumpy', color: '#2ECC71' },
];

const MESSAGES = [
  'hola Kappa',
  'que buen stream 🎉',
  'GG',
  'hola a todos',
  'Kappa Kappa Kappa',
];

const frame = (id: string | null, event: string, data: unknown): string => {
  const idLine = id === null ? '' : `id: ${id}\n`;
  return `${idLine}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
};

const clients = new Set<ReadableStreamDefaultController<Uint8Array>>();

function broadcast(chunk: string): void {
  const bytes = new TextEncoder().encode(chunk);
  for (const client of clients) {
    try {
      client.enqueue(bytes);
    } catch {
      clients.delete(client);
    }
  }
}

function chatFrame(): void {
  const author = VIEWERS[Math.floor(Math.random() * VIEWERS.length)]!;
  const text = MESSAGES[Math.floor(Math.random() * MESSAGES.length)]!;
  const token = 'Kappa';
  const emotes: Array<{
    id: string;
    name: string;
    start: number;
    end: number;
  }> = [];

  let index = text.indexOf(token);
  while (index !== -1) {
    emotes.push({
      id: '25',
      name: token,
      start: index,
      end: index + token.length,
    });
    index = text.indexOf(token, index + token.length);
  }

  seq += 1;
  broadcast(
    frame(`${EPOCH}-${seq}`, 'chat', {
      platform: 'twitch',
      eventId: `fake-chat-${seq}`,
      channelId: 'hardrack',
      author: {
        id: `${author.login}-id`,
        login: author.login,
        displayName: author.displayName,
        color: author.color,
        badges: [],
      },
      text,
      emotes,
      sentAt: new Date().toISOString(),
      replyTo: null,
      highlight: text === 'GG',
    }),
  );
}

function alertFrame(): void {
  seq += 1;
  broadcast(
    frame(`${EPOCH}-${seq}`, 'alert', {
      platform: 'twitch',
      eventId: `fake-alert-${seq}`,
      channelId: 'hardrack',
      kind: 'sub',
      actor: { id: 'lurker-id', displayName: 'Lurker' },
      amount: null,
      tier: '1000',
      count: 1,
      message: 'primer mes!',
      occurredAt: new Date().toISOString(),
    }),
  );
}

function heartbeat(): void {
  broadcast(
    frame(null, 'heartbeat', {
      at: new Date().toISOString(),
      epoch: EPOCH,
      seq,
      clients: clients.size,
    }),
  );
}

const server = Bun.serve({
  port: PORT,
  hostname: '127.0.0.1',
  fetch(request) {
    const url = new URL(request.url);

    if (url.pathname !== '/api/v1/streaming/feed') {
      return new Response('not found', { status: 404 });
    }

    console.log(
      `fake-feed: client connected (authorization=${request.headers.has('authorization') ? 'present' : 'missing'}, last-event-id=${request.headers.get('last-event-id') ?? 'none'})`,
    );

    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        clients.add(controller);
        controller.enqueue(new TextEncoder().encode('retry: 3000\n\n'));
        controller.enqueue(
          new TextEncoder().encode(
            frame(null, 'status', {
              state: 'connected',
              platforms: ['twitch'],
              epoch: EPOCH,
              resync: false,
            }),
          ),
        );

        request.signal.addEventListener('abort', () => {
          clients.delete(controller);
          console.log('fake-feed: client disconnected');
        });
      },
      cancel() {
        seq = seq;
      },
    });

    return new Response(body, {
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store',
        connection: 'keep-alive',
      },
    });
  },
});

setInterval(chatFrame, CHAT_INTERVAL_MS);
setInterval(alertFrame, ALERT_INTERVAL_MS);
setInterval(heartbeat, HEARTBEAT_INTERVAL_MS);

console.log(`fake-feed: ${server.url}api/v1/streaming/feed (epoch ${EPOCH})`);
