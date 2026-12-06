/**
 * OAuth sign-in routes (Phase 7, 7.4): Google + GitHub.
 *
 * Mounted under /api/auth alongside password auth; on success the callback
 * establishes the exact same session (rotating refresh-token family cookie)
 * as password login, then redirects to the frontend dashboard. Providers
 * with no configured credentials return 404 and are hidden by the UI via
 * GET /providers, mirroring the tutor status pattern.
 */
import { oauthProvidersResponseSchema } from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { nanoid } from "nanoid";

import type { Env } from "../config/env.js";
import RefreshToken from "../models/RefreshToken.js";
import User from "../models/User.js";
import { setRefreshCookie } from "../plugins/csrf.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  buildAuthorizeUrl,
  createOAuthState,
  exchangeCodeForProfile,
  getProviderConfig,
  isProviderEnabled,
  OAUTH_STATE_TTL_MS,
  type OAuthProvider,
  verifyOAuthState,
} from "../utils/oauth.js";
import {
  generateOpaqueToken,
  hashToken,
  REFRESH_TOKEN_TTL_MS,
} from "../utils/tokens.js";

export interface OAuthRouteOptions {
  env: Env;
}

const STATE_COOKIE = "jsflow_oauth_state";
const OAUTH_RATE_LIMIT = { max: 20, timeWindow: 15 * 60 * 1000 };
const PROVIDERS: OAuthProvider[] = ["google", "github"];

function isProvider(value: string): value is OAuthProvider {
  return (PROVIDERS as string[]).includes(value);
}

export const oauthRoutes: FastifyPluginAsync<OAuthRouteOptions> = async (
  fastify,
  options,
) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const env = options.env;
  const frontendOrigin = env.ALLOWED_ORIGINS[0] ?? "http://localhost:5173";

  const redirectUriFor = (
    provider: OAuthProvider,
    protocol: string,
    host: string | undefined,
  ): string => {
    const base =
      env.OAUTH_REDIRECT_BASE ?? `${protocol}://${host ?? "localhost:5000"}`;
    return `${base.replace(/\/+$/, "")}/api/auth/oauth/${provider}/callback`;
  };

  app.get(
    "/providers",
    {
      schema: {
        tags: ["Auth"],
        summary: "Which OAuth providers are configured (never exposes secrets)",
        response: { 200: oauthProvidersResponseSchema },
      },
    },
    async () => ({
      google: isProviderEnabled(env, "google"),
      github: isProviderEnabled(env, "github"),
    }),
  );

  app.get<{ Params: { provider: string } }>(
    "/oauth/:provider",
    {
      config: { rateLimit: OAUTH_RATE_LIMIT },
      schema: {
        tags: ["Auth"],
        summary: "Start OAuth sign-in (redirects to the provider)",
      },
    },
    async (request, reply) => {
      const provider = request.params.provider;
      if (!isProvider(provider)) {
        return reply.code(404).send({
          message: "Unknown OAuth provider",
          code: "OAUTH_PROVIDER_UNKNOWN",
        });
      }
      const config = getProviderConfig(env, provider);
      if (!config) {
        return reply.code(404).send({
          message: "OAuth provider is not configured",
          code: "OAUTH_PROVIDER_DISABLED",
        });
      }
      const state = createOAuthState(provider, env.JWT_SECRET);
      reply.setCookie(STATE_COOKIE, state, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/api/auth/oauth",
        maxAge: Math.floor(OAUTH_STATE_TTL_MS / 1000),
      });
      const redirectUri = redirectUriFor(
        provider,
        request.protocol,
        request.headers.host,
      );
      return reply.redirect(
        buildAuthorizeUrl(config, provider, redirectUri, state),
      );
    },
  );

  app.get<{
    Params: { provider: string };
    Querystring: { code?: string; state?: string };
  }>(
    "/oauth/:provider/callback",
    {
      config: { rateLimit: OAUTH_RATE_LIMIT },
      schema: {
        tags: ["Auth"],
        summary: "OAuth callback: establish session and redirect to the app",
      },
    },
    async (request, reply) => {
      const fail = (reason: string) =>
        reply.redirect(`${frontendOrigin}/login?oauthError=${reason}`);
      const provider = request.params.provider;
      if (!isProvider(provider)) return fail("provider_unknown");

      const config = getProviderConfig(env, provider);
      if (!config) return fail("provider_disabled");

      const cookieState = request.cookies[STATE_COOKIE];
      reply.clearCookie(STATE_COOKIE, { path: "/api/auth/oauth" });
      const queryState = request.query.state ?? "";
      if (
        !cookieState ||
        cookieState !== queryState ||
        !verifyOAuthState(cookieState, provider, env.JWT_SECRET)
      ) {
        return fail("state_invalid");
      }
      const code = request.query.code ?? "";
      if (!code) return fail("code_missing");

      let profile;
      try {
        profile = await exchangeCodeForProfile(
          fetch,
          config,
          provider,
          code,
          redirectUriFor(provider, request.protocol, request.headers.host),
        );
      } catch {
        await recordAuditLog({
          action: "auth.oauth_failed",
          targetType: "user",
          meta: { provider, stage: "exchange" },
          request,
        });
        return fail("provider_error");
      }
      if (!profile.providerUserId || !profile.email) {
        return fail("email_required");
      }
      if (!profile.emailVerified) return fail("email_unverified");

      let user = await User.findOne({
        [`oauthProviders.${provider}`]: profile.providerUserId,
      });
      let created = false;
      if (!user) {
        const byEmail = await User.findOne({ email: profile.email });
        if (byEmail) {
          user = byEmail;
          user.oauthProviders = {
            ...(user.oauthProviders ?? {}),
            [provider]: profile.providerUserId,
          };
        } else {
          user = await User.create({
            name: profile.name || profile.email.split("@")[0] || "JS Flow User",
            email: profile.email,
            passwordHash: "",
            role: "user",
            status: "active",
            avatarUrl: profile.avatarUrl ?? "",
            lastLoginAt: new Date(),
            oauthProviders: { [provider]: profile.providerUserId },
          });
          created = true;
        }
      }

      if (user.status === "banned") {
        await recordAuditLog({
          actorId: user._id,
          actorEmail: user.email,
          action: "auth.oauth_blocked_banned",
          targetType: "user",
          targetId: String(user._id),
          meta: { provider },
          request,
        });
        return fail("account_banned");
      }

      user.lastLoginAt = new Date();
      await user.save();

      // Same session establishment as password login (Phase 4 model).
      const familyId = nanoid();
      const rawRefresh = generateOpaqueToken();
      await RefreshToken.create({
        user: user._id,
        familyId,
        tokenHash: hashToken(rawRefresh),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        userAgent: request.headers["user-agent"] ?? "",
        ip: request.ip,
      });
      setRefreshCookie(reply, rawRefresh);

      await recordAuditLog({
        actorId: user._id,
        actorEmail: user.email,
        action: created ? "auth.oauth_register" : "auth.oauth_login",
        targetType: "user",
        targetId: String(user._id),
        meta: { provider },
        request,
      });

      return reply.redirect(`${frontendOrigin}/dashboard`);
    },
  );
};
