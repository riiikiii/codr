import type { ExtractorFamily } from './types.ts';

export interface LanguageInfo {
  /** highlight.js language name */
  lang: string;
  /** Symbol extractor family */
  family: ExtractorFamily;
  /** Human-readable display label */
  label: string;
}

const EXT_MAP: Record<string, LanguageInfo> = {
  // C# / .NET
  '.cs': { lang: 'csharp', family: 'csharp', label: 'C#' },
  '.csx': { lang: 'csharp', family: 'csharp', label: 'C#' },
  '.csproj': { lang: 'xml', family: 'none', label: 'MSBuild' },
  '.sln': { lang: 'plaintext', family: 'none', label: 'Solution' },
  '.props': { lang: 'xml', family: 'none', label: 'MSBuild' },
  '.targets': { lang: 'xml', family: 'none', label: 'MSBuild' },
  '.razor': { lang: 'xml', family: 'none', label: 'Razor' },
  '.fs': { lang: 'fsharp', family: 'none', label: 'F#' },

  // TypeScript / JavaScript
  '.ts': { lang: 'typescript', family: 'typescript', label: 'TypeScript' },
  '.tsx': { lang: 'typescript', family: 'typescript', label: 'TSX' },
  '.mts': { lang: 'typescript', family: 'typescript', label: 'TypeScript' },
  '.cts': { lang: 'typescript', family: 'typescript', label: 'TypeScript' },
  '.js': { lang: 'javascript', family: 'typescript', label: 'JavaScript' },
  '.jsx': { lang: 'javascript', family: 'typescript', label: 'JSX' },
  '.mjs': { lang: 'javascript', family: 'typescript', label: 'JavaScript' },
  '.cjs': { lang: 'javascript', family: 'typescript', label: 'JavaScript' },

  // Java / JVM
  '.java': { lang: 'java', family: 'java', label: 'Java' },
  '.kt': { lang: 'kotlin', family: 'none', label: 'Kotlin' },
  '.kts': { lang: 'kotlin', family: 'none', label: 'Kotlin' },
  '.gradle': { lang: 'groovy', family: 'none', label: 'Gradle' },

  // Python
  '.py': { lang: 'python', family: 'python', label: 'Python' },
  '.pyi': { lang: 'python', family: 'python', label: 'Python' },
  '.pyw': { lang: 'python', family: 'python', label: 'Python' },

  // Rust
  '.rs': { lang: 'rust', family: 'rust', label: 'Rust' },

  // Go
  '.go': { lang: 'go', family: 'go', label: 'Go' },

  // Web & Styles
  '.html': { lang: 'xml', family: 'none', label: 'HTML' },
  '.htm': { lang: 'xml', family: 'none', label: 'HTML' },
  '.xml': { lang: 'xml', family: 'none', label: 'XML' },
  '.svg': { lang: 'xml', family: 'none', label: 'SVG' },
  '.css': { lang: 'css', family: 'none', label: 'CSS' },
  '.scss': { lang: 'scss', family: 'none', label: 'SCSS' },
  '.less': { lang: 'less', family: 'none', label: 'Less' },

  // Data & Config
  '.json': { lang: 'json', family: 'none', label: 'JSON' },
  '.jsonc': { lang: 'json', family: 'none', label: 'JSON' },
  '.yaml': { lang: 'yaml', family: 'none', label: 'YAML' },
  '.yml': { lang: 'yaml', family: 'none', label: 'YAML' },
  '.toml': { lang: 'ini', family: 'none', label: 'TOML' },
  '.ini': { lang: 'ini', family: 'none', label: 'INI' },
  '.env': { lang: 'ini', family: 'none', label: 'Env' },
  '.md': { lang: 'markdown', family: 'none', label: 'Markdown' },
  '.mdx': { lang: 'markdown', family: 'none', label: 'MDX' },
  '.sql': { lang: 'sql', family: 'none', label: 'SQL' },
  '.graphql': { lang: 'graphql', family: 'none', label: 'GraphQL' },
  '.gql': { lang: 'graphql', family: 'none', label: 'GraphQL' },
  '.proto': { lang: 'protobuf', family: 'none', label: 'Protobuf' },

  // Shell & Systems
  '.sh': { lang: 'bash', family: 'none', label: 'Shell' },
  '.bash': { lang: 'bash', family: 'none', label: 'Bash' },
  '.zsh': { lang: 'bash', family: 'none', label: 'Zsh' },
  '.ps1': { lang: 'powershell', family: 'none', label: 'PowerShell' },
  '.psm1': { lang: 'powershell', family: 'none', label: 'PowerShell' },
  '.bat': { lang: 'dos', family: 'none', label: 'Batch' },
  '.cmd': { lang: 'dos', family: 'none', label: 'Batch' },
  '.c': { lang: 'c', family: 'none', label: 'C' },
  '.h': { lang: 'c', family: 'none', label: 'C Header' },
  '.cpp': { lang: 'cpp', family: 'none', label: 'C++' },
  '.hpp': { lang: 'cpp', family: 'none', label: 'C++ Header' },
  '.cc': { lang: 'cpp', family: 'none', label: 'C++' },
  '.swift': { lang: 'swift', family: 'none', label: 'Swift' },
  '.rb': { lang: 'ruby', family: 'none', label: 'Ruby' },
  '.php': { lang: 'php', family: 'none', label: 'PHP' },
  '.dockerfile': { lang: 'dockerfile', family: 'none', label: 'Dockerfile' },
  '.txt': { lang: 'plaintext', family: 'none', label: 'Text' },
};

