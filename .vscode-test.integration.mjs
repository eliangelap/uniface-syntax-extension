import { globSync } from 'node:fs';
import { defineConfig } from '@vscode/test-cli';
import config from './.vscode-test.mjs';
import unit from './.vscode-test.unit.cjs';

export default defineConfig({
    ...config,
    files: globSync(config.files, { exclude: unit.spec }),
});
