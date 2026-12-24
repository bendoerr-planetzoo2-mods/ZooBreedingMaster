// BEAST=<a BEAST checkout> for the tests that run BEAST's own code. Unset, they skip, unless CI is set or
// BEAST_REQUIRED=1: then a missing BEAST fails. A BEAST that isn't a checkout always fails.
import { existsSync } from 'node:fs';
import path from 'node:path';

export const beastRequired = () => !!process.env.CI || process.env.BEAST_REQUIRED === '1';

// files: the paths in the checkout the test reads. skipLine: the test's skip text. fallback: a checkout to use when
// BEAST is unset. Use as test(name, { skip: b.skip }, () => { assert.ok(b.ok, b.why); ... }).
export function beast(files, skipLine, fallback) {
    const set = process.env.BEAST ? process.env.BEAST.replace(/[/\\]$/, '') : undefined;
    const root = set ?? fallback;
    const ok = !!root && files.every(f => existsSync(path.join(root, ...f.split('/'))));
    const required = beastRequired();
    let why = '';
    if (!ok) {
        if (set) why = `BEAST=${set} is not a BEAST checkout (no ${files.join(', ')})`;
        else if (root) why = `no BEAST checkout at ${root} (no ${files.join(', ')})${required ? ', and CI or BEAST_REQUIRED=1 needs one: set BEAST' : ''}`;
        else why = 'BEAST not set (CI or BEAST_REQUIRED=1 needs a BEAST checkout)';
    }
    return { root, ok, skip: !ok && !set && !required && skipLine, why };
}
