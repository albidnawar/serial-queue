import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const store = globalThis as unknown as { prisma?: PrismaClient };

/** Created on first use, so a build does not need a database. */
export function db(): PrismaClient {
  if (!store.prisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set. See .env.example.");
    store.prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 5 }) });
  }
  return store.prisma;
}
