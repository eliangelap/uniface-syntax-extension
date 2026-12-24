import * as assert from 'node:assert';
import { BlockCode } from '../../code/getBlockAroundPosition.use.case';
import { UndeclaredVariableUsageAnalyzer } from '../undeclaredVariableUsageAnalyzer';
import { unknownLabelDiagnosticCode } from '../undeclaredVariablesDiagnosticPublisher';

suite('UndeclaredVariableUsageAnalyzer', () => {
    test('finds undeclared assignment and statement arguments', () => {
        const block: BlockCode = {
            text: '',
            startLine: 10,
            lines: [
                'entry sample',
                'params',
                '    string parameter : in',
                'endparams',
                'variables',
                '    string declaredValue',
                'endvariables',
                'result = $replace(parameter, 1, "value", "other", -1)',
                'creocc "entity", index',
                '; ignoredComment = declaredValue',
                'declaredValue = "ignoredString"',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'parameter',
            'declaredValue',
        ]);

        assert.deepStrictEqual(
            usages.map((usage) => ({ name: usage.name, line: usage.range.start.line })),
            [
                { name: 'result', line: 17 },
                { name: 'index', line: 18 },
            ]
        );
    });

    test('matches declared variables without casing differences', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: ['entry sample', 'variables', 'string value', 'endvariables', 'VALUE = 1', 'end'],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, ['value']);

        assert.deepStrictEqual(usages, []);
    });

    test('ignores constants enclosed in angle brackets', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: ['entry sample', 'case <SAMPLE_STATUS>', 'end'],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages, []);
    });

    test('ignores include directives', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: ['entry sample', '#include LIB_SAMPLE:VALIDATE_CONTEXT', 'end'],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages, []);
    });

    test('ignores startdefine and enddefine directives', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: ['entry sample', '#startdefine CONTEXT', '#enddefine CONTEXT', 'end'],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages, []);
    });

    test('considers constants defined with #define declared in the block', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                '#define SAMPLE_CONTEXT = $string("<$componentname>, <$trigger>")',
                'message SAMPLE_CONTEXT',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages, []);
    });

    test('does not treat blockdata declarations and defines as code', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'payload: blockdata +',
                'variables',
                '#define IGNORED_CONSTANT = 1',
                'endvariables',
                '+',
                'actualValue = IGNORED_CONSTANT',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages.map((usage) => usage.name), [
            'actualValue',
            'IGNORED_CONSTANT',
        ]);
    });

    test('ignores function names in call statements but analyzes their arguments', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'call reportErrorMessage()',
                'call reportErrorMessage',
                'call sampleFunction(value)',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['value']);
    });

    test('ignores function names in single-line if calls but analyzes their arguments', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'if (isValid != 1 & processType != 3) call sendNotice("Invalid input")',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'isValid',
            'processType',
        ]);

        assert.deepStrictEqual(usages, []);

        const usagesWithUndeclaredArgument = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(
            {
                ...block,
                lines: ['entry sample', 'if (isValid = 1) CALL sendNotice(undeclaredValue)', 'end'],
            },
            ['isValid']
        );

        assert.deepStrictEqual(usagesWithUndeclaredArgument.map((usage) => usage.name), [
            'undeclaredValue',
        ]);
    });

    test('ignores identifiers inside strings continued with %\\', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'if (v_in_achou)',
                '    $errorMessage$ = "Total %%itemCount for item %\\',
                '        %%itemCode%%% exceeds the configured limit" ;;; comment',
                'endif',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'v_in_achou',
        ]);

        assert.deepStrictEqual(usages, []);
    });

    test('finds undeclared variables interpolated in strings', () => {
        const block: BlockCode = {
            text: '',
            startLine: 10,
            lines: [
                'entry sample',
                'variables',
                '    string declaredValue',
                'endvariables',
                'declaredValue = "%%undeclaredValue%%% variável não declarada"',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'declaredValue',
        ]);

        assert.deepStrictEqual(
            usages.map((usage) => ({
                name: usage.name,
                line: usage.range.start.line,
                start: usage.range.start.character,
                end: usage.range.end.character,
            })),
            [{ name: 'undeclaredValue', line: 14, start: 19, end: 34 }]
        );
    });

    test('finds interpolated variables after Uniface escaped string delimiters', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'message "prefix %%" %%missingDouble%%%"',
                "message 'prefix %%' %%missingSingle%%%'",
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages.map((usage) => usage.name), [
            'missingDouble',
            'missingSingle',
        ]);
    });

    test('accepts declared variables and validates only the root of interpolated struct access', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'variables',
                '    string declaredValue',
                'endvariables',
                'message "%%declaredValue%%% %%undeclaredValue->field%%%"',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'declaredValue',
        ]);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['undeclaredValue']);
    });

    test('ignores functions provided by includes while validating their arguments', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                '#include LIB_SAMPLE:CHECK_DUE_DATE',
                'if (!isDueDateValid(order.date, undeclaredArgument))',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['undeclaredArgument']);
    });

    test('ignores direct entity arguments in $dbocc while validating the rest of the expression', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'if ($dbocc(sampleEntity) <= 0)',
                '    errorMessage = undeclaredValue',
                'endif',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'errorMessage',
        ]);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['undeclaredValue']);
    });

    test('ignores direct entity arguments in $curocc while validating the rest of the expression', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'if ($curocc(sampleEntity) <= 0)',
                '    errorMessage = undeclaredValue',
                'endif',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'errorMessage',
        ]);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['undeclaredValue']);
    });

    test('ignores statement modifiers but analyzes variables after them', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'clear/e "sampleEntity"',
                'clear/all SAMPLE_VARIABLE',
                'store/e/complete "sampleEntity"',
                'store/E/COMPLETE undeclaredValue',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages.map((usage) => usage.name), [
            'SAMPLE_VARIABLE',
            'undeclaredValue',
        ]);
    });

    test('validates only the root variable of struct access chains', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'inputData->unitCode = requestData->payload->item->code',
                'end',
            ],
        };

        const usageAnalyzer = new UndeclaredVariableUsageAnalyzer();

        assert.deepStrictEqual(
            usageAnalyzer.getUndeclaredUsages(block, ['inputData', 'requestData']),
            []
        );
        assert.deepStrictEqual(
            usageAnalyzer.getUndeclaredUsages(block, ['inputData']).map((usage) => usage.name),
            ['requestData']
        );
    });

    test('ignores extraction parameters from struct access chains while validating the root', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'numericResult = outputData->value->amount[round, 6]',
                'end',
            ],
        };
        const usageAnalyzer = new UndeclaredVariableUsageAnalyzer();

        assert.deepStrictEqual(
            usageAnalyzer.getUndeclaredUsages(
                block,
                ['numericResult', 'outputData'],
                [
                    { name: 'numericResult', dataType: 'numeric', line: 0 },
                    { name: 'outputData', dataType: 'struct', line: 0 },
                ]
            ),
            []
        );
        assert.deepStrictEqual(
            usageAnalyzer.getUndeclaredUsages(block, ['numericResult']).map((usage) => usage.name),
            ['outputData']
        );
    });

    test('ignores struct fields passed to procfunctions while validating the struct root', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'if ($status < 0 | ($number(responseData->statusCode) != 200 & $number(responseData->statusCode) != 201))',
                '    $errorText$ = $concat("Response code ", responseData->statusCode, " ", responseData->body, <SAMPLE_CONTEXT>)',
                'endif',
                'end',
            ],
        };
        const usageAnalyzer = new UndeclaredVariableUsageAnalyzer();

        assert.deepStrictEqual(usageAnalyzer.getUndeclaredUsages(block, ['responseData']), []);
        assert.deepStrictEqual(usageAnalyzer.getUndeclaredUsages(block, []).map((usage) => usage.name), [
            'responseData',
            'responseData',
            'responseData',
            'responseData',
        ]);
    });

    test('ignores to in for statements while validating the loop limit', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: ['entry sample', 'for contador = 1 to limite', 'endfor', 'end'],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, ['contador']);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['limite']);
    });

    test('ignores operation names in activate statements while validating arguments', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'activate $instancename.refreshSampleStatus(inputData, $errorMessage$)',
                'activate instanceName.updateSampleStatus(inputData, "", "")',
                'activate "SAMPLE_COMPONENT".GET_FIELD("SAMPLE_ENTITY", resultMapping)',
                'activate instanceName.otherOperation(undeclaredArgument)',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'inputData',
            'instanceName',
            'resultMapping',
        ]);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['undeclaredArgument']);
    });

    test('ignores operation names in activate statements continued with %\\', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'activate "SAMPLE_COMPONENT".PROCESS_SAMPLE %\\ ;;;; continued command',
                '    (firstValue, secondValue, undeclaredArgument, $errorMessage$)',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'firstValue',
            'secondValue',
        ]);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['undeclaredArgument']);
    });

    test('ignores string arguments after an interpolation ending in %%% across continuation lines', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'activate "SAMPLE_COMPONENT".GET_FIELD("SAMPLE_ENTITY", "field=%%field.sampleEntity%%%%", %\\',
                '    "fieldLabel", "", fieldLabel, $errorMessage$)',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'fieldLabel',
        ]);

        assert.deepStrictEqual(usages, []);
    });

    test('validates variables in interpolated procfunctions without reporting their string arguments', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'resultData->output = "(%%$item("FIELD_ONE", itemData)%%%)%%$item("FIELD_TWO", itemData)%%%"',
                'end',
            ],
        };
        const usageAnalyzer = new UndeclaredVariableUsageAnalyzer();

        assert.deepStrictEqual(usageAnalyzer.getUndeclaredUsages(block, ['resultData', 'itemData']), []);
        assert.deepStrictEqual(
            usageAnalyzer.getUndeclaredUsages(block, ['resultData']).map((usage) => usage.name),
            ['itemData', 'itemData']
        );
    });

    test('ignores identifiers in a continued literal ending with %%% and finds code after it', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'message "progress %%%, %\\',
                '    followed by remainingText" + actualVariable',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['actualVariable']);
    });

    test('ignores qualified entity fields while validating the remaining expression', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'fieldOne.sampleEntity = entityValue',
                'fieldOne.sampleEntity/init = entityValue',
                'fieldOne.sampleEntity/INIT = entityValue',
                'fieldTwo.sampleEntity = undeclaredValue',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'entityValue',
        ]);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['undeclaredValue']);
    });

    test('ignores function calls while validating other identifiers', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'result = RETURNINGFUNCTION() + undeclaredValue',
                'returningFunction = 1',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(
            block,
            ['result']
        );

        assert.deepStrictEqual(usages.map((usage) => usage.name), [
            'undeclaredValue',
            'returningFunction',
        ]);
    });

    test('ignores selectdb fields while validating conditions and the destination variable', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'selectdb fieldOne, %\\',
                '    fieldTwo %\\',
                '    from "SAMPLE_TABLE" %\\',
                '    u_where keyField.SAMPLE_TABLE = undeclaredCondition %\\',
                '    to undeclaredDestination',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages.map((usage) => usage.name), [
            'undeclaredCondition',
            'undeclaredDestination',
        ]);
    });

    test('validates goto labels within the same block without treating them as variables', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'goto PROX_ITEM',
                'Prox_Item: declaredValue = 1',
                'goto missingLabel',
                'undeclaredValue = 1',
                '; goto ignoredLabel',
                '; ignoredLabel:',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'declaredValue',
        ]);

        assert.deepStrictEqual(
            usages.map((usage) => ({ name: usage.name, code: usage.diagnosticCode })),
            [
                { name: 'missingLabel', code: unknownLabelDiagnosticCode },
                { name: 'undeclaredValue', code: undefined },
            ]
        );
        assert.strictEqual(usages[0].message, 'Label "missingLabel" is not declared in this block.');
    });

    test('resolves continued goto and maps unknown labels to their original range', () => {
        const lines = [
            'entry sample',
            'goto %\\',
            '  used',
            'used:',
            'goto miss%\\',
            'ing',
            'end',
        ];
        const block = { text: lines.join('\n'), startLine: 5, lines };
        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);
        assert.deepStrictEqual(usages.map((usage) => ({
            name: usage.name,
            code: usage.diagnosticCode,
            start: [usage.range.start.line, usage.range.start.character],
            end: [usage.range.end.line, usage.range.end.character],
        })), [{
            name: 'missing',
            code: unknownLabelDiagnosticCode,
            start: [9, 5],
            end: [10, 3],
        }]);
    });

    test('ignores entity fields in compare next and previous statements', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'compare/previous (fieldOne, fieldTwo, fieldThree) from "sampleEntity"',
                'COMPARE / NEXT (fieldOne, fieldTwo, fieldThree) FROM "sampleEntity"',
                'compare/previous (fieldFour, fieldFive)',
                'COMPARE / NEXT (fieldFour, fieldFive)',
                'undeclaredValue = 1',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['undeclaredValue']);
    });

    test('validates extraction parameters for date, time, and datetime values', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'result = $date[D] + $date[1,4] + $date[5, 6] + $clock[h] + $datim[s]',
                'result = vDate[Mmm*] + vTime[T] + vDatetime[clock] + vDatetime[Y]',
                'result = undeclaredValue',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(
            block,
            ['result', 'vDate', 'vTime', 'vDatetime'],
            [
                { name: 'vDate', dataType: 'date', line: 0 },
                { name: 'vTime', dataType: 'time', line: 0 },
                { name: 'vDatetime', dataType: 'datetime', line: 0 },
            ]
        );

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['undeclaredValue']);
    });

    test('ignores extraction parameters for declared values', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'result = vDate[H] + vTime[Y] + vDatetime[invalid] + vString[customParameter]',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(
            block,
            ['result', 'vDate', 'vTime', 'vDatetime', 'vString'],
            [
                { name: 'vDate', dataType: 'date', line: 0 },
                { name: 'vTime', dataType: 'time', line: 0 },
                { name: 'vDatetime', dataType: 'datetime', line: 0 },
                { name: 'vString', dataType: 'string', line: 0 },
            ]
        );

        assert.deepStrictEqual(usages, []);
    });

    test('validates numeric extraction parameters', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'vQtAplicacao = vQtAplicacao[round,2] + vQtAplicacao[trunc] + vQtAplicacao[F] + vQtAplicacao[R]',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(
            block,
            ['vQtAplicacao'],
            [{ name: 'vQtAplicacao', dataType: 'numeric', line: 0 }]
        );

        assert.deepStrictEqual(usages, []);
    });

    test('ignores extraction parameters applied to numeric arithmetic expressions', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'v_nr_perc = ((v_nr_atual / v_nr_total) * 100)[round]',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(
            block,
            ['v_nr_perc', 'v_nr_atual', 'v_nr_total'],
            [
                { name: 'v_nr_perc', dataType: 'numeric', line: 0 },
                { name: 'v_nr_atual', dataType: 'numeric', line: 0 },
                { name: 'v_nr_total', dataType: 'numeric', line: 0 },
            ]
        );

        assert.deepStrictEqual(usages, []);
    });

    test('accepts extraction parameters for qualified entity fields', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'numericValue.sampleEntity = numericValue.sampleEntity[round, 2]',
                'dateValue.sampleEntity = dateValue.sampleEntity[D]',
                'timeValue.sampleEntity = timeValue.sampleEntity[N]',
                'datetimeValue.sampleEntity = datetimeValue.sampleEntity[clock]',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, []);

        assert.deepStrictEqual(usages, []);
    });

    test('ignores extraction parameter expressions for qualified entity fields', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'resultValue = sampleField.sampleEntity[$result + 1]',
                'resultValue = sampleField.sampleEntity[variableInsideParameter + 1]',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(block, [
            'resultValue',
        ]);

        assert.deepStrictEqual(usages, []);
    });

    test('ignores numeric extraction parameters while validating an undeclared variable root', () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'result = vQtAplicacao[round,texto] + vQtAplicacao[fraction,2] + missingValue[round,2]',
                'end',
            ],
        };

        const usages = new UndeclaredVariableUsageAnalyzer().getUndeclaredUsages(
            block,
            ['result', 'vQtAplicacao'],
            [{ name: 'vQtAplicacao', dataType: 'numeric', line: 0 }]
        );

        assert.deepStrictEqual(usages.map((usage) => usage.name), ['missingValue', 'round']);
    });
});
