import { rm } from "node:fs/promises";
import { resolve } from "node:path";

const targets = [resolve("apps/admin/.next/dev"), resolve("apps/guest/.next/dev")];

for (const target of targets) {
  await rm(target, { recursive: true, force: true });
  console.log(`Removed ${target}`);
}
