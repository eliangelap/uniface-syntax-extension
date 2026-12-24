import * as assert from 'node:assert';
import {
    createCodeScannerState,
    getCodeOutsideStringsAndComments,
    getCodeOutsideStringsAndCommentsLines,
    getCommentOutsideStrings,
    getCommentOutsideStringsLines,
    getLineContinuation,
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

suite('getLineContinuation', () => {
    const continuationOf = (line: string) =>
        getLineContinuation(line, getCodeOutsideStringsAndComments(line));

    test('recognizes a code continuation at the end of the line', () => {
        assert.strictEqual(continuationOf('x = 1 %\\'), 'code');
    });

    test('recognizes a code continuation followed by spaces and tabs', () => {
        assert.strictEqual(continuationOf('x = 1 %\\ \t '), 'code');
    });

    test('recognizes a code continuation followed by a comment', () => {
        assert.strictEqual(continuationOf('x = 1 %\\ ; nota'), 'code');
    });

    test('recognizes a comment continuation followed by another comment', () => {
        assert.strictEqual(continuationOf('; exemplo %\\\t; detalhe'), 'comment');
    });

    test('recognizes continuation markers before a CRLF line ending', () => {
        for (const [line, expected] of [
            ['; exemplo %\\\r', 'comment'],
            ['; exemplo %\\ ; detalhe\r', 'comment'],
            ['x = 1 %\\\r', 'code'],
            ['x = 1 %\\ ; detalhe\r', 'code'],
            ['x = "abc %\\\r', 'code'],
        ] as const) {
            assert.strictEqual(continuationOf(line), expected, JSON.stringify(line));
        }
    });

    test('recognizes the marker of a trailing comment after a string holding a marker', () => {
        assert.strictEqual(continuationOf('x = "a %\\ ; b" ; nota %\\'), 'comment');
    });

    test('recognizes a string continuation at the end of the line', () => {
        assert.strictEqual(continuationOf('x = "abc %\\'), 'code');
    });

    test('recognizes an interpolation continuation followed by a comment', () => {
        assert.strictEqual(continuationOf('x = "%%$a %\\ ; nota'), 'code');
    });

    test('rejects a marker followed by other text', () => {
        assert.strictEqual(continuationOf('; a %\\ b'), null);
    });

    test('rejects a marker inside a closed string', () => {
        assert.strictEqual(continuationOf('x = "a %\\ ; b"'), null);
    });

    test('rejects a line without a marker', () => {
        assert.strictEqual(continuationOf('x = 1 ; nota'), null);
    });

    test('treats a marker on a line continued from a comment as comment continuation', () => {
        const result = getCodeOutsideStringsAndComments('b = 1 %\\', {
            ...createCodeScannerState(),
            isInsideComment: true,
        });

        assert.strictEqual(getLineContinuation('b = 1 %\\', result), 'comment');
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

    test('continues a comment whose marker is followed by another comment', () => {
        const lines = ['    ; exemplo %\\ ; detalhe', '    vStc->idade = pStc->nome'];

        const scanned = scanProcLines(lines);

        assert.strictEqual(scanned[1].isContinuedComment, true);
        assert.strictEqual(scanned[1].code, ' '.repeat(lines[1].length));
    });

    test('keeps a code continuation whose marker is followed by a comment', () => {
        const lines = ['x = 1 %\\ ; nota', 'y = 2'];

        const scanned = scanProcLines(lines);

        assert.strictEqual(scanned[1].isContinuedComment, false);
        assert.strictEqual(scanned[1].code, 'y = 2');
        assert.strictEqual(scanned[1].comment, null);
    });

    test('keeps a string continuation whose marker is followed by spaces', () => {
        const lines = ['x = "a %\\  ', 'b" + y'];

        assert.strictEqual(scanProcLines(lines)[1].code, '   + y');
    });

    test('does not continue a line whose marker is inside a closed string', () => {
        const lines = ['x = "a %\\ ; b"', 'y = 2'];

        assert.strictEqual(scanProcLines(lines)[1].code, 'y = 2');
    });

    test('continues the trailing comment of a line that also has a marker inside a string', () => {
        const lines = ['x = "a %\\ ; b" ; nota %\\', 'y = 2'];

        const scanned = scanProcLines(lines);

        assert.strictEqual(scanned[1].isContinuedComment, true);
        assert.strictEqual(scanned[1].code, '     ');
    });

    test('does not mask the next line when the comment marker is followed by other text', () => {
        const lines = ['; a %\\ b', 'c = 1'];

        const scanned = scanProcLines(lines);

        assert.strictEqual(scanned[1].isContinuedComment, false);
        assert.strictEqual(scanned[1].code, 'c = 1');
    });

    test('keeps an interpolation open through a marker followed by a comment', () => {
        const lines = ['x = "%%$a %\\ ; nota', 'b%%%" + y'];

        const scanned = scanProcLines(lines);

        assert.strictEqual(scanned[1].isContinuedComment, false);
        assert.match(scanned[1].code, /^b\s+\+ y$/);
    });

    test('does not mask the next statement after a comment without a marker', () => {
        const lines = ['; exemplo', 'vStc->idade = pStc->nome'];

        const scanned = scanProcLines(lines);

        assert.strictEqual(scanned[1].isContinuedComment, false);
        assert.strictEqual(scanned[1].code, 'vStc->idade = pStc->nome');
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
