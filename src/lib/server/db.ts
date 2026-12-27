import "server-only";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";

const globalDb = globalThis as typeof globalThis & { bpaiDb?: PrismaClient };

export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum tersedia.");
  return (globalDb.bpaiDb ??= new PrismaClient({ adapter: new PrismaMariaDb(url) }));
}
