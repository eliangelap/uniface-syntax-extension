import * as assert from 'node:assert';
import { GetParametersFromBlock } from '../../code/getParametersFromBlock.use.case';
import { GetVariablesFromBlock } from '../../code/getVariablesFromBlock.use.case';
import { DeclaredVariable } from '../../code/getVariablesFromBlock.use.case';
import { CallableSignatures, VariableUsageAnalyzer } from '../variableUsageAnalyzer';

suite('VariableUsageAnalyzer', () => {
    const variables: DeclaredVariable[] = [
        { name: 'value', dataType: 'string', line: 2 },
        { name: 'value2', dataType: 'string', line: 2 },
        { name: 'unusedValue', dataType: 'string', line: 2 },
    ];

    test('reads both inputs and initializes only the middle output from a parsed entry call', () => {
        const block = (lines: string[]) => ({ lines, startLine: 0, text: lines.join('\n') });
        const target = block([
            'entry gerarResumo',
            'params',
            'numeric pEntrada : in',
            '$textoResumo$ : out',
            'numeric pLimite : in',
            'endparams',
            'end',
        ]);
        const caller = block([
            'entry executarExemplo',
            'variables',
            'numeric vEntrada, vLimite',
            'string vResumo',
            'endvariables',
            'call gerarResumo(vEntrada, vResumo, vLimite)',
            'end',
        ]);
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            { ...target, parameters: new GetParametersFromBlock().execute(target) },
        ]);
        const variables = new GetVariablesFromBlock().execute(caller);
        const usage = analyzer.getUsageSummary(caller.lines, variables, signatures);

        assert.deepStrictEqual(usage.readVariables, new Set(['vEntrada', 'vLimite']));
        assert.deepStrictEqual(usage.initializedVariables, new Set(['vResumo']));
        assert.deepStrictEqual(usage.uninitializedReads.map((read) => read.name), ['vEntrada', 'vLimite']);

        const initialized = [...caller.lines];
        initialized.splice(5, 0, 'vEntrada = 1', 'vLimite = 10');
        initialized.splice(-1, 0, 'return vResumo');
        assert.deepStrictEqual(analyzer.getUsageSummary(initialized, variables, signatures).uninitializedReads, []);
    });

    test('finds variables read in executable code after endvariables', () => {
        const usedVariables = new VariableUsageAnalyzer().getUsedVariables(
            [
                'variables',
                'string value, value2, unusedValue',
                'endvariables ; declarations end here',
                'value = value2',
            ],
            variables
        );

        assert.deepStrictEqual([...usedVariables].sort(), ['value2']);
    });

    test('ignores complete comments, inline comments, and strings', () => {
        const usedVariables = new VariableUsageAnalyzer().getUsedVariables(
            [
                'variables',
                'string value, value2, unusedValue',
                'endvariables',
                '; value',
                'message "value2"',
                "message 'unusedValue'",
                'return 0 ; unusedValue',
            ],
            variables
        );

        assert.deepStrictEqual([...usedVariables], []);
    });

    test('does not count assignments as reads', () => {
        const usedVariables = new VariableUsageAnalyzer().getUsedVariables(
            ['variables', 'string value, value2, unusedValue', 'endvariables', 'value2 = 1'],
            variables
        );

        assert.deepStrictEqual([...usedVariables], []);
    });

    test('initializes the for counter and still checks the upper bound', () => {
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            [
                'variables',
                'numeric vIndex, vNrEnd',
                'endvariables',
                '    for vIndex = 1 to vNrEnd',
                'message "%%vIndex%%%"',
                'endfor',
            ],
            [
                { name: 'vIndex', dataType: 'numeric', line: 1 },
                { name: 'vNrEnd', dataType: 'numeric', line: 1 },
            ]
        );

        assert.deepStrictEqual([...usage.initializedVariables], ['vIndex']);
        assert.deepStrictEqual(usage.uninitializedReads, [{ name: 'vNrEnd', line: 3, start: 22 }]);
    });

    test('counts the implicit use of a for counter even when the body does not read it', () => {
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            ['variables', 'numeric f', 'endvariables', 'FOR F = 1 to 10', 'endfor'],
            [{ name: 'f', dataType: 'numeric', line: 1 }]
        );

        assert.ok(usage.readVariables.has('f'));
        assert.deepStrictEqual(usage.uninitializedReads, []);
    });

    test('counts interpolated variables as reads and reports missing initialization', () => {
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            [
                'variables',
                'string teste, teste2',
                'endvariables',
                'teste2 = "%%teste%%%"',
            ],
            [
                { name: 'teste', dataType: 'string', line: 1 },
                { name: 'teste2', dataType: 'string', line: 1 },
            ]
        );

        assert.deepStrictEqual([...usage.readVariables], ['teste']);
        assert.deepStrictEqual(usage.uninitializedReads, [{ name: 'teste', line: 3, start: 12 }]);
    });

    test('does not report a variable initialized before its first read', () => {
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            ['variables', 'string value', 'endvariables', 'value = "ready"', 'message "%%value%%%"'],
            [{ name: 'value', dataType: 'string', line: 1 }]
        );

        assert.deepStrictEqual([...usage.readVariables], ['value']);
        assert.deepStrictEqual(usage.uninitializedReads, []);
    });

    test('recognizes a selectdb destination as initialized across continuation lines', () => {
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            [
                'variables',
                'numeric vQtTabela, vNrCalculo',
                'endvariables',
                'selectdb qt_tabela %\\',
                '    from "nome_tabela" %\\',
                '    u_where id = 1 %\\',
                '    to vQtTabela',
                'vNrCalculo = vQtTabela * 10',
            ],
            [
                { name: 'vQtTabela', dataType: 'numeric', line: 1 },
                { name: 'vNrCalculo', dataType: 'numeric', line: 1 },
            ]
        );

        assert.deepStrictEqual([...usage.readVariables], ['vQtTabela']);
        assert.deepStrictEqual(usage.uninitializedReads, []);
    });

    test('recognizes a selectdb destination on its first line', () => {
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            ['variables', 'numeric value', 'endvariables', 'selectdb id from "entity" to value', 'result = value'],
            [{ name: 'value', dataType: 'numeric', line: 1 }]
        );

        assert.deepStrictEqual([...usage.readVariables], ['value']);
        assert.deepStrictEqual(usage.uninitializedReads, []);
    });

    test('reports reads that occur before a selectdb destination is initialized', () => {
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            [
                'variables',
                'numeric value, result',
                'endvariables',
                'result = value',
                'selectdb id from "entity" to value',
            ],
            [
                { name: 'value', dataType: 'numeric', line: 1 },
                { name: 'result', dataType: 'numeric', line: 1 },
            ]
        );

        assert.deepStrictEqual(usage.uninitializedReads, [{ name: 'value', line: 3, start: 9 }]);
    });

    test('recognizes an out parameter from a local call as initialized', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['entry teste'],
                parameters: [{ name: 'pNrCalculo', dataType: 'numeric', line: 1, direction: 'out' }],
            },
        ]);
        const usage = analyzer.getUsageSummary(
            ['variables', 'numeric vCalculo', 'endvariables', 'call teste(vCalculo)', 'message/info vCalculo'],
            [{ name: 'vCalculo', dataType: 'numeric', line: 1 }],
            signatures
        );

        assert.deepStrictEqual([...usage.readVariables], ['vCalculo']);
        assert.deepStrictEqual(usage.uninitializedReads, []);
    });

    test('keeps an uninitialized warning for an in parameter from a local call', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['entry teste'],
                parameters: [{ name: 'pNrCalculo', dataType: 'numeric', line: 1, direction: 'in' }],
            },
        ]);
        const usage = analyzer.getUsageSummary(
            ['variables', 'numeric vCalculo', 'endvariables', 'call teste(vCalculo)'],
            [{ name: 'vCalculo', dataType: 'numeric', line: 1 }],
            signatures
        );

        assert.deepStrictEqual(usage.uninitializedReads, [{ name: 'vCalculo', line: 3, start: 11 }]);
    });

    test('treats an inout parameter as both a read and a write', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['entry teste'],
                parameters: [{ name: 'pNrCalculo', dataType: 'numeric', line: 1, direction: 'inout' }],
            },
        ]);
        const usage = analyzer.getUsageSummary(
            [
                'variables',
                'numeric vCalculo',
                'endvariables',
                'call teste(vCalculo)',
                'message/info vCalculo',
            ],
            [{ name: 'vCalculo', dataType: 'numeric', line: 1 }],
            signatures
        );

        assert.deepStrictEqual(usage.uninitializedReads, [{ name: 'vCalculo', line: 3, start: 11 }]);
        assert.deepStrictEqual([...usage.readVariables], ['vCalculo']);
    });

    test('treats external calls and activations with unknown signatures as reads without writes', () => {
        const blockLines = [
            'variables',
            'numeric fromCall, fromActivate',
            'endvariables',
            'call rotinaExterna(%\\',
            '    fromCall)',
            'activate "COMPONENTE".operacaoExterna(fromActivate)',
            'message/info fromCall, fromActivate',
        ];
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            blockLines,
            [
                { name: 'fromCall', dataType: 'numeric', line: 1 },
                { name: 'fromActivate', dataType: 'numeric', line: 1 },
            ]
        );

        assert.deepStrictEqual([...usage.readVariables].sort(), ['fromActivate', 'fromCall']);
        assert.deepStrictEqual(usage.initializedVariables, new Set());
        assert.deepStrictEqual(usage.uninitializedReads, [
            { name: 'fromCall', line: 4, start: blockLines[4].indexOf('fromCall') },
            { name: 'fromActivate', line: 5, start: blockLines[5].indexOf('fromActivate') },
        ]);
    });

    test('treats an ambiguous local call signature as a read without a write', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['entry processValue'],
                parameters: [{ name: 'inputValue', dataType: 'numeric', line: 1, direction: 'in' }],
            },
            {
                lines: ['entry processValue'],
                parameters: [{ name: 'outputValue', dataType: 'numeric', line: 1, direction: 'out' }],
            },
        ]);
        const usage = analyzer.getUsageSummary(
            ['variables', 'numeric value', 'endvariables', 'call processValue(value)'],
            [{ name: 'value', dataType: 'numeric', line: 1 }],
            signatures
        );

        assert.deepStrictEqual([...usage.readVariables], ['value']);
        assert.deepStrictEqual(usage.initializedVariables, new Set());
        assert.deepStrictEqual(usage.uninitializedReads, [
            { name: 'value', line: 3, start: 'call processValue(value)'.lastIndexOf('value') },
        ]);
    });

    test('treats an argument without a matching parameter direction conservatively', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            { lines: ['entry noParameters'], parameters: [] },
        ]);
        const callLine = 'call noParameters(value)';
        const usage = analyzer.getUsageSummary(
            ['variables', 'numeric value', 'endvariables', callLine],
            [{ name: 'value', dataType: 'numeric', line: 1 }],
            signatures
        );

        assert.deepStrictEqual([...usage.readVariables], ['value']);
        assert.deepStrictEqual(usage.initializedVariables, new Set());
        assert.deepStrictEqual(usage.uninitializedReads, [
            { name: 'value', line: 3, start: callLine.lastIndexOf('value') },
        ]);
    });

    for (const target of ['"OTHER"', 'dynamicTarget', '$instancename', '$INSTANCENAME']) {
        test(`resolves a local output only for the current instance via ${target}`, () => {
            const analyzer = new VariableUsageAnalyzer();
            const signatures = analyzer.getCallableSignatures([
                {
                    lines: ['operation calculate'],
                    parameters: [{ name: 'result', dataType: 'numeric', line: 1, direction: 'out' }],
                },
            ]);
            const line = `activate/sync ${target}.calculate(value)`;
            const usage = analyzer.getUsageSummary(
                ['variables', 'numeric value', 'endvariables', line],
                [{ name: 'value', dataType: 'numeric', line: 1 }],
                signatures
            );
            const local = target.toLowerCase() === '$instancename';
            assert.strictEqual(usage.initializedVariables.has('value'), local);
            assert.deepStrictEqual(usage.uninitializedReads, local ? [] : [
                { name: 'value', line: 3, start: line.indexOf('value') },
            ]);
        });
    }

    test('uses local operation parameter directions for activate', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['operation calcula'],
                parameters: [{ name: 'pNrCalculo', dataType: 'numeric', line: 1, direction: 'in' }],
            },
        ]);
        const usage = analyzer.getUsageSummary(
            [
                'variables',
                'numeric vCalculo',
                'endvariables',
                'activate $instancename.calcula(vCalculo)',
            ],
            [{ name: 'vCalculo', dataType: 'numeric', line: 1 }],
            signatures
        );

        assert.deepStrictEqual(usage.uninitializedReads, [{ name: 'vCalculo', line: 3, start: 31 }]);
    });

    test('reads and initializes an inout argument only on the current instance', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['operation change'],
                parameters: [{ name: 'param', dataType: 'numeric', line: 1, direction: 'inout' }],
            },
        ]);
        const usage = analyzer.getUsageSummary(
            [
                'variables',
                'numeric first, second',
                'endvariables',
                'activate "OTHER".change(first) activate $instancename.change(second)',
            ],
            ['first', 'second'].map((name) => ({ name, dataType: 'numeric', line: 1 })),
            signatures
        );
        assert.deepStrictEqual([...usage.initializedVariables], ['second']);
        assert.deepStrictEqual(usage.uninitializedReads.map((read) => read.name), ['first', 'second']);
    });

    test('processes call and activate invocations on one line in source order', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['entry setWithCall'],
                parameters: [{ name: 'outputValue', dataType: 'numeric', line: 1, direction: 'out' }],
            },
            {
                lines: ['operation readWithActivate'],
                parameters: [{ name: 'inputValue', dataType: 'numeric', line: 1, direction: 'in' }],
            },
            {
                lines: ['entry readWithCall'],
                parameters: [{ name: 'inputValue', dataType: 'numeric', line: 1, direction: 'in' }],
            },
            {
                lines: ['operation setWithActivate'],
                parameters: [{ name: 'outputValue', dataType: 'numeric', line: 1, direction: 'out' }],
            },
        ]);
        const value = [{ name: 'value', dataType: 'numeric', line: 1 }];
        const setBeforeRead =
            'call setWithCall(value) activate "COMPONENT".readWithActivate(value) call readWithCall(value) activate "COMPONENT".setWithActivate(value)';
        const initializedUsage = analyzer.getUsageSummary(
            ['variables', 'numeric value', 'endvariables', setBeforeRead],
            value,
            signatures
        );
        const readBeforeSet = 'activate "COMPONENT".readWithActivate(value) call setWithCall(value)';
        const uninitializedUsage = analyzer.getUsageSummary(
            ['variables', 'numeric value', 'endvariables', readBeforeSet],
            value,
            signatures
        );

        assert.deepStrictEqual([...initializedUsage.readVariables], ['value']);
        assert.deepStrictEqual(initializedUsage.initializedVariables, new Set(['value']));
        assert.deepStrictEqual(initializedUsage.uninitializedReads, []);
        assert.deepStrictEqual(uninitializedUsage.initializedVariables, new Set(['value']));
        assert.deepStrictEqual(uninitializedUsage.uninitializedReads, [
            { name: 'value', line: 3, start: readBeforeSet.indexOf('value') },
        ]);
    });

    test('preserves call write order around interpolated reads on the same line', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['entry setValue'],
                parameters: [{ name: 'outputValue', dataType: 'numeric', line: 1, direction: 'out' }],
            },
        ]);
        const readBeforeCall = 'message "%%value%%%" call setValue(value) message "done"';
        const readAfterCall = 'call setValue(value) message "%%value%%%"';
        const declaredVariables = [{ name: 'value', dataType: 'numeric', line: 1 }];
        const readBeforeCallUsage = analyzer.getUsageSummary(
            ['variables', 'numeric value', 'endvariables', readBeforeCall],
            declaredVariables,
            signatures
        );
        const readAfterCallUsage = analyzer.getUsageSummary(
            ['variables', 'numeric value', 'endvariables', readAfterCall],
            declaredVariables,
            signatures
        );

        assert.deepStrictEqual([...readBeforeCallUsage.readVariables], ['value']);
        assert.deepStrictEqual(readBeforeCallUsage.initializedVariables, new Set(['value']));
        assert.deepStrictEqual(readBeforeCallUsage.uninitializedReads, [
            { name: 'value', line: 3, start: readBeforeCall.indexOf('value') },
        ]);
        assert.deepStrictEqual(readAfterCallUsage.initializedVariables, new Set(['value']));
        assert.deepStrictEqual(readAfterCallUsage.uninitializedReads, []);
    });

    test('continues after a continued invocation closes before another invocation on that line', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['entry setValue'],
                parameters: [{ name: 'outputValue', dataType: 'numeric', line: 1, direction: 'out' }],
            },
            {
                lines: ['operation readValue'],
                parameters: [{ name: 'inputValue', dataType: 'numeric', line: 1, direction: 'in' }],
            },
        ]);
        const finalLine = '    value) activate "COMPONENT".readValue(value)';
        const usage = analyzer.getUsageSummary(
            ['variables', 'numeric value', 'endvariables', 'call setValue(%\\', finalLine],
            [{ name: 'value', dataType: 'numeric', line: 1 }],
            signatures
        );

        assert.deepStrictEqual([...usage.readVariables], ['value']);
        assert.deepStrictEqual(usage.initializedVariables, new Set(['value']));
        assert.deepStrictEqual(usage.uninitializedReads, []);
    });

    test('keeps nested argument commas from shifting later parameter directions', () => {
        const analyzer = new VariableUsageAnalyzer();
        const signatures = analyzer.getCallableSignatures([
            {
                lines: ['entry calculateValue'],
                parameters: [
                    { name: 'inputValue', dataType: 'numeric', line: 1, direction: 'in' },
                    { name: 'outputValue', dataType: 'numeric', line: 1, direction: 'out' },
                ],
            },
        ]);
        const callLine = 'call calculateValue($concat(value, "text, with comma"), result)';
        const usage = analyzer.getUsageSummary(
            ['variables', 'numeric value, result', 'endvariables', callLine],
            [
                { name: 'value', dataType: 'numeric', line: 1 },
                { name: 'result', dataType: 'numeric', line: 1 },
            ],
            signatures
        );

        assert.deepStrictEqual([...usage.readVariables], ['value']);
        assert.deepStrictEqual(usage.initializedVariables, new Set(['result']));
        assert.deepStrictEqual(usage.uninitializedReads, [
            { name: 'value', line: 3, start: callLine.indexOf('value') },
        ]);
    });

    test('does not recognize invocation text inside strings or comments', () => {
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            [
                'variables',
                'numeric value',
                'endvariables',
                'message "call setValue(value)" ; call setValue(value)',
            ],
            [{ name: 'value', dataType: 'numeric', line: 1 }]
        );

        assert.deepStrictEqual([...usage.readVariables], []);
        assert.deepStrictEqual(usage.initializedVariables, new Set());
        assert.deepStrictEqual(usage.uninitializedReads, []);
    });

    test('recognizes a library-qualified call with an explicitly qualified signature', () => {
        const signatures: CallableSignatures = {
            calls: new Map<string, readonly ('in' | 'out' | 'inout')[]>([
                ['lib::writevalue', ['out']],
            ]),
            activations: new Map<string, readonly ('in' | 'out' | 'inout')[]>(),
        };
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            ['variables', 'numeric value', 'endvariables', 'call LIB::writeValue(value)'],
            [{ name: 'value', dataType: 'numeric', line: 1 }],
            signatures
        );

        assert.deepStrictEqual([...usage.readVariables], []);
        assert.deepStrictEqual(usage.initializedVariables, new Set(['value']));
        assert.deepStrictEqual(usage.uninitializedReads, []);
    });

    test('does not resolve a library-qualified call to a local homonym', () => {
        const analyzer = new VariableUsageAnalyzer();
        const localSignature = analyzer.getCallableSignatures([
            {
                lines: ['entry writeValue'],
                parameters: [{ name: 'outputValue', dataType: 'numeric', line: 1, direction: 'out' }],
            },
        ]);
        const callLine = 'call LIB::writeValue(value)';
        const usage = analyzer.getUsageSummary(
            ['variables', 'numeric value', 'endvariables', callLine],
            [{ name: 'value', dataType: 'numeric', line: 1 }],
            localSignature
        );

        assert.deepStrictEqual([...usage.readVariables], ['value']);
        assert.deepStrictEqual(usage.initializedVariables, new Set());
        assert.deepStrictEqual(usage.uninitializedReads, [
            { name: 'value', line: 3, start: callLine.lastIndexOf('value') },
        ]);
    });

    test('reports a direct read before its first assignment', () => {
        const usage = new VariableUsageAnalyzer().getUsageSummary(
            ['variables', 'string value, result', 'endvariables', 'result = value', 'value = "ready"'],
            [
                { name: 'value', dataType: 'string', line: 1 },
                { name: 'result', dataType: 'string', line: 1 },
            ]
        );

        assert.deepStrictEqual([...usage.readVariables], ['value']);
        assert.deepStrictEqual(usage.uninitializedReads, [{ name: 'value', line: 3, start: 9 }]);
    });

    test('ignores variables in strings with Uniface escaped delimiters and continuations', () => {
        const usedVariables = new VariableUsageAnalyzer().getUsedVariables(
            [
                'variables',
                'string value, value2, unusedValue',
                'endvariables',
                'message "text %%" value %\\',
                'value2"',
            ],
            variables
        );

        assert.deepStrictEqual([...usedVariables], []);
    });

    test('finds code after a continued literal ending with %%%', () => {
        const usedVariables = new VariableUsageAnalyzer().getUsedVariables(
            [
                'variables',
                'string remainingText, actualVariable',
                'endvariables',
                'message "progress %%%, %\\',
                '    followed by remainingText" + actualVariable',
            ],
            [
                { name: 'remainingText', dataType: 'string', line: 1 },
                { name: 'actualVariable', dataType: 'string', line: 1 },
            ]
        );

        assert.deepStrictEqual([...usedVariables], ['actualVariable']);
    });

    test('does not count variables written inside blockdata as used', () => {
        const usedVariables = new VariableUsageAnalyzer().getUsedVariables(
            ['variables', 'string value', 'endvariables', 'dsTexto: blockdata @', 'value', '@'],
            [{ name: 'value', dataType: 'string', line: 1 }]
        );

        assert.deepStrictEqual([...usedVariables], []);
    });

    test('does not end the variables block at endvariables inside a continued comment', () => {
        const usedVariables = new VariableUsageAnalyzer().getUsedVariables(
            [
                'variables',
                'string value, value2, unusedValue ; nota %\\',
                'endvariables',
                'value = 1',
                'endvariables',
                'value2 = value2 + 2',
            ],
            variables
        );

        assert.deepStrictEqual([...usedVariables], ['value2']);
    });
});
