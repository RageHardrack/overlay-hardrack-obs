import { describe, expect, test } from 'bun:test';

import {
  extractApiKey,
  isApiKeyValid,
  isProtectedApiPath,
  stripApiKeyQuery,
} from '../server/utils/apiKey';

function requestParts(
  init: {
    headers?: Record<string, string>;
    query?: Record<string, unknown>;
  } = {},
) {
  const entries = Object.entries(init.headers ?? {}).map(
    ([name, value]) => [name.toLowerCase(), value] as const,
  );
  const headers = new Map(entries);

  return {
    headers: { get: (name: string) => headers.get(name.toLowerCase()) ?? null },
    query: init.query ?? {},
  };
}

describe('extractApiKey', () => {
  test('reads the x-overlay-key header', () => {
    expect(
      extractApiKey(requestParts({ headers: { 'x-overlay-key': 'secret' } })),
    ).toBe('secret');
  });

  test('is case insensitive for the header name', () => {
    expect(
      extractApiKey(requestParts({ headers: { 'X-Overlay-Key': 'secret' } })),
    ).toBe('secret');
  });

  test('reads an Authorization: Bearer token', () => {
    expect(
      extractApiKey(
        requestParts({ headers: { authorization: 'Bearer secret' } }),
      ),
    ).toBe('secret');
  });

  test('accepts a lowercase bearer scheme and extra spacing', () => {
    expect(
      extractApiKey(
        requestParts({ headers: { authorization: 'bearer   secret' } }),
      ),
    ).toBe('secret');
  });

  test('ignores a non Bearer Authorization header', () => {
    expect(
      extractApiKey(
        requestParts({ headers: { authorization: 'Basic secret' } }),
      ),
    ).toBeNull();
  });

  test('reads the key query parameter', () => {
    expect(extractApiKey(requestParts({ query: { key: 'secret' } }))).toBe(
      'secret',
    );
  });

  test('takes the first value of a repeated key query parameter', () => {
    expect(
      extractApiKey(requestParts({ query: { key: ['first', 'second'] } })),
    ).toBe('first');
  });

  test('prefers the header over the bearer token and the query', () => {
    expect(
      extractApiKey(
        requestParts({
          headers: {
            'x-overlay-key': 'header',
            authorization: 'Bearer bearer',
          },
          query: { key: 'query' },
        }),
      ),
    ).toBe('header');
  });

  test('prefers the bearer token over the query', () => {
    expect(
      extractApiKey(
        requestParts({
          headers: { authorization: 'Bearer bearer' },
          query: { key: 'query' },
        }),
      ),
    ).toBe('bearer');
  });

  test('returns null when nothing is provided', () => {
    expect(extractApiKey(requestParts())).toBeNull();
  });

  test('returns null for blank values and non string query values', () => {
    expect(
      extractApiKey(requestParts({ headers: { 'x-overlay-key': '  ' } })),
    ).toBeNull();
    expect(extractApiKey(requestParts({ query: { key: '' } }))).toBeNull();
    expect(extractApiKey(requestParts({ query: { key: 42 } }))).toBeNull();
    expect(extractApiKey(requestParts({ query: { key: {} } }))).toBeNull();
  });

  test('trims surrounding whitespace', () => {
    expect(
      extractApiKey(requestParts({ headers: { 'x-overlay-key': ' secret ' } })),
    ).toBe('secret');
  });
});

describe('isApiKeyValid', () => {
  const configured = 'correct-horse-battery-staple';

  test('accepts the configured key', () => {
    expect(isApiKeyValid(configured, configured)).toBe(true);
  });

  test('accepts non ascii keys that match exactly', () => {
    expect(isApiKeyValid('clé-secrète', 'clé-secrète')).toBe(true);
  });

  test('rejects a wrong key of the same length', () => {
    expect(isApiKeyValid('xorrect-horse-battery-staple', configured)).toBe(
      false,
    );
  });

  test('rejects a wrong key of a different length', () => {
    expect(isApiKeyValid('short', configured)).toBe(false);
    expect(isApiKeyValid(`${configured}-and-more`, configured)).toBe(false);
  });

  test('rejects a missing key', () => {
    expect(isApiKeyValid(null, configured)).toBe(false);
    expect(isApiKeyValid('', configured)).toBe(false);
  });

  test('fails closed when no key is configured', () => {
    expect(isApiKeyValid(configured, '')).toBe(false);
    expect(isApiKeyValid('', '')).toBe(false);
    expect(isApiKeyValid(null, '')).toBe(false);
  });
});

describe('isProtectedApiPath', () => {
  test('protects the /api prefix and its children', () => {
    expect(isProtectedApiPath('/api')).toBe(true);
    expect(isProtectedApiPath('/api/')).toBe(true);
    expect(isProtectedApiPath('/api/chat-bot/stop')).toBe(true);
    expect(isProtectedApiPath('/api/chat-bot/stop?key=abc')).toBe(true);
  });

  test('leaves OBS pages and lookalike prefixes public', () => {
    expect(isProtectedApiPath('/')).toBe(false);
    expect(isProtectedApiPath('/main-show')).toBe(false);
    expect(isProtectedApiPath('/countdown?x=1')).toBe(false);
    expect(isProtectedApiPath('/apix')).toBe(false);
    expect(isProtectedApiPath('/apiary/report')).toBe(false);
    expect(isProtectedApiPath('/other/api/chat-bot/stop')).toBe(false);
  });
});

describe('stripApiKeyQuery', () => {
  test('removes the key and keeps the other parameters', () => {
    expect(stripApiKeyQuery('/api/chat-bot/stop?key=secret&channel=x')).toBe(
      '/api/chat-bot/stop?channel=x',
    );
    expect(stripApiKeyQuery('/api/x?a=1&key=secret&b=2')).toBe(
      '/api/x?a=1&b=2',
    );
  });

  test('drops the query string when the key was the only parameter', () => {
    expect(stripApiKeyQuery('/api/chat-bot/stop?key=secret')).toBe(
      '/api/chat-bot/stop',
    );
  });

  test('removes every repeated key parameter', () => {
    expect(stripApiKeyQuery('/api/x?key=first&key=second')).toBe('/api/x');
  });

  test('leaves a request without a key parameter untouched', () => {
    expect(stripApiKeyQuery('/api/chat-bot/stop')).toBe('/api/chat-bot/stop');
    expect(stripApiKeyQuery('/api/chat-bot/stop?nokey=1')).toBe(
      '/api/chat-bot/stop?nokey=1',
    );
    expect(stripApiKeyQuery('/api/chat-bot/stop?')).toBe('/api/chat-bot/stop?');
  });

  test('never leaves the key value in the result', () => {
    expect(stripApiKeyQuery('/api/x?key=top-secret')).not.toInclude(
      'top-secret',
    );
  });
});
