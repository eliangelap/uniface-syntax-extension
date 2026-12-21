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
    ';@type TCaseMembers {',
    ';    numeric Id',
    ';    string id',
    ';    TEndereco Endereco',
    ';}',
];

const declaredVariables: DeclaredVariable[] = [
    { name: 'vStc', dataType: 'struct', line: 0, typeAnnotation: 'TPessoa' },
    { name: 'vPlain', dataType: 'struct', line: 0 },
    { name: 'vMissing', dataType: 'struct', line: 0, typeAnnotation: 'TMissing' },
    { name: 'vText', dataType: 'string', line: 0, typeAnnotation: 'TPessoa' },
    { name: 'vCase', dataType: 'struct', line: 0, typeAnnotation: 'TCaseMembers' },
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
    test('should return no completions for a struct annotated with an unknown type', () => {
        assert.deepStrictEqual(complete('vMissing->').completions, []);
    });

    test('should not handle annotated non-struct variables', () => {
        assert.strictEqual(complete('vText->').completions, undefined);
    });

    test('should list members whose names differ only by case as distinct entries', () => {
        assert.deepStrictEqual(labelsOf(complete('vCase->').completions), ['Id', 'id', 'Endereco']);
    });

    test('should return no completions after a member written in a different case', () => {
        assert.deepStrictEqual(complete('vCase->ENDERECO->').completions, []);
    });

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
            assert.deepStrictEqual(completion.range, {
                inserting: new vscode.Range(line, 10, line, 12),
                replacing: new vscode.Range(line, 10, line, 12),
            });
        }
    });

    test('should replace the rest of the word after the cursor when completing mid-word', () => {
        const documentLines = [...typeDefinitions, 'x = vStc->nm_pessoa = 1'];
        const line = documentLines.length - 1;

        const completions = new GetStructMemberCompletions().execute(
            documentLines,
            new vscode.Position(line, 12),
            declaredVariables
        );

        assert.ok(completions && completions.length > 0);
        for (const completion of completions) {
            assert.deepStrictEqual(completion.range, {
                inserting: new vscode.Range(line, 10, line, 12),
                replacing: new vscode.Range(line, 10, line, 19),
            });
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

    test('should return undefined for a comment after a code arrow', () => {
        assert.strictEqual(complete('  vStc-> ; note about').completions, undefined);
    });

    test('should return undefined for a string after a code arrow', () => {
        assert.strictEqual(complete('  vX = vStc->"text ').completions, undefined);
    });

    test('should not suggest members of a type named after the primitive type of a member', () => {
        const documentLines = [
            ';@type Numeric {',
            ';    string x',
            ';}',
            ';@type TPessoa {',
            ';    numeric idade',
            ';}',
            'vStc->idade->',
        ];
        const position = new vscode.Position(documentLines.length - 1, documentLines[6].length);

        const completions = new GetStructMemberCompletions().execute(
            documentLines,
            position,
            declaredVariables
        );

        assert.deepStrictEqual(completions, []);
    });
});
