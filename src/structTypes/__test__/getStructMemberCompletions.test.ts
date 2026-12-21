import * as assert from 'node:assert';
import * as vscode from 'vscode';
import type { DeclaredVariable } from '../../code/getVariablesFromBlock.use.case';
import { GetStructMemberCompletions } from '../getStructMemberCompletions';

const typeDefinitions = [
    ';@type TEndereco {',
    ';    string cidade',
    ';    string? uf',
    ';}',
    ';@type TPessoa {',
    ';    string nm_pessoa',
    ';    TEndereco endereco',
    ';    TEndereco[] enderecos',
    ';}',
];

const declaredVariables: DeclaredVariable[] = [
    { name: 'vStc', dataType: 'struct', line: 0, typeAnnotation: 'TPessoa' },
    { name: 'vPlain', dataType: 'struct', line: 0 },
];

function complete(codeLine: string, linesBefore: string[] = []) {
    const documentLines = [...typeDefinitions, ...linesBefore, codeLine];
    const position = new vscode.Position(documentLines.length - 1, codeLine.length);
    return {
        completions: new GetStructMemberCompletions().execute(
            documentLines,
            position,
            declaredVariables
        ),
        line: position.line,
    };
}

function labelsOf(completions: vscode.CompletionItem[] | undefined) {
    return completions?.map((completion) => completion.label);
}

suite('GetStructMemberCompletions', () => {
    test('should list the members of an annotated struct variable', () => {
        assert.deepStrictEqual(labelsOf(complete('vStc->').completions), [
            'nm_pessoa',
            'endereco',
            'enderecos',
        ]);
    });

    test('should list the members at the end of a nested indexed path', () => {
        assert.deepStrictEqual(labelsOf(complete('x = vStc->enderecos{1}->').completions), [
            'cidade',
            'uf',
        ]);
    });

    test('should cover the partial member with the completion range', () => {
        const { completions, line } = complete('x = vStc->nm');

        assert.ok(completions && completions.length > 0);
        for (const completion of completions) {
            assert.deepStrictEqual(completion.range, new vscode.Range(line, 10, line, 12));
        }
    });

    test('should return an empty list when the member path does not resolve', () => {
        assert.deepStrictEqual(complete('vStc->nm_pessoa->').completions, []);
    });

    test('should return undefined when there is no member access', () => {
        assert.strictEqual(complete('vStc = 1').completions, undefined);
    });

    test('should return undefined for a struct without type annotation', () => {
        assert.strictEqual(complete('vPlain->').completions, undefined);
    });

    test('should return undefined for an undeclared variable', () => {
        assert.strictEqual(complete('vOther->').completions, undefined);
    });

    test('should return undefined for an arrow inside a string', () => {
        assert.strictEqual(complete('x = "vStc->').completions, undefined);
    });

    test('should return undefined for an arrow inside a multi-line string', () => {
        assert.strictEqual(complete('vStc->', ['x = "first line %\\']).completions, undefined);
    });

    test('should return undefined for an arrow inside a trailing comment', () => {
        assert.strictEqual(complete('x = 1 ; vStc->').completions, undefined);
    });
});