const FILENAME_MAP: Record<string, LanguageInfo> = {
  dockerfile: { lang: 'dockerfile', family: 'none', label: 'Dockerfile' },
  makefile: { lang: 'makefile', family: 'none', label: 'Makefile' },
  'go.mod': { lang: 'plaintext', family: 'none', label: 'Go Mod' },
  'go.sum': { lang: 'plaintext', family: 'none', label: 'Go Sum' },
  'cargo.toml': { lang: 'ini', family: 'none', label: 'TOML' },
  'package.json': { lang: 'json', family: 'none', label: 'JSON' },
  '.gitignore': { lang: 'plaintext', family: 'none', label: 'Gitignore' },
  '.editorconfig': { lang: 'ini', family: 'none', label: 'EditorConfig' },
};

export function detectLanguage(path: string): LanguageInfo {
  const base = path.split('/').pop()?.toLowerCase() ?? '';
  if (FILENAME_MAP[base]) return FILENAME_MAP[base];
  const dot = base.lastIndexOf('.');
  if (dot >= 0) {
    const ext = base.slice(dot);
    if (EXT_MAP[ext]) return EXT_MAP[ext];
  }
  return { lang: 'plaintext', family: 'none', label: 'Text' };
}

export const DEFAULT_IGNORE_DIRS = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  'bin',
  'obj',
  'target',
  'dist',
  'dist-bundles',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '__pycache__',
  '.venv',
  'venv',
  '.tox',
  '.pytest_cache',
  '.mypy_cache',
  '.idea',
  '.vs',
  '.vscode',
  '.gradle',
  'coverage',
  '.cache',
  'vendor',
  'packages',
]);

export const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tiff', '.psd',
  '.pdf', '.zip', '.tar', '.gz', '.tgz', '.7z', '.rar', '.bz2', '.xz', '.codr',
  '.exe', '.dll', '.so', '.dylib', '.pdb', '.obj', '.o', '.a', '.lib', '.class', '.jar', '.war', '.nupkg', '.wasm',
  '.mp3', '.mp4', '.mov', '.avi', '.mkv', '.wav', '.ogg', '.flac',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.sqlite', '.db', '.mdb', '.parquet', '.bin', '.dat', '.pyc', '.pyo',
]);

export const IGNORED_FILENAMES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'cargo.lock',
  'poetry.lock',
  'composer.lock',
  'gemfile.lock',
  'tsconfig.tsbuildinfo',
]);

export function isBinaryPath(path: string): boolean {
  const base = path.split('/').pop()?.toLowerCase() ?? '';
  if (IGNORED_FILENAMES.has(base)) return true;
  if (base.endsWith('.min.js') || base.endsWith('.min.css') || base.endsWith('.map')) return true;
  const dot = base.lastIndexOf('.');
  if (dot >= 0 && BINARY_EXTENSIONS.has(base.slice(dot))) return true;
  return false;
}

