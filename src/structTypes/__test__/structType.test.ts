import * as assert from 'node:assert';
import { StructTypeRegistry } from '../structType';

suite('StructTypeRegistry', () => {
    test('should keep the first type when adding a duplicated name', () => {
        const registry = new StructTypeRegistry();

        registry.add({ name: 'TDup', members: [], line: 0 });
        registry.add({ name: 'tdup', members: [], line: 5 });

        assert.strictEqual(registry.get('TDUP')?.line, 0);
        assert.strictEqual(registry.getAll().length, 1);
    });
});
