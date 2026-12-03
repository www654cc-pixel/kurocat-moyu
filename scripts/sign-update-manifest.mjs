#!/usr/bin/env node
// Build and Ed25519-sign the self-hosted update manifest.
//
// Usage:
//   UPDATE_SIGNING_KEY="-----BEGIN PRIVATE KEY-----..." \
//   node scripts/sign-update-manifest.mjs <version> <output.json> [assets-dir]
//
// Canonicalization MUST match src-tauri/src/updater.rs::canonical_manifest_payload:
//   {"assets":{"<key>":{"sha256":...,"size":...,"url":...},...},"channel":...,
//    "pub_date":...,"schema":1,"version":...}
// Keys are emitted in sorted order at every level, with no extra whitespace.

import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , versionArg, outputArg, assetsDirArg] = process.argv;
if (!versionArg || !outputArg) {
  console.error('usage: sign-update-manifest.mjs <version> <output.json> [assets-dir]');
  process.exit(2);
}

const version = versionArg.replace(/^v/i, '');
const assetsDir = assetsDirArg || '.';
const site = 'https://moyu.wangchangyu.cn';
const pubDate = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

function findAsset(patterns) {
  const entries = readdirSync(assetsDir).filter((name) => {
    try {
      return statSync(join(assetsDir, name)).isFile();
    } catch {
      return false;
    }
  });
  for (const pattern of patterns) {
    const hit = entries.find((name) => pattern.test(name));
    if (hit) return hit;
  }
  return null;
}

function assetEntry(file) {
  const path = join(assetsDir, file);
  const bytes = readFileSync(path);
  return {
    url: `${site}/downloads/${file}`,
    size: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

const specs = [
  ['windows-nsis', [/x64-setup\.exe$/]],
  ['windows-portable', [/-windows-x64\.exe$/]],
  ['macos-universal', [/macos-universal\.app\.tar\.gz$/]],
];

const assets = {};
for (const [key, patterns] of specs) {
  const file = findAsset(patterns);
  if (file) assets[key] = assetEntry(file);
}
if (Object.keys(assets).length === 0) {
  console.error('no update assets found in', assetsDir);
  process.exit(1);
}

const sortedAssets = {};
for (const key of Object.keys(assets).sort()) {
  const entry = assets[key];
  sortedAssets[key] = { sha256: entry.sha256, size: entry.size, url: entry.url };
}

const canonical = JSON.stringify({
  assets: sortedAssets,
  channel: 'stable',
  pub_date: pubDate,
  schema: 1,
  version,
});

const privateKeyPem = process.env.UPDATE_SIGNING_KEY || '';
let sig = null;
if (privateKeyPem.trim()) {
  const privateKey = createPrivateKey(privateKeyPem);
  sig = sign(null, Buffer.from(canonical, 'utf8'), privateKey).toString('hex');
} else {
  console.error('WARNING: UPDATE_SIGNING_KEY is not set; manifest will be unsigned');
}

const manifest = {
  schema: 1,
  version,
  pub_date: pubDate,
  channel: 'stable',
  notes: process.env.UPDATE_NOTES || `MoyuBox v${version}`,
  assets: sortedAssets,
  ...(sig ? { sig } : {}),
};

writeFileSync(outputArg, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.error(`wrote ${outputArg} (${Object.keys(sortedAssets).length} assets, signed=${Boolean(sig)})`);
