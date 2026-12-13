export type SymbolKind =
  | 'class'
  | 'interface'
  | 'type'
  | 'struct'
  | 'trait'
  | 'enum'
  | 'function'
  | 'method'
  | 'module';

export type ExtractorFamily = 'csharp' | 'typescript' | 'java' | 'python' | 'rust' | 'go' | 'none';

export interface SymbolDef {
  name: string;
  kind: SymbolKind;
  file: string;
  line: number; // 1-based
  col: number; // 0-based
  container?: string;
  signature?: string;
  namespace?: string;
}

/**
 * Compact clickable link tuple inside a file:
 * [line (1-based), startCol (0-based), length, target]
 * target:
 *   number   -> single resolved SymbolDef index in CodrBundle.symbols
 *   number[] -> ranked candidate SymbolDef indices (opens Definition Picker)
 *   string   -> relative posix file path (e.g. import path -> opens file at line 1)
 */
export type CodeLinkTuple = [number, number, number, number | number[] | string];

export interface FileImport {
  /** Raw module/import path or namespace/package specifier. */
  specifier: string;
  /** Optional imported symbol names (localName -> originalName). */
  importedNames?: { local: string; imported: string }[];
  /** True for namespace/package/wildcard imports (e.g. C# `using Foo.Bar;`, Java `import a.b.*;`, TS `import * as x`). */
  isNamespace?: boolean;
  /** Exact location of the clickable import path or module token, if linkable to a file. */
  span?: { line: number; col: number; length: number };
}

export interface ExtractedFile {
  path: string;
  family: ExtractorFamily;
  lang: string;
  namespace?: string;
  symbols: SymbolDef[];
  imports: FileImport[];
}

export interface CodrFile {
  path: string;
  lang: string;
  size: number;
  lines: number;
  md5: string;
  content: string;
  links: CodeLinkTuple[];
}

export interface ProjectStats {
  fileCount: number;
  totalLines: number;
  symbolCount: number;
  languages: Record<string, number>;
}

export interface CodrBundle {
  version: 1;
  id: string;
  name: string;
  generatedAt: string;
  stats: ProjectStats;
  symbols: SymbolDef[];
  files: CodrFile[];
}

export interface ProjectManifestFile {
  path: string;
  lang: string;
  size: number;
  lines: number;
  md5: string;
}

export interface ProjectManifest {
  version: 1;
  id: string;
  name: string;
  generatedAt: string;
  stats: ProjectStats;
  symbols: SymbolDef[];
  files: ProjectManifestFile[];
}

export interface ProjectsIndexEntry {
  id: string;
  name: string;
  generatedAt: string;
  stats: ProjectStats;
}

export interface ProjectsIndex {
  projects: ProjectsIndexEntry[];
}
