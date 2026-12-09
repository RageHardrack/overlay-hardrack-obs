import type { TwitchGetTokenResponse } from '~~/interfaces';

const { twitchClientId, twitchClientSecret, twitchOauthUrl } =
  useRuntimeConfig();

const TOKEN_REQUEST_FAILED =
  'The Twitch token request failed. Check NUXT_TWITCH_CLIENT_ID, NUXT_TWITCH_CLIENT_SECRET and NUXT_TWITCH_OAUTH_URL.';

/**
 * Origin and path of the configured endpoint, which is safe to log: no
 * userinfo, no query and no fragment. The token request carries the client
 * secret in its query, so the caught error itself is never logged.
 */
function describeEndpoint(endpoint: string): string {
  if (endpoint.length === 0) return 'not configured';

  try {
    const { origin, pathname } = new URL(endpoint);
    return `${origin}${pathname}`;
  } catch {
    return 'not a valid URL';
  }
}

class TwitchServicesClass {
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly oauthUrl: string,
  ) {}

  async getToken(): Promise<TwitchGetTokenResponse> {
    try {
      return await $fetch<TwitchGetTokenResponse>(this.oauthUrl, {
        method: 'POST',
        query: {
          client_id: this.clientId,
          client_secret: this.clientSecret,
          grant_type: 'client_credentials',
        },
      });
    } catch {
      // Never log the caught error: its request URL and query carry the client
      // secret and the request URL of an error report could carry the API key.
      console.error(
        '[twitch] token request failed against %s',
        describeEndpoint(this.oauthUrl),
      );

      throw createError({
        statusCode: 500,
        statusMessage: 'Server Error',
        message: TOKEN_REQUEST_FAILED,
      });
    }
  }
}

export const TwitchServices = new TwitchServicesClass(
  twitchClientId,
  twitchClientSecret,
  twitchOauthUrl,
);
