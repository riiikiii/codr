import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractFile } from './extractors/index.ts';
import { indexProject } from './indexProject.ts';
import { tokenize } from './lexer.ts';
import { resolveProjectLinks } from './resolver.ts';

describe('lexer', () => {
  it('ignores comments and handles C# verbatim strings without corrupting tokens', () => {
    const src = `// class FakeComment
var p = @"C:\\foo\\bar\\";
public class RealClass {}`;
    const idents = tokenize(src, 'csharp')
      .filter((t) => t.kind === 'ident')
      .map((t) => t.text);
    expect(idents).toContain('RealClass');
    expect(idents).not.toContain('FakeComment');
  });

  it('handles Rust lifetimes without confusing them for char literals', () => {
    const src = `pub struct View<'a> { pub data: &'a str }\nfn make<'a>(s: &'a str) -> View<'a> { View { data: s } }`;
    const toks = tokenize(src, 'rust').filter((t) => t.kind === 'ident').map((t) => t.text);
    expect(toks).toContain('View');
    expect(toks).toContain('make');
    expect(toks).toContain('data');
  });

  it('tokenizes identifiers inside TypeScript template literal expressions', () => {
    const src = 'const msg = `Total: ${OrderService.format(x)}`;';
    const idents = tokenize(src, 'typescript')
      .filter((t) => t.kind === 'ident')
      .map((t) => t.text);
    expect(idents).toContain('OrderService');
    expect(idents).toContain('format');
  });
});

describe('multi-language indexing on sample-project', () => {
  const bundle = indexProject(resolve('sample-project'));

  const findLinkTarget = (filePath: string, tokenText: string) => {
    const file = bundle.files.find((f) => f.path === filePath);
    expect(file, `Expected file ${filePath}`).toBeDefined();
    const lines = file!.content.split(/\r?\n/);
    for (const [line, col, len, target] of file!.links) {
      const slice = lines[line - 1]?.slice(col, col + len);
      if (slice === tokenText) return target;
    }
    return undefined;
  };

  it('indexes all 6 languages and extracts expected classes/interfaces/structs/traits/methods', () => {
    const names = new Set(bundle.symbols.map((s) => `${s.kind}:${s.name}`));
    expect(names.has('class:OrderService')).toBe(true);
    expect(names.has('interface:IOrderRepository')).toBe(true);
    expect(names.has('enum:OrderStatus')).toBe(true);
    expect(names.has('method:CalculateTotal')).toBe(true);
    expect(names.has('class:OrderController')).toBe(true);
    expect(names.has('interface:OrderSummary')).toBe(true);
    expect(names.has('class:UserService')).toBe(true);
    expect(names.has('class:BillingProcessor')).toBe(true);
    expect(names.has('function:format_invoice')).toBe(true);
    expect(names.has('struct:QueryEngine')).toBe(true);
    expect(names.has('trait:Executor')).toBe(true);
    expect(names.has('struct:Task')).toBe(true);
    expect(names.has('method:Complete')).toBe(true);
  });

  it('links C# classes, interfaces, and methods across files via using namespaces', () => {
    const repoTarget = findLinkTarget('csharp/Services/OrderService.cs', 'IOrderRepository');
    expect(typeof repoTarget).toBe('number');
    expect(bundle.symbols[repoTarget as number].file).toBe('csharp/Repositories/IOrderRepository.cs');

    const orderTarget = findLinkTarget('csharp/Services/OrderService.cs', 'Order');
    expect(typeof orderTarget).toBe('number');
    expect(bundle.symbols[orderTarget as number].file).toBe('csharp/Models/Order.cs');

    const methodTarget = findLinkTarget('csharp/Services/OrderService.cs', 'CalculateTotal');
    expect(typeof methodTarget).toBe('number');
    expect(bundle.symbols[methodTarget as number].file).toBe('csharp/Models/Order.cs');
  });

  it('links TypeScript imports, classes, interfaces, and methods across files', () => {
    const importTarget = findLinkTarget('typescript/OrderController.ts', './store');
    expect(importTarget).toBe('typescript/store.ts');

    const storeTarget = findLinkTarget('typescript/OrderController.ts', 'OrderStore');
    expect(typeof storeTarget).toBe('number');
    expect(bundle.symbols[storeTarget as number].file).toBe('typescript/store.ts');

    const typeTarget = findLinkTarget('typescript/OrderController.ts', 'OrderSummary');
    expect(typeof typeTarget).toBe('number');
    expect(bundle.symbols[typeTarget as number].file).toBe('typescript/types.ts');
  });

  it('links Java classes across packages via explicit imports', () => {
    const userTarget = findLinkTarget('java/com/acme/service/UserService.java', 'User');
    expect(typeof userTarget).toBe('number');
    expect(bundle.symbols[userTarget as number].file).toBe('java/com/acme/model/User.java');
  });

  it('links Python relative imports and imported classes', () => {
    const modTarget = findLinkTarget('python/processor.py', '.models');
    expect(modTarget).toBe('python/models.py');

    const clsTarget = findLinkTarget('python/processor.py', 'Invoice');
    expect(typeof clsTarget).toBe('number');
    expect(bundle.symbols[clsTarget as number].file).toBe('python/models.py');
  });

  it('links Rust mod declarations, structs, and impl methods', () => {
    const modTarget = findLinkTarget('rust/lib.rs', 'engine');
    expect(modTarget).toBe('rust/engine.rs');

    const structTarget = findLinkTarget('rust/lib.rs', 'QueryEngine');
    expect(typeof structTarget).toBe('number');
    expect(bundle.symbols[structTarget as number].file).toBe('rust/engine.rs');
  });

  it('links Go package imports, structs, and receiver methods', () => {
    const pkgTarget = findLinkTarget('go/worker/runner.go', 'sample/go/models');
    expect(pkgTarget).toBe('go/models/task.go');

    const taskTarget = findLinkTarget('go/worker/runner.go', 'Task');
    expect(typeof taskTarget).toBe('number');
    expect(bundle.symbols[taskTarget as number].file).toBe('go/models/task.go');
  });
});

describe('ambiguous symbol disambiguation', () => {
  it('returns multiple ranked candidates when two identical classes are equally distant', () => {
    const a = extractFile('a/Widget.ts', 'export class Widget {}', 'typescript', 'typescript');
    const b = extractFile('b/Widget.ts', 'export class Widget {}', 'typescript', 'typescript');
    const c = extractFile('c/App.ts', 'let w: Widget;', 'typescript', 'typescript');
    const { symbols, linksByFile } = resolveProjectLinks([a, b, c], ['a/Widget.ts', 'b/Widget.ts', 'c/App.ts']);
    const links = linksByFile.get('c/App.ts') ?? [];
    expect(links.length).toBe(1);
    const target = links[0][3];
    expect(Array.isArray(target)).toBe(true);
    expect((target as number[]).map((i) => symbols[i].file).sort()).toEqual(['a/Widget.ts', 'b/Widget.ts']);
  });
});
