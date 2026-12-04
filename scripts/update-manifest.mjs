#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const MANIFEST_SCHEMA_VERSION = 1;
export const DEFAULT_DOWNLOAD_BASE_URL = 'https://moyu.wangchangyu.cn/downloads';

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

/**
 * Strips leading v/V and validates strict stable semver (major.minor.patch).
 */
export function normalizeStableVersion(raw) {
  const clean = String(raw ?? '').trim().replace(/^[vV]/, '');
  if (!/^\d+\.\d+\.\d+$/.test(clean)) {
    throw new Error(`Version must be strict stable semver (e.g. 1.2.2), got: "${raw}"`);
  }
  return clean;
}

/**
 * Extracts raw 32-byte Ed25519 public key from 64-char hex, base64, or PEM.
 */
export function parsePublicKeyHex(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    throw new Error('Public key is empty');
  }
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (trimmed.includes('BEGIN PUBLIC KEY')) {
    const keyObj = crypto.createPublicKey(trimmed);
    const der = keyObj.export({ format: 'der', type: 'spki' });
    if (der.length !== 44 || !der.subarray(0, 12).equals(ED25519_SPKI_PREFIX)) {
      throw new Error('PEM key is not a valid Ed25519 SPKI public key');
    }
    return der.subarray(12).toString('hex');
  }
  const b64 = Buffer.from(trimmed, 'base64');
  if (b64.length === 32) {
    return b64.toString('hex');
  }
  if (b64.length === 44 && b64.subarray(0, 12).equals(ED25519_SPKI_PREFIX)) {
    return b64.subarray(12).toString('hex');
  }
  throw new Error('Public key must be 64-char hex, 32-byte base64, or Ed25519 SPKI PEM');
}

/**
 * Loads an Ed25519 private KeyObject from PEM, base64-encoded PEM, 64-char hex seed, or 32-byte base64 seed.
 */
export function loadPrivateKey(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    throw new Error('Private key is empty');
  }
  if (trimmed.includes('BEGIN PRIVATE KEY')) {
    return crypto.createPrivateKey(trimmed);
  }
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    const seed = Buffer.from(trimmed, 'hex');
    return crypto.createPrivateKey({
      key: Buffer.concat([ED25519_PKCS8_PREFIX, seed]),
      format: 'der',
      type: 'pkcs8',
    });
  }
  const decoded = Buffer.from(trimmed, 'base64');
  const decodedText = decoded.toString('utf8');
  if (decodedText.includes('BEGIN PRIVATE KEY')) {
    return crypto.createPrivateKey(decodedText);
  }
  if (decoded.length === 32) {
    return crypto.createPrivateKey({
      key: Buffer.concat([ED25519_PKCS8_PREFIX, decoded]),
      format: 'der',
      type: 'pkcs8',
    });
  }
  if (decoded.length === 48 && decoded.subarray(0, 16).equals(ED25519_PKCS8_PREFIX)) {
    return crypto.createPrivateKey({
      key: decoded,
      format: 'der',
      type: 'pkcs8',
    });
  }
  throw new Error('Private key must be Ed25519 PKCS#8 PEM, base64 PEM, 64-char hex seed, or 32-byte base64 seed');
}

export function publicKeyObjectFromHex(hex) {
  const cleanHex = parsePublicKeyHex(hex);
  const raw = Buffer.from(cleanHex, 'hex');
  return crypto.createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, raw]),
    format: 'der',
    type: 'spki',
  });
}

export function generateEd25519Keypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const pkcs8 = privateKey.export({ format: 'der', type: 'pkcs8' });
  const publicKeyHex = spki.subarray(12).toString('hex');
  const privateSeedHex = pkcs8.subarray(16).toString('hex');
  const privatePem = privateKey.export({ format: 'pem', type: 'pkcs8' });
  return {
    publicKeyHex,
    privateSeedHex,
    privatePem,
    privatePemBase64: Buffer.from(privatePem, 'utf8').toString('base64'),
  };
}

/**
 * Produces the deterministic canonical JSON string that matches Rust's
 * `canonical_manifest_payload()` byte-for-byte.
 */
