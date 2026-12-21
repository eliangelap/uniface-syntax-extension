import * as assert from 'node:assert';
import {
    createCodeScannerState,
    getCodeOutsideStringsAndComments,
    getCodeOutsideStringsAndCommentsLines,
    getCommentOutsideStrings,
    getCommentOutsideStringsLines,
    isBlockdataLine,
    scanProcLineAt,
    scanProcLines,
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

suite('ProcCodeScanner comment continuation', () => {
    test('treats the whole line after a comment ending with a continuation marker as comment', () => {
        const lines = ['    ; exemplo comentado %\\', '    vStc->idade = pStc->nome'];

        assert.deepStrictEqual(getCodeOutsideStringsAndCommentsLines(lines), [
            ' '.repeat(lines[0].length),
            ' '.repeat(lines[1].length),
        ]);
        assert.deepStrictEqual(getCommentOutsideStringsLines(lines), [
            ' exemplo comentado %\\',
            '    vStc->idade = pStc->nome',
        ]);
    });

    test('continues a trailing comment of a code line into the next line', () => {
        const lines = ['x = 1 ; nota %\\', 'y = 2'];

        assert.deepStrictEqual(getCodeOutsideStringsAndCommentsLines(lines), [
            'x = 1'.padEnd(lines[0].length),
            '     ',
        ]);
        assert.deepStrictEqual(getCommentOutsideStringsLines(lines), [' nota %\\', 'y = 2']);
    });

    test('chains the comment while continued lines keep ending with the marker', () => {
        const lines = ['; a %\\', 'b = 1 %\\', 'c = 2', 'd = 3'];

        assert.deepStrictEqual(getCodeOutsideStringsAndCommentsLines(lines), [
            '      ',
            '        ',
            '     ',
            'd = 3',
        ]);
        assert.deepStrictEqual(getCommentOutsideStringsLines(lines), [
            ' a %\\',
            'b = 1 %\\',
            'c = 2',
            null,
        ]);
    });

    test('ends the comment continuation at an empty line', () => {
        const lines = ['; a %\\', '', 'b = 1'];

        assert.deepStrictEqual(getCodeOutsideStringsAndCommentsLines(lines), [
            '      ',
            '',
            'b = 1',
        ]);
        assert.deepStrictEqual(getCommentOutsideStringsLines(lines), [' a %\\', '', null]);
    });

    test('does not continue a comment when the marker is not at the end of the line', () => {
        const lines = ['; a %\\ b', 'c = 1'];

        assert.deepStrictEqual(getCodeOutsideStringsAndCommentsLines(lines)[1], 'c = 1');
    });

    test('keeps a continued comment line out of blockdata detection', () => {
        const lines = ['; a %\\', 'dsTexto: blockdata +', 'entry x'];

        assert.deepStrictEqual(getCodeOutsideStringsAndCommentsLines(lines)[2], 'entry x');
        assert.strictEqual(isBlockdataLine(lines, 1), false);
    });
});

suite('ProcCodeScanner scanProcLines', () => {
    test('returns code, comment and blockdata flag of every line in a single pass', () => {
        const lines = [
            'x = "a;b" ; note %\\',
            'continued',
            'dsTexto: blockdata +',
            ';inside',
            '+',
            'y = 1',
        ];

        assert.deepStrictEqual(scanProcLines(lines), [
            {
                code: 'x =      '.padEnd(lines[0].length),
                comment: ' note %\\',
                isBlockdata: false,
                isContinuedComment: false,
            },
            {
                code: '         ',
                comment: 'continued',
                isBlockdata: false,
                isContinuedComment: true,
            },
            {
                code: 'dsTexto: '.padEnd(lines[2].length),
                comment: null,
                isBlockdata: true,
                isContinuedComment: false,
            },
            { code: '       ', comment: null, isBlockdata: true, isContinuedComment: false },
            { code: ' ', comment: null, isBlockdata: true, isContinuedComment: false },
            { code: 'y = 1', comment: null, isBlockdata: false, isContinuedComment: false },
        ]);
    });

    test('keeps the line wrappers consistent with the single pass', () => {
        const lines = ['a = 1 ; c', "b = 'x;y'"];
        const scanned = scanProcLines(lines);

        assert.deepStrictEqual(
            getCodeOutsideStringsAndCommentsLines(lines),
            scanned.map((line) => line.code)
        );
        assert.deepStrictEqual(
            getCommentOutsideStringsLines(lines),
            scanned.map((line) => line.comment)
        );
    });
});

suite('ProcCodeScanner scanProcLineAt', () => {
    const lines = ['x = 1 ; nota %\\', 'call target', 'dsTexto: blockdata +', 'text', '+'];

    test('returns the scanned line carrying the state of the previous lines', () => {
        assert.deepStrictEqual(scanProcLineAt(lines, 1), {
            code: '           ',
            comment: 'call target',
            isBlockdata: false,
            isContinuedComment: true,
        });
        assert.strictEqual(scanProcLineAt(lines, 3)?.isBlockdata, true);
    });

    test('returns undefined for a line outside the document', () => {
        assert.strictEqual(scanProcLineAt(lines, lines.length), undefined);
    });
});
