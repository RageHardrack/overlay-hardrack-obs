import { TwitchServices } from '~~/server/services';

/**
 * Any failure inside the service is already a controlled `createError` with a
 * generic message, so it propagates as a clean 500 without logging the request
 * URL or the Twitch credentials.
 */
export default defineEventHandler(() => TwitchServices.getToken());
