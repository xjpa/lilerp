import { betterAuth } from "better-auth/minimal";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { getDb } from "../../lib/db";

let instance: ReturnType<typeof configureAuth> | undefined;

function configureAuth() {
  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3000",
    secret: process.env.BETTER_AUTH_SECRET,
    database: prismaAdapter(getDb(), { provider: "postgresql", transaction: true }),
    emailAndPassword: { enabled: true, disableSignUp: true },
  });
}

export function getAuth() {
  return instance ??= configureAuth();
}
