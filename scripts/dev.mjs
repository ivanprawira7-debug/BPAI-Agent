import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import concurrently from "concurrently";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
process.env.INTERNAL_SERVICE_KEY ||= randomBytes(32).toString("hex");
process.env.AI_SERVICE_URL ||= "http://127.0.0.1:8001";

const { result } = concurrently(["npm run dev:ai", "npm run dev:web"], {
  killOthersOn: ["failure", "success"],
});
result.catch(() => { process.exitCode = 1; });
