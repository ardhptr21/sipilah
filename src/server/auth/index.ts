import "server-only";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { createAuth } from "./config";

export const auth = createAuth({
  db,
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: env.TRUSTED_ORIGINS,
});

export type Session = typeof auth.$Infer.Session;
