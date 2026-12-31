import * as assert from 'node:assert';
import { ProcLinesScanner, scanProcLines } from '../../util/procCodeScanner';
import { GetParametersFromBlock } from '../getParametersFromBlock.use.case';

suite('GetParametersFromBlock', () => {
    test('returns typed parameters with their actual document lines', () => {
        const block = {
            text: [
                'entry sampleEntry',
                '    params',
                '        string firstParameter : in',
                '        ; numeric ignoredParameter : out',
                '        numeric secondParameter : inout',
                '    endparams',
                'end',
            ].join('\n'),
            startLine: 10,
            lines: [
                'entry sampleEntry',
                '    params',
                '        string firstParameter : in',
                '        ; numeric ignoredParameter : out',
                '        numeric secondParameter : inout',
                '    endparams',
                'end',
            ],
        };

        const parameters = new GetParametersFromBlock().execute(block);

        assert.deepStrictEqual(parameters, [
            {
                dataType: 'string',
                name: 'firstParameter',
                line: 12,
                direction: 'in',
            },
            {
                dataType: 'numeric',
                name: 'secondParameter',
                line: 14,
                direction: 'inout',
            },
        ]);
    });

    test('does not treat params text outside a delimiter line as a block', () => {
        const block = {
            text: 'entry sampleEntry\n; params\nstring ignored : in\nendparams\nend',
            startLine: 0,
            lines: ['entry sampleEntry', '; params', 'string ignored : in', 'endparams', 'end'],
        };

        const parameters = new GetParametersFromBlock().execute(block);

        assert.deepStrictEqual(parameters, []);
    });
    const buildBlock = (lines: string[]) => ({ text: lines.join('\n'), startLine: 0, lines });

    test('keeps component parameters in declaration order with optional types and annotations', () => {
        const block = buildBlock([
            'params',
            'numeric pEntrada : in',
            '   $textoResumo$ : OuT ; result',
            'numeric pLimite : in',
            'string $rotulo$ : OUT',
            '$item_2$:iN; input',
            'Struct   $dados$  :  InOut ; @type TResumo',
            'endparams',
        ]);

        assert.deepStrictEqual(new GetParametersFromBlock().execute({ ...block, startLine: 10 }), [
            { dataType: 'numeric', name: 'pEntrada', line: 11, direction: 'in' },
            { dataType: '', name: '$textoResumo$', line: 12, direction: 'out' },
            { dataType: 'numeric', name: 'pLimite', line: 13, direction: 'in' },
            { dataType: 'string', name: '$rotulo$', line: 14, direction: 'out' },
            { dataType: '', name: '$item_2$', line: 15, direction: 'in' },
            { dataType: 'Struct', name: '$dados$', line: 16, direction: 'inout', typeAnnotation: 'TResumo' },
        ]);
    });

    test('counts up to 32 characters inside the component delimiters', () => {
        const name = 'a'.repeat(32);
        const block = buildBlock(['params', `$${name}$ : in`, `$${name}b$ : out`, 'endparams']);

        assert.deepStrictEqual(new GetParametersFromBlock().execute(block), [
            { dataType: '', name: `$${name}$`, line: 1, direction: 'in' },
        ]);
    });

    test('rejects comments, untyped local names, globals and malformed component parameters', () => {
        const block = buildBlock([
            'params',
            '; $ignored$ : in',
            'local : out',
            '$$global : in',
            'string $$global$ : in',
            '$missing : out',
            'string missing$ : out',
            '$bad-name$ : in',
            '$1bad$ : in',
            '$_bad$ : in',
            '$$ : out',
            '$item$ : input',
            'endparams',
            '$outside$ : in',
        ]);

        assert.deepStrictEqual(new GetParametersFromBlock().execute(block), []);
    });

    test('reads the type annotation from the parameter line comment', () => {
        const block = buildBlock([
            'entry sampleEntry',
            'params',
            '    struct pStcEntrada : in   ;@type TStcInPessoa',
            '    string pLsSaida : out     ;@Type TStcOutPessoa',
            'endparams',
            'end',
        ]);

        const parameters = new GetParametersFromBlock().execute(block);

        assert.deepStrictEqual(parameters, [
            { dataType: 'struct', name: 'pStcEntrada', line: 2, direction: 'in', typeAnnotation: 'TStcInPessoa' },
            { dataType: 'string', name: 'pLsSaida', line: 3, direction: 'out', typeAnnotation: 'TStcOutPessoa' },
        ]);
    });

    test('does not set a type annotation for ordinary or incomplete comments', () => {
        const block = buildBlock([
            'params',
            '    string pDsContexto : in   ; comentário comum',
            '    struct pStcSemNome : in   ;@type',
            '    struct pStcSemComentario : in',
            'endparams',
        ]);

        const parameters = new GetParametersFromBlock().execute(block);

        assert.strictEqual(parameters.length, 3);
        assert.ok(parameters.every((parameter) => !('typeAnnotation' in parameter)));
    });

    test('ignores type annotations written inside strings', () => {
        const block = buildBlock([
            'params',
            '    string pDsTexto : in ";@type TFake"',
            'endparams',
        ]);

        const parameters = new GetParametersFromBlock().execute(block);

        assert.deepStrictEqual(parameters, [{ dataType: 'string', name: 'pDsTexto', line: 1, direction: 'in' }]);
    });
    test('accepts whitespace between the comment marker and the type annotation', () => {
        const block = buildBlock([
            'params',
            '    struct pStcA : in ; @type TEndereco',
            'endparams',
        ]);

        const parameters = new GetParametersFromBlock().execute(block);

        assert.deepStrictEqual(parameters, [
            { dataType: 'struct', name: 'pStcA', line: 1, direction: 'in', typeAnnotation: 'TEndereco' },
        ]);
    });

    test('ignores type annotations inside blockdata and keeps following lines aligned', () => {
        const lines = [
            'entry sampleEntry',
            'dsTexto: blockdata @',
            'params',
            '    struct pStcFake : in ;@type TFake',
            'endparams',
            '@',
            'params',
            '    struct pStcPessoa : in ;@type TStcInPessoa',
            'endparams',
            'end',
        ];
        const block = { text: lines.join('\n'), startLine: 20, lines };

        const parameters = new GetParametersFromBlock().execute(block);

        assert.deepStrictEqual(parameters, [
            { dataType: 'struct', name: 'pStcPessoa', line: 27, direction: 'in', typeAnnotation: 'TStcInPessoa' },
        ]);
    });

    suite('with a declaration continued from a comment', () => {
        const lines = [
            'params',
            '    string a : in ; note %\\',
            '    string ignored : in',
            '    string b : in ;@type TB',
            'endparams',
        ];
        const block = { text: lines.join('\n'), startLine: 0, lines };

        test('scans the block lines a single time', () => {
            const scannedInputs: (readonly string[])[] = [];
            const spyScanner: ProcLinesScanner = (scannedLines) => {
                scannedInputs.push(scannedLines);
                return scanProcLines(scannedLines);
            };

            const parameters = new GetParametersFromBlock(spyScanner).execute(block);

            assert.deepStrictEqual(scannedInputs, [lines]);
            assert.strictEqual(parameters.length, 2);
        });

        test('ignores the declaration on the continued line', () => {
            const parameters = new GetParametersFromBlock().execute(block);

            assert.deepStrictEqual(parameters, [
                { dataType: 'string', name: 'a', line: 1, direction: 'in' },
                { dataType: 'string', name: 'b', line: 3, direction: 'in', typeAnnotation: 'TB' },
            ]);
        });
    });
});
