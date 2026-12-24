import * as assert from 'node:assert';
import { getLogicalProcCodeLines, getPhysicalPosition, getPhysicalRange } from '../logicalProcCode';

suite('LogicalProcCode', () => {
    test('does not split a closed string at a marker before the real continuation', () => {
        const lines = ['message "a %\\ ; b" %\\', ' + value'];
        const logical = getLogicalProcCodeLines(lines);
        assert.strictEqual(logical.length, 1);
        assert.strictEqual(logical[0].text, 'message "a %\\ ; b"  + value');
    });

    test('joins split tokens and maps physical offsets through CRLF and comments', () => {
        const lines = [
            'jsonTo%\\ ; statement\r',
            'Struct vStc%\\\r',
            'Teste, vJson\r',
            'message vStcTeste',
        ];
        const logical = getLogicalProcCodeLines(lines);
        assert.strictEqual(logical.length, 2);
        assert.strictEqual(logical[0].code, 'jsonToStruct vStcTeste, vJson');
        assert.deepStrictEqual(getPhysicalPosition(logical[0], 13), { line: 1, start: 7 });
        assert.deepStrictEqual(getPhysicalPosition(logical[0], 17), { line: 2, start: 0 });
        assert.deepStrictEqual(getPhysicalRange(logical[0], 13, 22), {
            start: { line: 1, start: 7 },
            end: { line: 2, start: 5 },
        });
        assert.deepStrictEqual(getPhysicalPosition(logical[1], 8), { line: 3, start: 8 });
    });

    test('keeps continued comment content and blockdata out of executable code', () => {
        const logical = getLogicalProcCodeLines([
            '; comment %\\',
            'goto wrong',
            'blockdata #',
            'goto wrong %\\',
            '#',
            'goto actual',
        ]);
        assert.ok(logical.slice(0, 4).every((line) => line.code.trim() === ''));
        assert.strictEqual(logical[4].code, 'goto actual');
    });
});
