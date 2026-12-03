import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const run = promisify(execFile);
export const URL_RE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+?(\.git)?\/?$/;
const BUGFIX = /\b(fix|fixes|fixed|bug|hotfix|revert|regression|crash|patch)\b/i;

export async function analyze(url) {
  if (!URL_RE.test(url)) throw new Error('Use a public https://github.com/owner/repo URL.');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nec-'));
  try {
    await run('git', ['clone', '--bare', '--filter=blob:none', '--single-branch', '--depth=400', '--', url, dir], { timeout: 90000 });
    const { stdout } = await run('git', ['--git-dir', dir, 'log', '--name-only', '--no-renames', '--pretty=format:@@%H|%an|%at|%s'], { maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
    return build(stdout, url);
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

function build(out, url) {
  const commits = [];
  const files = new Map();
  for (const chunk of out.split('@@').slice(1)) {
    const [head, ...rest] = chunk.split('\n');
    const [sha, author, at, ...m] = head.split('|');
    const msg = m.join('|');
    const fl = rest.map((s) => s.trim()).filter(Boolean);
    const bug = BUGFIX.test(msg);
    commits.push({ sha, author, date: +at * 1000, msg, files: fl.slice(0, 15) });
    for (const f of fl) {
      const e = files.get(f) || { path: f, commits: 0, bugfixes: 0, authors: {}, last: 0 };
      e.commits++; if (bug) e.bugfixes++;
      e.authors[author] = (e.authors[author] || 0) + 1;
      e.last = Math.max(e.last, +at * 1000);
      files.set(f, e);
    }
  }
  const list = [...files.values()].sort((a, b) => b.commits - a.commits).slice(0, 120);
  const maxC = Math.max(1, ...list.map((f) => f.commits));
  const maxB = Math.max(1, ...list.map((f) => f.bugfixes));
  for (const f of list) {
    const counts = Object.entries(f.authors).sort((a, b) => b[1] - a[1]);
    f.owner = counts[0][0];
    f.soloShare = counts[0][1] / f.commits;
    f.haunted = f.soloShare >= 0.9 && f.commits >= 3;
    f.risk = Math.min(1, 0.4 * (f.commits / maxC) + 0.35 * (f.bugfixes / maxB) + 0.25 * f.soloShare);
  }
  const authors = {};
  commits.forEach((c) => (authors[c.author] = (authors[c.author] || 0) + 1));
  return { url, commits, files: list, authors, total: commits.length };
}