export function buildCanonicalManifestJson(manifest) {
  const sortedAssetKeys = Object.keys(manifest.assets ?? {}).sort();
  const sortedAssets = {};
  for (const key of sortedAssetKeys) {
    const a = manifest.assets[key];
    sortedAssets[key] = {
      name: String(a.name),
      url: String(a.url),
      size: Number(a.size),
      sha256: String(a.sha256).trim().toLowerCase(),
    };
  }
  const canonical = {
    schema: Number(manifest.schema),
    version: String(manifest.version),
    pub_date: String(manifest.pub_date),
    channel: String(manifest.channel),
    notes: String(manifest.notes ?? ''),
    assets: sortedAssets,
  };
  return JSON.stringify(canonical);
}

export function signManifest(manifest, privateKeyRaw) {
  const keyObj = loadPrivateKey(privateKeyRaw);
  const canonical = buildCanonicalManifestJson(manifest);
  const sigHex = crypto.sign(null, Buffer.from(canonical, 'utf8'), keyObj).toString('hex');
  return {
    ...JSON.parse(canonical),
    manifest_sig: sigHex,
  };
}

export function verifySignedManifest(manifest, publicKeyRaw) {
  if (!manifest || typeof manifest !== 'object') {
    return { ok: false, error: 'Manifest must be a JSON object' };
  }
  if (manifest.schema !== MANIFEST_SCHEMA_VERSION) {
    return { ok: false, error: `Unsupported schema version: ${manifest.schema}` };
  }
  if (manifest.channel !== 'stable') {
    return { ok: false, error: `Unsupported channel: ${manifest.channel}` };
  }
  try {
    normalizeStableVersion(manifest.version);
  } catch (err) {
    return { ok: false, error: err.message };
  }
  const sigHex = String(manifest.manifest_sig ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{128}$/.test(sigHex)) {
    return { ok: false, error: 'manifest_sig must be 128 lowercase hex characters (64 bytes)' };
  }
  const pubKeyObj = publicKeyObjectFromHex(publicKeyRaw);
  const canonical = buildCanonicalManifestJson(manifest);
  const ok = crypto.verify(
    null,
    Buffer.from(canonical, 'utf8'),
    pubKeyObj,
    Buffer.from(sigHex, 'hex'),
  );
  return ok ? { ok: true, canonical } : { ok: false, error: 'Ed25519 signature verification failed' };
}

export function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return {
    sha256: hash.digest('hex'),
    size: data.length,
  };
}

function classifyAssetKey(filename) {
  const lower = filename.toLowerCase();
  if (lower.endsWith('-x64-setup.exe') || (lower.endsWith('-setup.exe') && lower.includes('x64'))) {
    return 'windows-nsis';
  }
  if (lower.endsWith('-windows-x64.exe')) {
    return 'windows-portable';
  }
  if (lower.endsWith('-macos-universal.app.tar.gz')) {
    return 'macos-universal';
  }
  return null;
}

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

export function generateManifestFromDir({
  version,
  artifactsDir,
  baseUrl = DEFAULT_DOWNLOAD_BASE_URL,
  pubDate = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  notes = '',
  privateKey,
  publicKey,
}) {
  const cleanVersion = normalizeStableVersion(version);
  const cleanBase = String(baseUrl).replace(/\/+$/, '');
  if (!cleanBase.startsWith('https://')) {
    throw new Error(`Download base URL must use https://, got: ${cleanBase}`);
  }
  const files = walkFiles(artifactsDir);
  const assets = {};
  for (const filePath of files) {
    const name = path.basename(filePath);
    const key = classifyAssetKey(name);
    if (!key) continue;
    const { sha256, size } = sha256File(filePath);
    assets[key] = {
      name,
      url: `${cleanBase}/${encodeURIComponent(name)}`,
      size,
      sha256,
    };
  }
  if (Object.keys(assets).length === 0) {
    throw new Error(`No supported release assets found in ${artifactsDir}`);
  }
  const unsigned = {
    schema: MANIFEST_SCHEMA_VERSION,
    version: cleanVersion,
    pub_date: pubDate,
    channel: 'stable',
    notes: String(notes ?? '').trim(),
    assets,
  };
  const signed = signManifest(unsigned, privateKey);
  if (publicKey) {
    const check = verifySignedManifest(signed, publicKey);
    if (!check.ok) {
      throw new Error(`Self-verification failed: ${check.error}`);
    }
  }
  return signed;
}

