import * as assert from 'node:assert';
import {
    getCodeOutsideStringsAndCommentsLines,
    isBlockdataLine,
} from '../procCodeScanner';

suite('ProcCodeScanner blockdata', () => {
    test('masks blockdata content until its matching delimiter', () => {
        const lines = [
            'dsTexto: blockdata +',
            'entry ignored',
            'end',
            '    +',
            'value = undeclaredValue',
        ];

        const codeLines = getCodeOutsideStringsAndCommentsLines(lines);

        assert.strictEqual(codeLines[0], 'dsTexto: '.padEnd(lines[0].length));
        assert.ok(codeLines.slice(1, 4).every((line) => line.trim() === ''));
        assert.strictEqual(codeLines[4], 'value = undeclaredValue');
        assert.strictEqual(isBlockdataLine(lines, 1), true);
        assert.strictEqual(isBlockdataLine(lines, 3), true);
        assert.strictEqual(isBlockdataLine(lines, 4), false);
    });

    test('keeps masking content when blockdata has no closing delimiter', () => {
        const lines = ['dsTexto: blockdata @', 'any text', 'entry ignored'];
        const codeLines = getCodeOutsideStringsAndCommentsLines(lines);

        assert.strictEqual(codeLines[0], 'dsTexto: '.padEnd(lines[0].length));
        assert.ok(codeLines.slice(1).every((line) => line.trim() === ''));
    });

    test('does not treat identifiers beginning with blockdata as blockdata', () => {
        const lines = ['blockdataValue = 1', 'blockdataEntry = 2', 'entry validEntry', 'end'];

        const codeLines = getCodeOutsideStringsAndCommentsLines(lines);

        assert.deepStrictEqual(codeLines, lines);
        assert.strictEqual(isBlockdataLine(lines, 0), false);
        assert.strictEqual(isBlockdataLine(lines, 1), false);
    });
    test('masks multi-line comments and resumes after the last continued physical line', () => {
        const lines = ['; comment %\\\r', 'if (x) %\\\r', 'end\r', 'actual = value'];
        const code = getCodeOutsideStringsAndCommentsLines(lines);
        assert.ok(code.slice(0, 3).every((line) => line.trim() === ''));
        assert.strictEqual(code[3], lines[3]);
        assert.deepStrictEqual(code.map((line) => line.length), lines.map((line) => line.length));
    });

    test('does not carry a comment placed after the continuation marker', () => {
        const lines = ['jsonToStruct %\\ ; target', 'vStc, source'];
        const code = getCodeOutsideStringsAndCommentsLines(lines);
        assert.strictEqual(code[1], lines[1]);
    });
});
