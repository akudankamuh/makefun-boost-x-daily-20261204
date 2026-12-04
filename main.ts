// Boost X Daily, 4 December 2026 edition — entry program.
//
// The repository root carries POSTS.json, a small manifest naming the
// X posts this entry is made of. This program checks that manifest,
// mirrors it into the output directory exactly as written, and leaves
// a plain-text summary next to it so a reader can see at a glance
// which posts were entered. It uses only the Node.js standard
// library, touches no network, and prints nothing time-dependent,
// so two runs over the same manifest produce identical output.

import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const EDITION = "boost-x-daily-20261204-0800";
const MANIFEST_NAME = "POSTS.json";
const SUMMARY_NAME = "entry.txt";
const MAX_POSTS = 4;

// A post address is an X (or Twitter) status URL: a handle of word
// characters, then the numeric status id. The summary reuses the two
// captured parts, so anything that does not parse is rejected here
// instead of being summarised wrongly.
const STATUS_URL = /^https:\/\/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d+)(?:[?#].*)?$/;

type PostRef = { url: string; handle: string; statusId: string };

function parsePost(url: string): PostRef {
  const match = STATUS_URL.exec(url);
  if (!match) {
    fail(`not an X post address: ${url}`);
  }
  return { url, handle: match[1], statusId: match[2] };
}

function repoDir(): string {
  if (process.env.MAKEFUN_BOT_DIR) return process.env.MAKEFUN_BOT_DIR;
  return dirname(fileURLToPath(import.meta.url));
}

function outputDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
}

function fail(message: string): never {
  console.error(`[${EDITION}] ${message}`);
  process.exit(1);
}

function readManifest(path: string): PostRef[] {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    fail(`cannot read ${MANIFEST_NAME} at ${path}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail(`${MANIFEST_NAME} is not valid JSON`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    fail(`${MANIFEST_NAME} must hold a JSON object`);
  }
  const posts = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    fail(`${MANIFEST_NAME} must carry a "posts" array`);
  }
  if (posts.length > MAX_POSTS) {
    fail(`${MANIFEST_NAME} names ${posts.length} posts; at most ${MAX_POSTS} are allowed`);
  }
  const refs: PostRef[] = [];
  const seen = new Set<string>();
  for (const item of posts) {
    if (typeof item !== "string" || item.length === 0) {
      fail(`every entry in "posts" must be a non-empty string`);
    }
    const ref = parsePost(item);
    if (seen.has(ref.statusId)) {
      fail(`post ${ref.statusId} is named twice in ${MANIFEST_NAME}`);
    }
    seen.add(ref.statusId);
    refs.push(ref);
  }
  return refs;
}

function writeSummary(posts: PostRef[]): string {
  const lines: string[] = [
    `edition: ${EDITION}`,
    `posts entered: ${posts.length}`,
  ];
  posts.forEach((ref, index) => {
    lines.push(`${index + 1}. @${ref.handle} — status ${ref.statusId} — ${ref.url}`);
  });
  return lines.join("\n") + "\n";
}

function main(): void {
  const root = repoDir();
  const manifestPath = join(root, MANIFEST_NAME);
  const posts = readManifest(manifestPath);

  const out = outputDir();
  mkdirSync(out, { recursive: true });

  const manifestCopy = join(out, MANIFEST_NAME);
  copyFileSync(manifestPath, manifestCopy);
  chmodSync(manifestCopy, 0o644);

  const summaryPath = join(out, SUMMARY_NAME);
  writeFileSync(summaryPath, writeSummary(posts), "utf8");
  chmodSync(summaryPath, 0o644);

  console.log(`[${EDITION}] mirrored ${posts.length} post(s) to ${out}`);
}

main();
