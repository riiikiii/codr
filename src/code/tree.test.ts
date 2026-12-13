import { describe, expect, it } from 'vitest';
import { buildFileTree } from './tree.ts';

describe('buildFileTree compact folders', () => {
  it('compacts single-child directory chains like VS Code (com/domain/myapp)', () => {
    const tree = buildFileTree([
      'com/domain/myapp/Main.java',
      'com/domain/myapp/Config.java',
    ]);
    expect(tree).toHaveLength(1);
    expect(tree[0].name).toBe('com/domain/myapp');
    expect(tree[0].path).toBe('com/domain/myapp');
    expect(tree[0].children?.map((c) => c.name)).toEqual(['Config.java', 'Main.java']);
  });

  it('compacts up to a branching directory without collapsing siblings', () => {
    const tree = buildFileTree([
      'java/com/acme/model/User.java',
      'java/com/acme/service/UserService.java',
    ]);
    expect(tree).toHaveLength(1);
    expect(tree[0].name).toBe('java/com/acme');
    expect(tree[0].path).toBe('java/com/acme');
    expect(tree[0].children?.map((c) => c.name)).toEqual(['model', 'service']);
  });

  it('does not compact a directory that contains a file alongside a subfolder', () => {
    const tree = buildFileTree([
      'src/index.ts',
      'src/nested/deep/file.ts',
    ]);
    expect(tree).toHaveLength(1);
    expect(tree[0].name).toBe('src');
    expect(tree[0].children?.[0].name).toBe('nested/deep');
    expect(tree[0].children?.[1].name).toBe('index.ts');
  });
});
