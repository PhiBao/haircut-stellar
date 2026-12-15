#!/usr/bin/env node
// Validates that every env name in .env.example is present (or has a default).
// Never prints values.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const examplePath = resolve(process.cwd(), "..", ".env.example");
const names = readFileSync(examplePath, "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#") && l.includes("="))
  .map((l) => l.split("=")[0]);

const missing = names.filter((n) => !process.env[n]);
console.log(`env names: ${names.length}, missing from shell: ${missing.length}`);
if (missing.length) console.log(missing.join("\n"));
process.exit(0);
