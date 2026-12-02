import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MAX = 80;
const root = path.resolve(import.meta.dirname, '..');

function isCommentLine(line) {
  return /^\s*(\/\*\*|\*|\/\/)/.test(line);
}

function wrapBlockStarLine(indent, body) {
  const prefix = `${indent} * `;
  const maxBody = MAX - prefix.length;
  const words = body.split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxBody) {
      current = next;
      continue;
    }
    if (current) {
      lines.push(`${prefix}${current}`);
    }
    if (word.length > maxBody) {
      for (let i = 0; i < word.length; i += maxBody) {
        lines.push(`${prefix}${word.slice(i, i + maxBody)}`);
      }
      current = '';
    } else {
      current = word;
    }
  }
  if (current) {
    lines.push(`${prefix}${current}`);
  }
  return lines.length ? lines : [`${prefix}${body}`];
}

function wrapSlashLine(indent, body) {
  const prefix = `${indent}// `;
  const maxBody = MAX - prefix.length;
  const words = body.split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxBody) {
      current = next;
      continue;
    }
    if (current) {
      lines.push(`${prefix}${current}`);
    }
    if (word.length > maxBody) {
      for (let i = 0; i < word.length; i += maxBody) {
        lines.push(`${prefix}${word.slice(i, i + maxBody)}`);
      }
      current = '';
    } else {
      current = word;
    }
  }
  if (current) {
    lines.push(`${prefix}${current}`);
  }
  return lines.length ? lines : [`${prefix}${body}`];
}

function processFile(filePath) {
  const original = fs.readFileSync(filePath, 'utf8');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const lines = original.split(/\r?\n/);
  let changed = false;
  const out = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.length <= MAX || !isCommentLine(line)) {
      out.push(line);
      continue;
    }

    const m = line.match(/^(\s*)(\/\/\s?)(.*)$/);
    if (m) {
      const wrapped = wrapSlashLine(m[1], m[3]);
      if (wrapped.join(eol) !== line) {
        changed = true;
        out.push(...wrapped);
        continue;
      }
    }

    const star = line.match(/^(\s*\*)\s?(.*)$/);
    if (star && !line.includes('/**') && !line.includes('*/')) {
      const indent = star[1].replace(/\*$/, '');
      const wrapped = wrapBlockStarLine(indent, star[2]);
      if (wrapped.join(eol) !== line) {
        changed = true;
        out.push(...wrapped);
        continue;
      }
    }

    const oneLineJsdoc = line.match(/^(\s*)\/\*\*\s*(.+?)\s*\*\/\s*$/);
    if (oneLineJsdoc) {
      const indent = oneLineJsdoc[1];
      const wrapped = wrapBlockStarLine(indent, oneLineJsdoc[2]);
      out.push(`${indent}/**`);
      out.push(...wrapped);
      out.push(`${indent} */`);
      changed = true;
      continue;
    }

    out.push(line);
  }

  if (changed) {
    fs.writeFileSync(
      filePath,
      out.join(eol) + (original.endsWith(eol) ? eol : ''),
    );
  }
  return changed;
}

let json;
try {
  json = execSync('npx eslint . -f json', {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
  });
} catch (err) {
  if (!err.stdout) {
    throw err;
  }
  json = err.stdout;
}

function walkSources(dir, found = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = path.relative(root, full);
    if (name === 'node_modules' || name === 'dist' || name === 'release') {
      continue;
    }
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (rel === 'public') {
        continue;
      }
      walkSources(full, found);
      continue;
    }
    if (/\.(ts|js|mjs|cjs)$/.test(name)) {
      found.push(full);
    }
  }
  return found;
}

const report = JSON.parse(json);
const files = new Set(walkSources(root));
for (const file of report) {
  for (const msg of file.messages) {
    if (msg.ruleId === 'max-len') {
      files.add(path.normalize(file.filePath));
    }
  }
}

let fixed = 0;
for (let pass = 0; pass < 8; pass += 1) {
  let passFixed = 0;
  for (const file of files) {
    if (processFile(file)) {
      passFixed += 1;
    }
  }
  fixed += passFixed;
  if (!passFixed) {
    break;
  }
}

console.log(
  `Wrapped comments in ${fixed} pass(es) across ${files.size} file(s).`,
);
