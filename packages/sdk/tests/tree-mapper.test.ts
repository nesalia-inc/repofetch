import { describe, it, expect } from 'vitest';
import { buildTreeFromFlatList } from '../src/internal/response-mapper.js';
import type { GitHubTreeEntry } from '../src/types.js';

describe('buildTreeFromFlatList', () => {
  it('builds tree from flat list correctly', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'README.md', mode: '100644', type: 'blob', sha: 'abc', url: '' },
      { path: 'src/index.ts', mode: '100644', type: 'blob', sha: 'def', url: '' },
      { path: 'src/utils', mode: '040000', type: 'tree', sha: 'ghi', url: '' },
    ];

    const { tree } = buildTreeFromFlatList(entries, undefined);

    expect(tree).toHaveProperty('README.md');
    expect(tree).toHaveProperty('src');
    expect(tree.src).toHaveProperty('index.ts');
    expect(tree.src).toHaveProperty('utils');
    expect(tree['README.md']).toBe('file');
    expect(tree.src['index.ts']).toBe('file');
    expect(tree.src['utils']).toEqual({});
  });

  it('handles deeply nested paths', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'a/b/c/d/file.ts', mode: '100644', type: 'blob', sha: 'abc', url: '' },
    ];

    const { tree } = buildTreeFromFlatList(entries, undefined);

    expect(tree.a.b.c.d['file.ts']).toBe('file');
  });

  it('returns empty object for empty input', () => {
    const { tree } = buildTreeFromFlatList([], undefined);
    expect(tree).toEqual({});
  });

  it('handles single file at root', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'index.ts', mode: '100644', type: 'blob', sha: 'sha1', url: '' },
    ];

    const { tree } = buildTreeFromFlatList(entries, undefined);

    expect(tree['index.ts']).toBe('file');
    expect(Object.keys(tree)).toHaveLength(1);
  });

  it('handles mixed files and directories at same level', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'file.txt', mode: '100644', type: 'blob', sha: 'sha1', url: '' },
      { path: 'subdir', mode: '040000', type: 'tree', sha: 'sha2', url: '' },
      { path: 'another.txt', mode: '100644', type: 'blob', sha: 'sha3', url: '' },
    ];

    const { tree } = buildTreeFromFlatList(entries, undefined);

    expect(tree['file.txt']).toBe('file');
    expect(tree['subdir']).toEqual({});
    expect(tree['another.txt']).toBe('file');
  });

  it('handles deeply nested directories', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'src/components/button/index.ts', mode: '100644', type: 'blob', sha: 'abc', url: '' },
      { path: 'src/components/button/styles.css', mode: '100644', type: 'blob', sha: 'def', url: '' },
      { path: 'src/components/input/index.ts', mode: '100644', type: 'blob', sha: 'ghi', url: '' },
    ];

    const { tree } = buildTreeFromFlatList(entries, undefined);

    expect(tree.src.components.button['index.ts']).toBe('file');
    expect(tree.src.components.button['styles.css']).toBe('file');
    expect(tree.src.components.input['index.ts']).toBe('file');
  });

  it('applies maxDepth to limit tree depth', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'a/b/c/file.ts', mode: '100644', type: 'blob', sha: 'abc', url: '' },
    ];

    // maxDepth 0: root's immediate children become 'file'
    const { tree: treeDepth0 } = buildTreeFromFlatList(entries, 0);
    expect(treeDepth0['a']).toBe('file');

    // maxDepth 1: depth 0 nodes stay as nodes, depth 1+ become 'file'
    const { tree: treeDepth1 } = buildTreeFromFlatList(entries, 1);
    expect(treeDepth1['a']).toEqual({ b: 'file' }); // 'a' kept as node, 'b' truncated to 'file'

    // maxDepth 2: depth 0-1 nodes stay as nodes, depth 2+ become 'file'
    const { tree: treeDepth2 } = buildTreeFromFlatList(entries, 2);
    expect(treeDepth2['a']).toEqual({ b: { c: 'file' } }); // 'a' and 'b' kept, 'c' truncated

    // maxDepth 3: full depth preserved
    const { tree: treeDepth3 } = buildTreeFromFlatList(entries, 3);
    expect(treeDepth3['a']['b']['c']['file.ts']).toBe('file');
  });

  it('returns truncated: false for normal builds without maxDepth', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'file.ts', mode: '100644', type: 'blob', sha: 'abc', url: '' },
    ];

    const { truncated } = buildTreeFromFlatList(entries, undefined);
    expect(truncated).toBe(false);
  });

  it('returns truncated: false even with maxDepth specified', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'a/b/file.ts', mode: '100644', type: 'blob', sha: 'abc', url: '' },
    ];

    const { truncated } = buildTreeFromFlatList(entries, 1);
    expect(truncated).toBe(false);
  });

  it('handles multiple files in same directory', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'pkg/index.ts', mode: '100644', type: 'blob', sha: 'sha1', url: '' },
      { path: 'pkg/package.json', mode: '100644', type: 'blob', sha: 'sha2', url: '' },
      { path: 'pkg/tsconfig.json', mode: '100644', type: 'blob', sha: 'sha3', url: '' },
      { path: 'pkg/README.md', mode: '100644', type: 'blob', sha: 'sha4', url: '' },
    ];

    const { tree } = buildTreeFromFlatList(entries, undefined);

    expect(tree.pkg).toHaveProperty('index.ts');
    expect(tree.pkg).toHaveProperty('package.json');
    expect(tree.pkg).toHaveProperty('tsconfig.json');
    expect(tree.pkg).toHaveProperty('README.md');
  });

  it('handles directory entries without children', () => {
    const entries: GitHubTreeEntry[] = [
      { path: 'empty-dir', mode: '040000', type: 'tree', sha: 'sha1', url: '' },
    ];

    const { tree } = buildTreeFromFlatList(entries, undefined);

    expect(tree['empty-dir']).toEqual({});
  });
});