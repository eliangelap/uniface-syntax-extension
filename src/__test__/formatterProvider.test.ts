import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { formatterProvider } from '../formatterProvider';

const cancellationToken = {
    isCancellationRequested: false,
    onCancellationRequested: () => ({ dispose: () => undefined }),
} as vscode.CancellationToken;

suite('UnifaceFormatterProvider', () => {
    const formattingCases = [
        { insertSpaces: true, tabSize: 4, indent: '    ', eol: '\n' },
        { insertSpaces: true, tabSize: 2, indent: '  ', eol: '\r\n' },
        { insertSpaces: false, tabSize: 4, indent: '\t', eol: '\n' },
        { insertSpaces: false, tabSize: 2, indent: '\t', eol: '\r\n' },
    ];

    for (const { insertSpaces, tabSize, indent, eol } of formattingCases) {
        for (const content of [
            ['#define TEXT"'],
            ['function sample"'],
            ['  end %\\', '  suffix"'],
            ['\t#define X"'],
        ]) {
            test(`preserves continued string ${JSON.stringify(content)} with ${JSON.stringify(indent)} and ${JSON.stringify(eol)}`, async () => {
                const options = { insertSpaces, tabSize };
                const expected = [
                    'entry sample',
                    `${indent}putmess "prefix%\\`,
                    ...content,
                    `${indent}return 0`,
                    'end',
                    '#define GLOBAL = 1',
                ];
                const formatted = await format(expected, eol, options);
                assert.strictEqual(formatted, expected.join(eol));
                assert.strictEqual(await format(formatted.split(eol), eol, options), formatted);
            });
        }
    }

    for (const routine of ['operation', 'entry', 'function', 'trigger']) {
        for (const { insertSpaces, tabSize, indent, eol } of formattingCases) {
            test(`indents #define in ${routine} with ${JSON.stringify(indent)} and ${JSON.stringify(eol)}`, async () => {
                const options = { insertSpaces, tabSize };
                const label = '#define   LABEL  =  "a  b" ; note  ';
                const expected = [
                    '#define GLOBAL = 1',
                    `${routine} calcularTotal`,
                    `${indent}variables`,
                    `${indent.repeat(2)}numeric vTotal`,
                    `${indent}endvariables`,
                    '',
                    `${indent}#define VALOR_PADRAO = 10`,
                    `${indent}${label}`,
                    '',
                    `${indent}vTotal = <VALOR_PADRAO>`,
                    `${indent}if (vTotal > 0)`,
                    `${indent.repeat(2)}#define LOCAL = 2`,
                    `${indent.repeat(2)}vTotal = <LOCAL>`,
                    `${indent}endif`,
                    `${indent}#include MY_INCLUDE`,
                    `${indent}return 0`,
                    'end',
                    '#define OUTSIDE = 3',
                ];
                const input = expected.map((line) =>
                    line.includes(label) || line.includes('#define GLOBAL')
                        ? '            ' + line
                        : line.trimStart()
                );
                const formatted = await format(input, eol, options);
                assert.strictEqual(formatted, expected.join(eol));
                assert.strictEqual(await format(formatted.split(eol), eol, options), formatted);
            });
        }
    }

    test('does not format documents with a missing block END', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'entry incomplete\n    value = 1',
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.deepStrictEqual(edits, []);
    });

    test('formats documents with closed blocks', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'entry valid\nvalue = 1\nend',
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(edits?.length, 1);
    });

    test('preserves blockdata content and its closing delimiter indentation', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry valid',
                'dsTexto: blockdata +',
                '  Sample text, #SAMPLE_TOKEN#',
                '',
                '      Preserved block content',
                '    +',
                'value = 1',
                'end',
            ].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(
            edits?.[0].newText,
            [
                'entry valid',
                '\tdsTexto: blockdata +',
                '  Sample text, #SAMPLE_TOKEN#',
                '',
                '      Preserved block content',
                '    +',
                '\tvalue = 1',
                'end',
            ].join('\n')
        );
    });

    test('does not treat blockdata inside strings or comments as blockdata', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry valid',
                'message "blockdata +"',
                '; blockdata +',
                'value = 1',
                'end',
            ].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(
            edits?.[0].newText,
            [
                'entry valid',
                '\tmessage "blockdata +"',
                '\t; blockdata +',
                '\tvalue = 1',
                'end',
            ].join('\n')
        );
    });

    test('preserves single-line if statements without increasing subsequent indentation', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry valid',
                'if (outer)',
                'if ($status = $number(value)) message "ready" ; inline comment',
                'nextValue = 1',
                'endif',
                'afterValue = 2',
                'end',
            ].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(
            edits?.[0].newText,
            [
                'entry valid',
                '\tif (outer)',
                '\t\tif ($status = $number(value)) message "ready" ; inline comment',
                '\t\tnextValue = 1',
                '\tendif',
                '\tafterValue = 2',
                'end',
            ].join('\n')
        );
    });

    test('recognizes a single-line if with a Uniface escaped quote', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry valid',
                'if (value = "%%" )") message "ready"',
                'nextValue = 1',
                'end',
            ].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(
            edits?.[0].newText,
            [
                'entry valid',
                '\tif (value = "%%" )") message "ready"',
                '\tnextValue = 1',
                'end',
            ].join('\n')
        );
    });

    test('indents selectcase branches and their bodies', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry valid',
                'selectcase currentStatus',
                'case <STATUS_PENDING>',
                'outputData->status = <STATUS_PENDING>',
                'case <STATUS_APPROVED>, <STATUS_FINAL>',
                'outputData->status = <STATUS_APPROVED>',
                'elsecase',
                'outputData->status = <STATUS_CANCELLED>',
                'endselectcase',
                'end',
            ].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(
            edits?.[0].newText,
            [
                'entry valid',
                '\tselectcase currentStatus',
                '\t\tcase <STATUS_PENDING>',
                '\t\t\toutputData->status = <STATUS_PENDING>',
                '\t\tcase <STATUS_APPROVED>, <STATUS_FINAL>',
                '\t\t\toutputData->status = <STATUS_APPROVED>',
                '\t\telsecase',
                '\t\t\toutputData->status = <STATUS_CANCELLED>',
                '\tendselectcase',
                'end',
            ].join('\n')
        );
    });

    test('restores indentation after nested and empty selectcase blocks', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry valid',
                'selectcase outer',
                'case <OUTER>',
                'selectcase inner',
                'case <INNER>',
                'value = 1',
                'endselectcase',
                'endselectcase',
                'selectcase empty',
                'endselectcase',
                'afterValue = 2',
                'end',
            ].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(
            edits?.[0].newText,
            [
                'entry valid',
                '\tselectcase outer',
                '\t\tcase <OUTER>',
                '\t\t\tselectcase inner',
                '\t\t\t\tcase <INNER>',
                '\t\t\t\t\tvalue = 1',
                '\t\t\tendselectcase',
                '\tendselectcase',
                '\tselectcase empty',
                '\tendselectcase',
                '\tafterValue = 2',
                'end',
            ].join('\n')
        );
    });

    test('formats decrease keywords at zero depth without throwing', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: ['else', 'elseif (condition)', 'catch'].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(edits?.[0].newText, document.getText());
    });

    test('aligns UNTIL with REPEAT when its parenthesis is adjacent', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry valid',
                'repeat',
                'value = 1',
                'until ($status < 0)',
                'repeat',
                'value = 2',
                'until($status < 0)',
                'afterValue = 3',
                'end',
            ].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(
            edits?.[0].newText,
            [
                'entry valid',
                '\trepeat',
                '\t\tvalue = 1',
                '\tuntil ($status < 0)',
                '\trepeat',
                '\t\tvalue = 2',
                '\tuntil($status < 0)',
                '\tafterValue = 3',
                'end',
            ].join('\n')
        );
    });

    test('indents a continuation line whose marker is followed by a comment', async () => {
        const formatted = await format([
            'entry valid',
            'value = 1 + %\\ ; nota',
            '2',
            'otherValue = 3',
            'end',
        ]);

        assert.strictEqual(
            formatted,
            ['entry valid', '\tvalue = 1 + %\\ ; nota', '\t\t2', '\totherValue = 3', 'end'].join(
                '\n'
            )
        );
    });

    test('does not indent after a line whose marker is inside a closed string', async () => {
        const formatted = await format(['entry valid', 'x = "a %\\ ; b"', 'y = 2', 'end']);

        assert.strictEqual(
            formatted,
            ['entry valid', '\tx = "a %\\ ; b"', '\ty = 2', 'end'].join('\n')
        );
    });

    test('does not indent after a block start continued from a comment after a string with a marker', async () => {
        const formatted = await format([
            'entry valid',
            'x = "a %\\ ; b" ; nota %\\',
            'if (x)',
            'value = 2',
            'end',
        ]);

        assert.strictEqual(
            formatted,
            [
                'entry valid',
                '\tx = "a %\\ ; b" ; nota %\\',
                '\t\tif (x)',
                '\tvalue = 2',
                'end',
            ].join('\n')
        );
    });

    test('does not indent after a block start on a line continued from a comment', async () => {
        const formatted = await format([
            'entry valid',
            'value = 1 ; nota %\\',
            'if (x)',
            'value = 2',
            'end',
        ]);

        assert.strictEqual(
            formatted,
            ['entry valid', '\tvalue = 1 ; nota %\\', '\t\tif (x)', '\tvalue = 2', 'end'].join('\n')
        );
    });

    for (const lineEnding of ['\n', '\r\n']) {
        for (const suffix of ['', ' ; detalhe']) {
            test(`preserves comment continuation with ${JSON.stringify(lineEnding)} and suffix ${JSON.stringify(suffix)}`, async () => {
                const comment = `; exemplo %\\${suffix}`;
                const formatted = await format(
                    ['entry valid', comment, 'if (x)', 'value = 2', 'end'],
                    lineEnding
                );

                assert.strictEqual(
                    formatted,
                    ['entry valid', `\t${comment}`, '\t\tif (x)', '\tvalue = 2', 'end'].join(
                        lineEnding
                    )
                );
            });
        }
    }

    test('does not outdent for a block end on a line continued from a comment', async () => {
        const formatted = await format([
            'entry valid',
            'if (a)',
            '; nota %\\',
            'endif',
            'value = 1',
            'endif',
            'end',
        ]);

        assert.strictEqual(
            formatted,
            [
                'entry valid',
                '\tif (a)',
                '\t\t; nota %\\',
                '\t\t\tendif',
                '\t\tvalue = 1',
                '\tendif',
                'end',
            ].join('\n')
        );
    });

    test('collapses consecutive blank lines and preserves define directives at zero indentation', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: ['#define FLAG', '', '', 'entry valid', 'value = 1', 'end'].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(
            edits?.[0].newText,
            ['#define FLAG', '', 'entry valid', '\tvalue = 1', 'end'].join('\n')
        );
    });

    test('indents continuation lines one level beyond their statement', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: ['entry valid', 'value = $concat(first, %\\', 'second)', 'end'].join('\n'),
            language: 'uniface',
        });

        const edits = await formatterProvider().provideDocumentFormattingEdits(
            document,
            { insertSpaces: false, tabSize: 4 },
            cancellationToken
        );

        assert.strictEqual(
            edits?.[0].newText,
            ['entry valid', '\tvalue = $concat(first, %\\', '\t\tsecond)', 'end'].join('\n')
        );
    });
});

async function format(
    lines: string[],
    lineEnding = '\n',
    options = { insertSpaces: false, tabSize: 4 }
): Promise<string> {
    const document = await vscode.workspace.openTextDocument({
        content: lines.join(lineEnding),
        language: 'uniface',
    });

    const edits = await formatterProvider().provideDocumentFormattingEdits(
        document,
        options,
        cancellationToken
    );

    assert.ok(edits && edits.length === 1);
    return edits[0].newText;
}
