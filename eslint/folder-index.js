// Снаружи папки с index.ts импорт идёт в папку, не в файл внутри.
import fs from 'node:fs';
import path from 'node:path';

const extensions = ['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs'];

const indexFile = 'index.ts';

/** @type {Map<string, boolean>} */
const indexCache = new Map();

/**
 * @param {string} dir
 */
function hasIndex(dir) {
  const cached = indexCache.get(dir);
  if (cached !== undefined) {
    return cached;
  }
  const found = fs.existsSync(path.join(dir, indexFile));
  indexCache.set(dir, found);
  return found;
}

/**
 * @param {string} dir
 * @param {string} file
 */
function contains(dir, file) {
  const rel = path.relative(dir, file);
  if (rel === '') {
    return true;
  }
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * @param {string} fromFile
 * @param {string} specifier
 * @returns {string | null}
 */
function resolveModule(fromFile, specifier) {
  if (!specifier.startsWith('.')) {
    return null;
  }
  const base = path.resolve(path.dirname(fromFile), specifier);
  const ext = path.extname(base);
  if (extensions.includes(ext)) {
    return fs.existsSync(base) ? base : null;
  }
  for (const candidate of extensions) {
    const file = base + candidate;
    if (fs.existsSync(file)) {
      return file;
    }
  }
  const index = path.join(base, indexFile);
  if (fs.existsSync(index)) {
    return index;
  }
  return null;
}

/**
 * @param {string} fromFile
 * @param {string} folder
 */
function toSpecifier(fromFile, folder) {
  let rel = path.relative(path.dirname(fromFile), folder);
  rel = rel.split(path.sep).join('/');
  if (rel === '') {
    return '.';
  }
  if (!rel.startsWith('.')) {
    rel = `./${rel}`;
  }
  return rel;
}

/**
 * Внешняя папка с index.ts, в которой импортёр не лежит.
 * Вход в саму папку через index.ts уже законный: смотрим только родителей.
 * @param {string} importer
 * @param {string} targetFile
 * @returns {string | null}
 */
function outerBarrel(importer, targetFile) {
  let dir = path.dirname(targetFile);
  if (path.basename(targetFile) === indexFile) {
    dir = path.dirname(dir);
  }
  let found = null;
  const root = path.parse(dir).root;
  while (dir !== root) {
    if (contains(dir, importer)) {
      break;
    }
    if (hasIndex(dir)) {
      found = dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  return found;
}

/** @type {import('eslint').Rule.RuleModule} */
const viaIndex = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Import a folder with index.ts from outside only through that index.',
    },
    schema: [],
    messages: {
      viaIndex: 'Импорт из «{{index}}»: папка открывается через index.ts.',
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (!filename || filename === '<text>' || filename === '<input>') {
      return {};
    }
    const importer = path.resolve(filename);

    /**
     * @param {import('estree').Literal | null | undefined} source
     */
    function check(source) {
      if (!source || source.type !== 'Literal') {
        return;
      }
      if (typeof source.value !== 'string') {
        return;
      }
      const target = resolveModule(importer, source.value);
      if (!target) {
        return;
      }
      const folder = outerBarrel(importer, target);
      if (!folder) {
        return;
      }
      context.report({
        node: source,
        messageId: 'viaIndex',
        data: { index: toSpecifier(importer, folder) },
      });
    }

    return {
      ImportDeclaration(node) {
        check(node.source);
      },
      ExportAllDeclaration(node) {
        check(node.source);
      },
      ExportNamedDeclaration(node) {
        if (node.source) {
          check(node.source);
        }
      },
      ImportExpression(node) {
        check(node.source);
      },
    };
  },
};

export default viaIndex;
