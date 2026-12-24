import * as assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type PackageManifest = {
    name: string;
    displayName: string;
    icon: string;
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

    test('uses a Marketplace-compatible PNG icon', () => {
        const icon = readFileSync(resolve(root, pkg.icon));
        assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        assert.equal(icon.subarray(12, 16).toString('ascii'), 'IHDR');
        const width = icon.readUInt32BE(16);
        const height = icon.readUInt32BE(20);
        assert.ok(width >= 128 && width <= 1024, `Marketplace icon width: ${width}`);
        assert.ok(height >= 128 && height <= 1024, `Marketplace icon height: ${height}`);
    });
});