export function looksBinaryBuffer(buf: Uint8Array): boolean {
  const limit = Math.min(buf.length, 8192);
  let suspicious = 0;
  for (let i = 0; i < limit; i++) {
    const b = buf[i];
    if (b === 0) return true;
    if (b < 7 || (b > 14 && b < 32 && b !== 27)) suspicious++;
  }
  return limit > 0 && suspicious / limit > 0.15;
}

/** Language keywords & built-in primitives never linked as user symbols. */
export const COMMON_KEYWORDS = new Set([
  // General control flow & modifiers
  'if', 'else', 'elif', 'for', 'foreach', 'while', 'do', 'switch', 'case', 'default', 'match',
  'break', 'continue', 'return', 'yield', 'throw', 'throws', 'try', 'catch', 'finally', 'except', 'raise', 'with',
  'class', 'interface', 'struct', 'enum', 'trait', 'impl', 'type', 'record', 'delegate', 'union', 'object',
  'function', 'func', 'fn', 'def', 'async', 'await', 'lambda', 'go', 'defer', 'select', 'chan', 'range', 'fallthrough',
  'public', 'private', 'protected', 'internal', 'static', 'readonly', 'const', 'let', 'var', 'val', 'mut', 'ref', 'out', 'in',
  'virtual', 'override', 'abstract', 'sealed', 'partial', 'extern', 'unsafe', 'volatile', 'transient', 'synchronized', 'final', 'native', 'strictfp',
  'new', 'delete', 'typeof', 'instanceof', 'sizeof', 'nameof', 'is', 'as', 'not', 'and', 'or', 'pass', 'del', 'global', 'nonlocal', 'assert',
  'import', 'export', 'from', 'using', 'namespace', 'package', 'module', 'mod', 'use', 'pub', 'crate', 'super', 'self', 'Self',
  'extends', 'implements', 'where', 'get', 'set', 'init', 'add', 'remove', 'value', 'event', 'operator', 'implicit', 'explicit', 'params', 'checked', 'unchecked', 'fixed', 'lock', 'stackalloc',
  'this', 'true', 'false', 'null', 'nil', 'None', 'True', 'False', 'undefined', 'NaN', 'Infinity', 'void', 'never', 'unknown', 'any',
  'keyof', 'infer', 'declare', 'satisfies', 'debugger', 'move', 'dyn', 'loop', 'macro_rules',

  // Primitive & ultra-common built-in types/methods
  'string', 'String', 'str', 'number', 'Number', 'boolean', 'Boolean', 'bool', 'symbol', 'bigint',
  'int', 'uint', 'byte', 'sbyte', 'short', 'ushort', 'long', 'ulong', 'float', 'double', 'decimal', 'char', 'rune', 'nint', 'nuint', 'uintptr',
  'i8', 'i16', 'i32', 'i64', 'i128', 'isize', 'u8', 'u16', 'u32', 'u64', 'u128', 'usize', 'f32', 'f64',
  'int8', 'int16', 'int32', 'int64', 'uint8', 'uint16', 'uint32', 'uint64', 'float32', 'float64', 'complex64', 'complex128', 'error',
  'Object', 'Integer', 'Long', 'Double', 'Float', 'Short', 'Byte', 'Character', 'Void',
  'console', 'log', 'print', 'println', 'printf', 'fmt', 'len', 'cap', 'make', 'append', 'copy', 'close', 'panic', 'recover',
  'toString', 'valueOf', 'equals', 'hashCode', 'clone', 'constructor', 'prototype', 'length', 'size', 'count', 'push', 'pop', 'map', 'filter', 'reduce', 'forEach', 'find', 'includes', 'slice', 'split', 'join', 'trim', 'replace', 'startsWith', 'endsWith', 'indexOf', 'keys', 'values', 'entries',
  '__init__', '__str__', '__repr__', '__len__', '__eq__', '__hash__', '__enter__', '__exit__', '__name__', '__main__',
]);
