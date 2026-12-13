import { tokenize, type Token } from '../lexer.ts';
import type { ExtractedFile, ExtractorFamily } from '../types.ts';
import { extractCSharp } from './csharp.ts';
import { extractGo } from './go.ts';
import { extractJava } from './java.ts';
import { extractPython } from './python.ts';
import { extractRust } from './rust.ts';
import { extractTypeScript } from './typescript.ts';

export interface ExtractionOutput {
  extracted: ExtractedFile;
  tokens: Token[];
}

export function extractFile(path: string, content: string, lang: string, family: ExtractorFamily): ExtractionOutput {
  if (family === 'none') {
    return {
      extracted: { path, family, lang, symbols: [], imports: [] },
      tokens: [],
    };
  }

  const lines = content.split(/\r?\n/);
  const tokens = tokenize(content, family);

  let namespace: string | undefined;
  let symbols = [] as ExtractedFile['symbols'];
  let imports = [] as ExtractedFile['imports'];

  switch (family) {
    case 'csharp': {
      const r = extractCSharp(path, tokens, lines);
      namespace = r.namespace;
      symbols = r.symbols;
      imports = r.imports;
      break;
    }
    case 'typescript': {
      const r = extractTypeScript(path, tokens, lines);
      symbols = r.symbols;
      imports = r.imports;
      break;
    }
    case 'java': {
      const r = extractJava(path, tokens, lines);
      namespace = r.namespace;
      symbols = r.symbols;
      imports = r.imports;
      break;
    }
    case 'python': {
      const r = extractPython(path, tokens, lines);
      symbols = r.symbols;
      imports = r.imports;
      break;
    }
    case 'rust': {
      const r = extractRust(path, tokens, lines);
      symbols = r.symbols;
      imports = r.imports;
      break;
    }
    case 'go': {
      const r = extractGo(path, tokens, lines);
      namespace = r.namespace;
      symbols = r.symbols;
      imports = r.imports;
      break;
    }
  }

  return {
    extracted: { path, family, lang, namespace, symbols, imports },
    tokens,
  };
}
