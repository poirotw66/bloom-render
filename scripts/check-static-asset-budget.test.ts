import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { splitStaticAssets } from './split-static-assets.mjs';
import { checkStaticAssetBudget } from './check-static-asset-budget.mjs';
const folders: string[] = [];
afterEach(() =>
  folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })),
);
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'static-budget-'));
  folders.push(root);
  mkdirSync(path.join(root, 'images'));
  writeFileSync(path.join(root, 'index.html'), Buffer.alloc(100));
  writeFileSync(path.join(root, 'images', 'asset.webp'), Buffer.alloc(200));
  return root;
}
describe('published static asset budget', () => {
  it('counts nested media and fails above the byte limit', () => {
    const root = fixture();
    expect(checkStaticAssetBudget(root, 300)).toEqual({ bytes: 300, files: 2, budgetBytes: 300 });
    expect(() => checkStaticAssetBudget(root, 299)).toThrow('300 > 299');
  });
  it('exports complementary same-path site and material folders without changing the build', () => {
    const root = fixture();
    const dest = root + '-export';
    folders.push(dest);
    mkdirSync(path.join(root, 'images', 'tryon-materials'));
    writeFileSync(path.join(root, 'images', 'tryon-materials', 'pose.png'), Buffer.alloc(500));
    const split = splitStaticAssets(root, dest);
    expect(split.site.bytes).toBe(300);
    expect(split.materials.bytes).toBe(500);
    expect(checkStaticAssetBudget(root)).toEqual(split.full);
    expect(() => splitStaticAssets(root, dest)).toThrow('EEXIST');
    expect(() => splitStaticAssets(root, path.join(root, 'subdir'))).toThrow('outside');
  });
  it('keeps every path and original byte count across the three optional origins', () => {
    const root = fixture();
    const dest = root + '-partitions';
    folders.push(dest);
    mkdirSync(path.join(root, 'images', 'tryon-materials'));
    mkdirSync(path.join(root, 'images', 'scenes'));
    mkdirSync(path.join(root, 'assets'));
    for (const [file, size] of Object.entries({
      'images/tryon-materials/a.png': 300,
      'images/tryon-materials/a.webp': 400,
      'images/scenes/a.jpg': 500,
      'assets/a.wasm': 600,
    }))
      writeFileSync(path.join(root, file), Buffer.alloc(size));
    const split = splitStaticAssets(root, dest, true);
    expect(split.site.bytes).toBe(300);
    expect(split.materials.bytes).toBe(400);
    expect(split.media?.bytes).toBe(1400);
    expect(checkStaticAssetBudget(root)).toEqual(split.full);
  });
  it('rejects symlinks instead of following files outside the deployment', () => {
    const root = fixture();
    symlinkSync(path.join(root, 'index.html'), path.join(root, 'link.html'));
    expect(() => checkStaticAssetBudget(root)).toThrow('symlink');
  });
});
