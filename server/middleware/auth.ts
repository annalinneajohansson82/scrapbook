import type { MiddlewareHandler } from "hono";

export type AuthMiddleware = MiddlewareHandler;

/**
 * Default pluggable auth middleware slot on `/api/v1/*`.
 * Pass-through on localhost in v1; can be replaced with a bearer-token verifier
 * when exposed over LAN/Tailscale or paired with a mobile client.
 */
export const defaultAuthMiddleware: AuthMiddleware = async (_c, next) => {
  await next();
};