function parseCliArgs(argv) {
  const opts = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        opts[key] = next;
        i += 1;
      } else {
        opts[key] = true;
      }
    } else {
      positional.push(arg);
    }
  }
  return { cmd: positional[0], positional: positional.slice(1), opts };
}

function printUsage() {
  console.log(`Usage:
  node scripts/update-manifest.mjs keygen [--out-dir <dir>]
  node scripts/update-manifest.mjs generate --version <x.y.z> --artifacts-dir <dir> --out <latest.json> [--base-url <https://...>] [--notes <text>] [--notes-file <path>]
  node scripts/update-manifest.mjs verify --manifest <latest.json> --public-key <hex>

Environment variables:
  UPDATE_SIGNING_KEY          Ed25519 private key (PEM / base64 PEM / 64-char hex seed)
  MOYUBOX_UPDATE_PUBLIC_KEY   Ed25519 public key (64-char hex) for self-verification`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { cmd, opts } = parseCliArgs(process.argv.slice(2));
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printUsage();
    process.exit(0);
  }
  if (cmd === 'keygen') {
    const kp = generateEd25519Keypair();
    if (opts['out-dir']) {
      const dir = path.resolve(String(opts['out-dir']));
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(path.join(dir, 'update-signing.key.pem'), kp.privatePem, { mode: 0o600 });
      fs.writeFileSync(path.join(dir, 'update-signing.key.b64'), `${kp.privatePemBase64}\n`, { mode: 0o600 });
      fs.writeFileSync(path.join(dir, 'update-signing.pub.hex'), `${kp.publicKeyHex}\n`, { mode: 0o644 });
      console.log(`Generated Ed25519 update signing keypair in ${dir}`);
      console.log(`Public key (MOYUBOX_UPDATE_PUBLIC_KEY): ${kp.publicKeyHex}`);
      console.log(`Set GitHub secret UPDATE_SIGNING_KEY from: ${path.join(dir, 'update-signing.key.b64')}`);
    } else {
      console.log(`MOYUBOX_UPDATE_PUBLIC_KEY=${kp.publicKeyHex}`);
      console.log(`UPDATE_SIGNING_KEY=${kp.privatePemBase64}`);
    }
    process.exit(0);
  }
  if (cmd === 'generate') {
    const privateKey = String(opts['private-key'] || process.env.UPDATE_SIGNING_KEY || '').trim();
    if (!privateKey) {
      console.error('error: UPDATE_SIGNING_KEY env var or --private-key is required');
      process.exit(1);
    }
    const publicKey = String(opts['public-key'] || process.env.MOYUBOX_UPDATE_PUBLIC_KEY || '').trim() || undefined;
    let notes = typeof opts.notes === 'string' ? opts.notes : '';
    if (typeof opts['notes-file'] === 'string' && fs.existsSync(opts['notes-file'])) {
      notes = fs.readFileSync(opts['notes-file'], 'utf8').trim();
    }
    const manifest = generateManifestFromDir({
      version: opts.version,
      artifactsDir: opts['artifacts-dir'],
      baseUrl: typeof opts['base-url'] === 'string' ? opts['base-url'] : DEFAULT_DOWNLOAD_BASE_URL,
      pubDate: typeof opts['pub-date'] === 'string' ? opts['pub-date'] : undefined,
      notes,
      privateKey,
      publicKey,
    });
    const outPath = path.resolve(String(opts.out || 'latest.json'));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    console.log(`Wrote signed manifest v${manifest.version} (${Object.keys(manifest.assets).join(', ')}) -> ${outPath}`);
    process.exit(0);
  }
  if (cmd === 'verify') {
    const manifestPath = path.resolve(String(opts.manifest || 'latest.json'));
    const pubKey = String(opts['public-key'] || process.env.MOYUBOX_UPDATE_PUBLIC_KEY || '').trim();
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const res = verifySignedManifest(manifest, pubKey);
    if (!res.ok) {
      console.error(`error: ${res.error}`);
      process.exit(1);
    }
    console.log(`Verified manifest v${manifest.version} (${Object.keys(manifest.assets).join(', ')})`);
    process.exit(0);
  }
  console.error(`Unknown command: ${cmd}`);
  printUsage();
  process.exit(2);
}
