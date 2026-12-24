import * as assert from 'node:assert';
import { ProcCodeSanitizer } from '../procCodeSanitizer';

suite('ProcCodeSanitizer', () => {
    test('masks literals, constants, entity fields, and struct fields without changing positions', () => {
        const code = 'value = "text" + <CONSTANT> + field.entity + data->property ; comment';
        const sanitized = new ProcCodeSanitizer().sanitize(code);

        assert.strictEqual(sanitized.length, code.length);
        assert.doesNotMatch(sanitized, /text|CONSTANT|field|entity|property|comment/);
        assert.match(sanitized, /value/);
        assert.match(sanitized, /data->/);
    });

    test('masks extraction parameters from struct access chains while preserving the root', () => {
        const code = 'numericResult = outputData->value->amount[round, 6]';
        const sanitized = new ProcCodeSanitizer().sanitize(code);

        assert.strictEqual(sanitized.length, code.length);
        assert.match(sanitized, /outputData/);
        assert.doesNotMatch(sanitized.slice(sanitized.indexOf('outputData')), /value|amount|round/);
    });

    test('masks a string continued with %\\ until its closing delimiter on the next line', () => {
        const lines = [
            'value = "first line %\\',
            '    second line with identifier"',
            'otherValue = 1',
        ];

        const sanitizedLines = new ProcCodeSanitizer().sanitizeLines(lines);

        assert.strictEqual(sanitizedLines[0].length, lines[0].length);
        assert.strictEqual(sanitizedLines[1].length, lines[1].length);
        assert.doesNotMatch(sanitizedLines[1], /second|identifier/);
        assert.match(sanitizedLines[2], /otherValue/);
    });

    test('keeps strings open after a Uniface escaped delimiter', () => {
        const code = 'message "text %%" undeclaredVariable"';
        const sanitized = new ProcCodeSanitizer().sanitize(code);

        assert.strictEqual(sanitized.length, code.length);
        assert.doesNotMatch(sanitized, /undeclaredVariable/);
    });

    test('closes strings after a Uniface variable interpolation ending in %%%', () => {
        const code = 'message "%%sampleValue%%%" undeclaredVariable';
        const sanitized = new ProcCodeSanitizer().sanitize(code);

        assert.strictEqual(sanitized.length, code.length);
        assert.doesNotMatch(sanitized, /sampleValue/);
        assert.match(sanitized, /undeclaredVariable/);
    });

    test('preserves code in interpolated procfunctions while masking their string arguments', () => {
        const code =
            'resultData->output = "(%%$item("FIELD_ONE", itemData)%%%)"';
        const sanitized = new ProcCodeSanitizer().sanitize(code);

        assert.strictEqual(sanitized.length, code.length);
        assert.doesNotMatch(sanitized, /FIELD_ONE/);
        assert.match(sanitized, /itemData/);
    });

    test('keeps a closing quote after an interpolation ending in %%% before a continuation', () => {
        const lines = [
            'message "%%sampleValue%%%%", %\\',
            '    "stringArgument", undeclaredVariable',
        ];
        const sanitizedLines = new ProcCodeSanitizer().sanitizeLines(lines);

        assert.doesNotMatch(sanitizedLines[1], /stringArgument/);
        assert.match(sanitizedLines[1], /undeclaredVariable/);
    });

    test('keeps a continued literal open after %%% and exposes code after its closing quote', () => {
        const lines = [
            'message "progress %%%, %\\',
            '    followed by remainingText" + actualVariable',
        ];

        const sanitizedLines = new ProcCodeSanitizer().sanitizeLines(lines);

        assert.doesNotMatch(sanitizedLines[1], /followed|remainingText/);
        assert.match(sanitizedLines[1], /actualVariable/);
    });

    test('masks blockdata content without masking code that follows it', () => {
        const lines = ['dsTexto: blockdata +', 'undeclaredValue = 1', '+', 'actualValue = 1'];
        const sanitizedLines = new ProcCodeSanitizer().sanitizeLines(lines);

        assert.ok(
            sanitizedLines.slice(0, 3).every((line) => !/undeclaredValue|blockdata/.test(line))
        );
        assert.match(sanitizedLines[3], /actualValue/);
    });

    test('finds roots of variable interpolations without treating literal text as code', () => {
        const lines = [
            'message "%%undeclaredValue%%%"',
            'message "%%declaredValue->field%%%"',
            'message "%%entity.field%%%"',
        ];

        const references = new ProcCodeSanitizer().getInterpolatedVariables(lines);

        assert.deepStrictEqual(references, [
            [{ name: 'undeclaredValue', start: 11 }],
            [{ name: 'declaredValue', start: 11 }],
            [],
        ]);
    });

    test('finds interpolations after literal percent escapes', () => {
        const references = new ProcCodeSanitizer().getInterpolatedVariables([
            'message "progresso %%10 %%missing%%%"',
        ]);

        assert.deepStrictEqual(references, [[{ name: 'missing', start: 26 }]]);
    });

    test('finds interpolations after Uniface escaped string delimiters', () => {
        const lines = [
            'message "prefix %%" %%missingDouble%%%"',
            "message 'prefix %%' %%missingSingle%%%'",
        ];

        const references = new ProcCodeSanitizer().getInterpolatedVariables(lines);

        assert.deepStrictEqual(references, [
            [{ name: 'missingDouble', start: 22 }],
            [{ name: 'missingSingle', start: 22 }],
        ]);
    });

    test('ignores interpolations on a line continued from a comment', () => {
        const lines = ['; nota %\\', 'message "%%ignoredValue%%%"', 'message "%%usedValue%%%"'];

        const references = new ProcCodeSanitizer().getInterpolatedVariables(lines);

        assert.deepStrictEqual(references, [[], [], [{ name: 'usedValue', start: 11 }]]);
    });

    test('masks the code of a line continued from a comment', () => {
        const lines = ['x = 1 ; nota %\\', 'y = z'];

        assert.deepStrictEqual(new ProcCodeSanitizer().sanitizeLines(lines)[1], '     ');
    });

    test('ignores interpolations on a line continued from a comment followed by another comment', () => {
        const lines = ['; nota %\\ ; detalhe', 'message "%%ignoredValue%%%"'];

        const references = new ProcCodeSanitizer().getInterpolatedVariables(lines);

        assert.deepStrictEqual(references, [[], []]);
    });

    test('keeps the code of a line continued from code followed by a comment', () => {
        const lines = ['x = 1 %\\ ; nota', 'y = z'];

        assert.deepStrictEqual(new ProcCodeSanitizer().sanitizeLines(lines)[1], 'y = z');
    });

    test('masks the line continued from a comment after a string holding a marker', () => {
        const lines = ['x = "a %\\ ; b" ; nota %\\', 'y = z'];

        assert.deepStrictEqual(new ProcCodeSanitizer().sanitizeLines(lines)[1], '     ');
    });

    test('resets the string state after a line continued from a comment', () => {
        const lines = ['x = "%%$ a ; b %\\', 'c', 'message "%%vUsed%%%"'];

        const references = new ProcCodeSanitizer().getInterpolatedVariables(lines);

        assert.deepStrictEqual(references[2], [{ name: 'vUsed', start: 11 }]);
    });

    test('ignores interpolations in a continued comment and resumes on the next statement', () => {
        const lines = [
            '; comment %\\',
            'message "%%ignored%%%"',
            'message "%%actual%%%"',
        ];
        const references = new ProcCodeSanitizer().getInterpolatedVariables(lines);
        assert.deepStrictEqual(references, [[], [], [{ name: 'actual', start: 11 }]]);
    });
});
