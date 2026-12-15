// SPDX-License-Identifier: Apache-2.0
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
for (const folder of ["src", "tools"]) {
  for (const name of readdirSync(folder).filter((name) => /\.(js|mjs)$/.test(name))) {
    const result = spawnSync(process.execPath, ["--check", `${folder}/${name}`], { stdio: "inherit" });
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
console.log("JavaScript syntax checks passed.");
