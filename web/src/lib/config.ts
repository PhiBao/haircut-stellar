import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  DATABASE_URL: z.string().default("postgres://postgres:postgres@localhost:5432/haircut"),
  STELLAR_NETWORK: z.string().default("testnet"),
  STELLAR_RPC_URL: z.string().default("https://soroban-testnet.stellar.org"),
  HORIZON_URL: z.string().default("https://horizon-testnet.stellar.org"),
  REGISTRY_CONTRACT_ID: z.string().default(""),
  POOL_CONTRACT_ID: z.string().default(""),
  COLLATERAL_ASSET_CODE: z.string().default("TBILL"),
  COLLATERAL_ASSET_ISSUER: z.string().default(""),
  COLLATERAL_SAC_ID: z.string().default(""),
  USDC_SAC_ID: z.string().default(""),
  UNDERWRITER_PUBLIC: z.string().default(""),
  UNDERWRITER_SECRET: z.string().default(""),
  RESOLVER_PUBLIC: z.string().default(""),
  RESOLVER_SECRET: z.string().default(""),
  CO_RESOLVER_PUBLIC: z.string().default(""),
  CO_RESOLVER_SECRET: z.string().default(""),
  ISSUER_SECRET: z.string().default(""),
  DEMO_USER_PUBLIC: z.string().default(""),
  DEMO_USER_SECRET: z.string().default(""),
  ADMIN_PUBLIC: z.string().default(""),
  ADMIN_TOKEN: z.string().default(""),
  DOC_ENCRYPTION_KEY: z.string().default(""),
  DEMO_MODE: z.string().default("true"),
  NEXT_PUBLIC_APP_URL: z.string().default("http://localhost:3000"),
  LLM_BASE_URL: z.string().default("https://cloud-api.near.ai/v1"),
  LLM_API_KEY: z.string().default(""),
  LLM_MODEL: z.string().default("openai/gpt-5.4-mini"),
});

export type AppConfig = z.infer<typeof envSchema>;

let cached: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (!cached) {
    cached = envSchema.parse(process.env);
  }
  return cached;
}

export function isDemoMode(): boolean {
  return getConfig().DEMO_MODE === "true";
}

export function hasLlm(): boolean {
  const c = getConfig();
  return Boolean(c.LLM_API_KEY && c.LLM_BASE_URL && c.LLM_MODEL);
}
