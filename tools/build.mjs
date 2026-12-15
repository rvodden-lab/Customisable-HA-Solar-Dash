// SPDX-License-Identifier: Apache-2.0
// Build one self-contained module; no runtime npm or artwork downloads required.
import { build } from "esbuild";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import path from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const notice = await readFile(path.join(root, "NOTICE"), "utf8");
const image = async (name) => `data:image/svg+xml;base64,${(await readFile(path.join(root, "assets", name))).toString("base64")}`;
const equipment = Object.fromEntries(await Promise.all(
  ["sigen-inverter.svg", "sigen-battery.svg", "charger.svg"].map(async (name) => [name, await image(`equipment/${name}`)]),
));
const result = await build({
  absWorkingDir: root, entryPoints: ["src/index.js"], bundle: true,
  format: "esm", target: ["es2022", "safari16.4"], write: false,
  minify: false, legalComments: "inline", charset: "utf8", metafile: true,
  banner: { js: `/*! Customisable HA Solar Dash v${pkg.version} | Apache-2.0\n${notice.replaceAll("*/", "* /")}*/` },
  plugins: [{
    name: "embed-reviewed-artwork",
    setup(builder) {
      builder.onLoad({ filter: /\/src\/(?:model|sigenergy-base)\.js$/ }, async ({ path: sourcePath }) => {
        let contents = await readFile(sourcePath, "utf8");
        if (sourcePath.endsWith("/model.js")) {
          for (const [name, data] of Object.entries(equipment)) {
            contents = contents.replace(`new URL("../assets/equipment/${name}", import.meta.url).href`, JSON.stringify(data));
          }
        } else {
          contents = contents.replace("new URL('../assets/transparent.svg', import.meta.url).href", JSON.stringify(await image("transparent.svg")));
          contents = contents.replace("const EQUIPMENT_URL = name => new URL(`../assets/equipment/${name}`, import.meta.url).href;",
            `const EQUIPMENT_URL = name => (${JSON.stringify(equipment)})[name];`);
        }
        if (/new URL\(["'`]\.\.\/assets\//.test(contents)) throw new Error(`Unbundled asset in ${sourcePath}`);
        return { contents, loader: "js" };
      });
    },
  }],
});
const bytes = result.outputFiles[0].contents;
const text = Buffer.from(bytes).toString("utf8");
if (Object.values(result.metafile.outputs).some((output) => output.imports.length) ||
    /\bimport\.meta\b/.test(text) || /new URL\(["'`]\.\.\/assets\//.test(text)) {
  throw new Error("Build is not self-contained");
}
await mkdir(path.join(root, "dist"), { recursive: true });
await writeFile(path.join(root, "dist/customisable-solar-card.js"), bytes);
await writeFile(path.join(root, "dist/build-meta.json"), JSON.stringify({
  version: pkg.version, sha256: createHash("sha256").update(bytes).digest("hex"),
  bytes: bytes.length, inputs: Object.keys(result.metafile.inputs).sort(),
}, null, 2) + "\n");
console.log(`Built v${pkg.version}: ${bytes.length} bytes; embedded generic SVGs; no external modules.`);
