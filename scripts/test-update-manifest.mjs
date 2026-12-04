#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildCanonicalManifestJson,
  generateEd25519Keypair,
  generateManifestFromDir,
  loadPrivateKey,
  normalizeStableVersion,
  parsePublicKeyHex,
  signManifest,
  verifySignedManifest,
} from './update-manifest.mjs';

// 1. Version validation
assert.equal(normalizeStableVersion('v1.2.3'), '1.2.3');
assert.equal(normalizeStableVersion('1.10.0'), '1.10.0');
assert.throws(() => normalizeStableVersion('1.2.3-rc.1'));
assert.throws(() => normalizeStableVersion('1.2'));
assert.throws(() => normalizeStableVersion('../1.2.3'));

// 2. Keygen + PEM/hex/base64 parsing round-trip
const kp = generateEd25519Keypair();
assert.match(kp.publicKeyHex, /^[0-9a-f]{64}$/);
assert.match(kp.privateSeedHex, /^[0-9a-f]{64}$/);
assert.equal(parsePublicKeyHex(kp.publicKeyHex), kp.publicKeyHex);
assert.equal(
  parsePublicKeyHex(Buffer.from(kp.publicKeyHex, 'hex').toString('base64')),
  kp.publicKeyHex,
);

// 3. End-to-end artifact scan, canonical JSON, signing & tamper rejection
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moyubox-manifest-test-'));
try {
  fs.writeFileSync(path.join(tmpDir, 'MoyuBox-1.2.2-x64-setup.exe'), 'fake-nsis-payload');
  fs.writeFileSync(path.join(tmpDir, 'MoyuBox-1.2.2-windows-x64.exe'), 'fake-portable-payload');
  fs.writeFileSync(path.join(tmpDir, 'MoyuBox-v1.2.2-macos-universal.app.tar.gz'), 'fake-macos-tar');
  fs.writeFileSync(path.join(tmpDir, 'MoyuBox-v1.2.2-macos-universal.dmg'), 'ignored-dmg');

  const manifest = generateManifestFromDir({
    version: 'v1.2.2',
    artifactsDir: tmpDir,
    pubDate: '2026-04-20T08:00:00Z',
    notes: 'Fix updater security and UI polish.',
    privateKey: kp.privatePemBase64,
    publicKey: kp.publicKeyHex,
  });

  assert.equal(manifest.schema, 1);
  assert.equal(manifest.version, '1.2.2');
  assert.equal(manifest.channel, 'stable');
  assert.deepEqual(Object.keys(manifest.assets), [
    'macos-universal',
    'windows-nsis',
    'windows-portable',
  ]);
  assert.match(manifest.manifest_sig, /^[0-9a-f]{128}$/);

  const ok = verifySignedManifest(manifest, kp.publicKeyHex);
  assert.equal(ok.ok, true);

  // Tamper tests
  const tamperedVersion = { ...manifest, version: '1.2.3' };
  assert.equal(verifySignedManifest(tamperedVersion, kp.publicKeyHex).ok, false);

  const tamperedNotes = { ...manifest, notes: 'Injected note' };
  assert.equal(verifySignedManifest(tamperedNotes, kp.publicKeyHex).ok, false);

  const tamperedAsset = {
    ...manifest,
    assets: {
      ...manifest.assets,
      'windows-nsis': {
        ...manifest.assets['windows-nsis'],
        url: 'https://evil.example/MoyuBox-1.2.2-x64-setup.exe',
      },
    },
  };
  assert.equal(verifySignedManifest(tamperedAsset, kp.publicKeyHex).ok, false);

  const tamperedSha = {
    ...manifest,
    assets: {
      ...manifest.assets,
      'windows-nsis': {
        ...manifest.assets['windows-nsis'],
        sha256: '0'.repeat(64),
      },
    },
  };
  assert.equal(verifySignedManifest(tamperedSha, kp.publicKeyHex).ok, false);

  // Wrong key must fail
  const otherKp = generateEd25519Keypair();
  assert.equal(verifySignedManifest(manifest, otherKp.publicKeyHex).ok, false);

  // Non-HTTPS base URL must fail
  assert.throws(() =>
    generateManifestFromDir({
      version: '1.2.2',
      artifactsDir: tmpDir,
      baseUrl: 'http://moyu.wangchangyu.cn/downloads',
      privateKey: kp.privateSeedHex,
    }),
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// 4. Deterministic cross-language vector (shared with Rust updater.rs unit test)
const FIXED_SEED_HEX = '0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20';
const fixedPriv = loadPrivateKey(FIXED_SEED_HEX);
const fixedPubDer = crypto.createPublicKey(fixedPriv).export({ format: 'der', type: 'spki' });
const fixedPubHex = fixedPubDer.subarray(12).toString('hex');

const vectorUnsigned = {
  schema: 1,
  version: '1.2.2',
  pub_date: '2026-04-20T08:00:00Z',
  channel: 'stable',
  notes: 'Security update',
  assets: {
    'windows-nsis': {
      name: 'MoyuBox-1.2.2-x64-setup.exe',
      url: 'https://moyu.wangchangyu.cn/downloads/MoyuBox-1.2.2-x64-setup.exe',
      size: 12345678,
      sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    },
    'macos-universal': {
      name: 'MoyuBox-v1.2.2-macos-universal.app.tar.gz',
      url: 'https://moyu.wangchangyu.cn/downloads/MoyuBox-v1.2.2-macos-universal.app.tar.gz',
      size: 23456789,
      sha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    },
  },
};

const vectorCanonical = buildCanonicalManifestJson(vectorUnsigned);
const vectorSigned = signManifest(vectorUnsigned, FIXED_SEED_HEX);
assert.equal(verifySignedManifest(vectorSigned, fixedPubHex).ok, true);

if (process.argv.includes('--print-vector')) {
  console.log(JSON.stringify({ fixedPubHex, vectorCanonical, vectorSigned }, null, 2));
}

console.log('test-update-manifest.mjs: all assertions passed');
