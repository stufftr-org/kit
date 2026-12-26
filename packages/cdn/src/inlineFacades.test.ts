import { describe, expect, it } from 'vitest';
// @ts-expect-error -- a build script, plain JavaScript
import { facadeExpression, inlineFacades } from '../../../scripts/inlineFacades.mjs';

describe('packed builds without facades (#936)', () => {
  it('writes what a facade does: its files, its module’s start, its exports', () => {
    expect(
      facadeExpression(
        'import"./a.js";export{x as One}from"./b.js";import{n as e,t}from"./b.js";e();export{t as two};\n//# sourceMappingURL=f.js.map'
      )
    ).toBe(
      'Promise.all([import("./a.js"),import("./b.js")]).then(m=>((0,m[1].n)(),{get One(){return m[1].x},get two(){return m[1].t}}))'
    );
    expect(facadeExpression('import{c as e}from"./a.js";await e();')).toBe(
      'Promise.all([import("./a.js")]).then(async m=>(await (0,m[0].c)(),{}))'
    );
  });

  it('leaves a file with code of its own', () => {
    expect(facadeExpression('import{n as e}from"./a.js";var t=e(1);export{t};')).toBeUndefined();
    expect(facadeExpression('import{n as e}from"./a.js";e(1);')).toBeUndefined();
    expect(facadeExpression('export{t};')).toBeUndefined();
  });

  it('puts it where the file was imported, and keeps a file still named elsewhere', () => {
    const facade = (fileName: string) => ({
      type: 'chunk',
      fileName: `chunks/${fileName}`,
      isDynamicEntry: true,
      isEntry: false,
      code: 'import{e}from"./a.js";e();',
    });
    const entry = {
      type: 'chunk',
      fileName: 'base.js',
      isEntry: true,
      code: 'const f=()=>import(`./chunks/one.js`);new Worker("./chunks/two.js")',
    };
    const bundle: Record<string, unknown> = {
      'base.js': entry,
      'chunks/one.js': facade('one.js'),
      'chunks/two.js': facade('two.js'),
    };
    inlineFacades().generateBundle.handler({}, bundle as never);
    expect(Object.keys(bundle)).toEqual(['base.js', 'chunks/two.js']);
    expect(entry.code).toBe(
      'const f=()=>Promise.all([import("./chunks/a.js")]).then(m=>((0,m[0].e)(),{}));new Worker("./chunks/two.js")'
    );
  });
});
