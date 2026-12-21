import * as assert from 'node:assert';
import {
    createCodeScannerState,
    getCodeOutsideStringsAndComments,
    getCodeOutsideStringsAndCommentsLines,
    getCommentOutsideStrings,
    getCommentOutsideStringsLines,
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
});

suite('ProcCodeScanner comments', () => {
    test('returns null when the line has no comment', () => {
        assert.strictEqual(getCommentOutsideStrings('struct vStc'), null);
    });

    test('returns the comment text after a declaration without the leading semicolon', () => {
        assert.strictEqual(getCommentOutsideStrings('struct vStc ;@type TPessoa'), '@type TPessoa');
    });

    test('returns the comment text of a fully commented line', () => {
        assert.strictEqual(getCommentOutsideStrings(';@type T {'), '@type T {');
    });

    test('ignores semicolons inside strings', () => {
        assert.strictEqual(getCommentOutsideStrings('vText = "a;b"'), null);
        assert.strictEqual(getCommentOutsideStrings("vText = 'a;b' ; real"), ' real');
    });

    test('ignores semicolons inside escaped string content', () => {
        assert.strictEqual(getCommentOutsideStrings('vText = "a%%";b" ;tail'), 'tail');
    });

    test('detects comments inside interpolation code', () => {
        assert.strictEqual(getCommentOutsideStrings('vText = "%%$vVal ;note'), 'note');
    });

    test('ignores semicolons inside strings within interpolation', () => {
        assert.strictEqual(getCommentOutsideStrings('vText = "%%$concat(";") %%%" ;tail'), 'tail');
    });

    test('returns null for blockdata lines', () => {
        const state = { ...createCodeScannerState(), blockdataDelimiter: '+' };

        assert.strictEqual(getCommentOutsideStrings('text ;not a comment', state), null);
        assert.strictEqual(getCommentOutsideStrings('dsTexto: blockdata + ;x'), null);
    });

    test('reports the comment start index in the scan result', () => {
        assert.strictEqual(getCodeOutsideStringsAndComments('a = 1 ; c').commentStart, 6);
        assert.strictEqual(getCodeOutsideStringsAndComments('a = 1').commentStart, null);
    });

    test('propagates scanner state across lines', () => {
        const lines = [
            'vText = "first %\\',
            'still; string" ;after continuation',
            'dsTexto: blockdata +',
            ';inside blockdata',
            '+',
            'struct vStc ;@type TPessoa',
        ];

        assert.deepStrictEqual(getCommentOutsideStringsLines(lines), [
            null,
            'after continuation',
            null,
            null,
            null,
            '@type TPessoa',
        ]);
    });
});
