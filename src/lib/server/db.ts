import "server-only";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";

const globalDb = globalThis as typeof globalThis & { bpaiDb?: PrismaClient };

function buildAdapter(rawUrl: string) {
  const parsed = new URL(rawUrl);
  return new PrismaMariaDb({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ""),
    allowPublicKeyRetrieval: true,
  });
}

export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum tersedia.");
  return (globalDb.bpaiDb ??= new PrismaClient({ adapter: buildAdapter(url) }));
}