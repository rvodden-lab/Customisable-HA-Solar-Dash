// SPDX-License-Identifier: Apache-2.0
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const json = (name) => JSON.parse(readFileSync(name, "utf8"));
const pkg = json("package.json"), manifest = json("hacs.json");
const metadata = json("dist/build-meta.json");
const bundle = readFileSync("dist/customisable-solar-card.js");
const source = bundle.toString("utf8");
assert.equal(manifest.filename, "customisable-solar-card.js");
assert(!manifest.zip_release, "Dashboard distributions must not use integration-only ZIP installation");
assert(!existsSync("customisable-solar-card.js"), "A modular root entry would override the bundled dist file in HACS");
assert.equal(metadata.version, pkg.version);
assert.equal(metadata.sha256, createHash("sha256").update(bundle).digest("hex"));
assert(source.includes(`v${pkg.version}`));
assert(source.includes("Copyright 2025-2026 Jean-Yves Avenard"));
assert(source.includes("Apache License, Version 2.0"));
for (const forbidden of [
  /192\.168\.\d+\.\d+/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, /\bgh[pousr]_[a-zA-Z0-9]{20,}/,
  /hypervolt-charger\.png/, /new URL\(["'`]\.\.\/assets\//,
]) assert(!forbidden.test(source), `Private/unreviewed dependency matched ${forbidden}`);
const dataImages = [...source.matchAll(/data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/g)];
assert(dataImages.length >= 4);
for (const [, encoded] of dataImages) {
  const svg = Buffer.from(encoded, "base64").toString("utf8");
  assert(svg.includes("<svg"));
  assert(!/<script\b|onload=|https?:\/\/(?!www\.w3\.org)/i.test(svg));
}
console.log("Release checks passed: HACS entry selection, version/checksum, attribution, embedded SVGs and known-private-data scan.");
