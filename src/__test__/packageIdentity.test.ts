import * as assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type PackageManifest = {
    name: string;
    displayName: string;
    publisher: string;
    version: string;
};

type PackageLock = {
    name: string;
    version: string;
    packages: {
        '': {
            name: string;
            version: string;
        };
    };
};

suite('Package identity', () => {
    const root = resolve(__dirname, '../..');
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as PackageManifest;
    const lock = JSON.parse(readFileSync(resolve(root, 'package-lock.json'), 'utf8')) as PackageLock;

    test('preserves the Marketplace identity and keeps the lockfile synchronized', () => {
        assert.equal(pkg.publisher, 'eliangela');
        assert.equal(pkg.name, 'uniface-sintax-extension');
        assert.equal(pkg.displayName, 'Uniface ProcScript Tools');

        assert.equal(lock.name, pkg.name);
        assert.equal(lock.version, pkg.version);
        assert.equal(lock.packages[''].name, pkg.name);
        assert.equal(lock.packages[''].version, pkg.version);
    });
});
