import * as assert from 'node:assert';
import { ProcLinesScanner, scanProcLines } from '../../util/procCodeScanner';
import { GetVariablesFromBlock } from '../getVariablesFromBlock.use.case';

suite('GetVariablesFromBlock', () => {
    test('supports delimiters with comments and multiple variables', () => {
        const block = {
            text: [
                'entry sampleEntry',
                'variables ; declarations',
                'string firstVariable, secondVariable ; comment',
                'endvariables ; end declarations',
                'string outsideVariable',
                'end',
            ].join('\n'),
            startLine: 10,
            lines: [
                'entry sampleEntry',
                'variables ; declarations',
                'string firstVariable, secondVariable ; comment',
                'endvariables ; end declarations',
                'string outsideVariable',
                'end',
            ],
        };

        const variables = new GetVariablesFromBlock().execute(block);

        assert.deepStrictEqual(variables, [
            {
                dataType: 'string',
                name: 'firstVariable',
                line: 12,
            },
            {
                dataType: 'string',
                name: 'secondVariable',
                line: 12,
            },
        ]);
    });

    test('ignores invalid declarations and empty names', () => {
        const block = {
            text: 'entry sampleEntry\nvariables\nmystring ignored\nstring first,,second\nendvariables\nend',
            startLine: 0,
            lines: [
                'entry sampleEntry',
                'variables',
                'mystring ignored',
                'string first,,second',
                'endvariables',
                'end',
            ],
        };

        const variables = new GetVariablesFromBlock().execute(block);

        assert.deepStrictEqual(
            variables.map((variable) => variable.name),
            ['first', 'second']
        );
    });

    test('ignores declarations written inside blockdata', () => {
        const block = {
            text: 'entry sampleEntry\nvariables\nstring actualValue\nendvariables\ndsTexto: blockdata @\nvariables\nstring ignoredValue\nendvariables\n@\nend',
            startLine: 0,
            lines: [
                'entry sampleEntry',
                'variables',
                'string actualValue',
                'endvariables',
                'dsTexto: blockdata @',
                'variables',
                'string ignoredValue',
                'endvariables',
                '@',
                'end',
            ],
        };

        const variables = new GetVariablesFromBlock().execute(block);

        assert.deepStrictEqual(
            variables.map((variable) => variable.name),
            ['actualValue']
        );
    });
    const buildBlock = (lines: string[]) => ({ text: lines.join('\n'), startLine: 0, lines });

    test('reads the type annotation from the declaration line comment', () => {
        const block = buildBlock([
            'entry sampleEntry',
            'variables',
            '    struct vStcPessoa         ;@type TStcInPessoa',
            '    string vLsPessoa          ;@TYPE TStcInPessoa',
            'endvariables',
            'end',
        ]);

        const variables = new GetVariablesFromBlock().execute(block);

        assert.deepStrictEqual(variables, [
            { dataType: 'struct', name: 'vStcPessoa', line: 2, typeAnnotation: 'TStcInPessoa' },
            { dataType: 'string', name: 'vLsPessoa', line: 3, typeAnnotation: 'TStcInPessoa' },
        ]);
    });

    test('applies the type annotation to every variable declared on the line', () => {
        const block = buildBlock([
            'variables',
            '    struct vStcA, vStcB       ;@type TEndereco',
            'endvariables',
        ]);

        const variables = new GetVariablesFromBlock().execute(block);

        assert.deepStrictEqual(
            variables.map((variable) => variable.typeAnnotation),
            ['TEndereco', 'TEndereco']
        );
    });

    test('does not set a type annotation for ordinary or incomplete comments', () => {
        const block = buildBlock([
            'variables',
            '    string vDsContexto        ; comentário comum, não é anotação',
            '    struct vStcSemNome        ;@type',
            '    struct vStcSemComentario',
            'endvariables',
        ]);

        const variables = new GetVariablesFromBlock().execute(block);

        assert.strictEqual(variables.length, 3);
        assert.ok(variables.every((variable) => !('typeAnnotation' in variable)));
    });

    test('ignores type annotations written inside strings', () => {
        const block = buildBlock([
            'variables',
            '    string vDsTexto ";@type TFake"',
            'endvariables',
        ]);

        const variables = new GetVariablesFromBlock().execute(block);

        assert.deepStrictEqual(variables, [{ dataType: 'string', name: 'vDsTexto', line: 1 }]);
    });
    test('accepts whitespace between the comment marker and the type annotation', () => {
        const block = buildBlock([
            'variables',
            '    struct vStcA ; @type TEndereco',
            'endvariables',
        ]);

        const variables = new GetVariablesFromBlock().execute(block);

        assert.deepStrictEqual(variables, [
            { dataType: 'struct', name: 'vStcA', line: 1, typeAnnotation: 'TEndereco' },
        ]);
    });

    test('ignores type annotations inside blockdata and keeps following lines aligned', () => {
        const lines = [
            'entry sampleEntry',
            'dsTexto: blockdata @',
            'variables',
            '    struct vStcFake ;@type TFake',
            'endvariables',
            '@',
            'variables',
            '    struct vStcPessoa ;@type TStcInPessoa',
            'endvariables',
            'end',
        ];
        const block = { text: lines.join('\n'), startLine: 20, lines };

        const variables = new GetVariablesFromBlock().execute(block);

        assert.deepStrictEqual(variables, [
            { dataType: 'struct', name: 'vStcPessoa', line: 27, typeAnnotation: 'TStcInPessoa' },
        ]);
    });

    suite('with a declaration continued from a comment', () => {
        const lines = [
            'variables',
            '    string a ; note %\\',
            '    string ignored',
            '    string b ;@type TB',
            'endvariables',
        ];
        const block = { text: lines.join('\n'), startLine: 0, lines };

        test('scans the block lines a single time', () => {
            const scannedInputs: (readonly string[])[] = [];
            const spyScanner: ProcLinesScanner = (scannedLines) => {
                scannedInputs.push(scannedLines);
                return scanProcLines(scannedLines);
            };

            const variables = new GetVariablesFromBlock(spyScanner).execute(block);

            assert.deepStrictEqual(scannedInputs, [lines]);
            assert.strictEqual(variables.length, 2);
        });

        test('ignores the declaration on the continued line', () => {
            const variables = new GetVariablesFromBlock().execute(block);

            assert.deepStrictEqual(variables, [
                { dataType: 'string', name: 'a', line: 1 },
                { dataType: 'string', name: 'b', line: 3, typeAnnotation: 'TB' },
            ]);
        });
    });
});
