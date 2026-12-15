import postgres from "postgres";
import { getConfig } from "@/lib/config";

let client: ReturnType<typeof postgres> | null = null;

export function getDb() {
  if (!client) {
    client = postgres(getConfig().DATABASE_URL, {
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }
  return client;
}

export async function closeDb() {
  if (client) {
    await client.end({ timeout: 5 });
    client = null;
  }
}
