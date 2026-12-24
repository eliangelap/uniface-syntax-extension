import * as assert from 'node:assert';
import * as vscode from 'vscode';
import type { StructTypeMember } from '../structType';
import { StructMembersToCompletionItems } from '../structMembersToCompletionItems';

function member(overrides: Partial<StructTypeMember>): StructTypeMember {
    return {
        name: 'nm_pessoa',
        dataType: 'string',
        isOptional: false,
        isArray: false,
        line: 0,
        ...overrides,
    };
}

function convertSingle(item: StructTypeMember, range?: vscode.Range): vscode.CompletionItem {
    const completions = new StructMembersToCompletionItems().execute([item], range);
    assert.strictEqual(completions.length, 1);
    return completions[0];
}

suite('StructMembersToCompletionItems', () => {
    test('should create a field completion named after the member', () => {
        const completion = convertSingle(member({ name: 'nm_pessoa' }));

        assert.strictEqual(completion.label, 'nm_pessoa');
        assert.strictEqual(completion.insertText, 'nm_pessoa');
        assert.strictEqual(completion.kind, vscode.CompletionItemKind.Field);
    });

    test('should show the plain data type as detail', () => {
        assert.strictEqual(convertSingle(member({ dataType: 'string' })).detail, 'string');
    });

    test('should mark optional members in the detail', () => {
        assert.strictEqual(convertSingle(member({ isOptional: true })).detail, 'string?');
    });

    test('should mark array members in the detail', () => {
        assert.strictEqual(
            convertSingle(member({ dataType: 'TTelefone', isArray: true })).detail,
            'TTelefone[]'
        );
    });

    test('should mark optional array members in the detail', () => {
        assert.strictEqual(
            convertSingle(member({ dataType: 'TTelefone', isArray: true, isOptional: true }))
                .detail,
            'TTelefone[]?'
        );
    });

    test('should apply the given range to replace the partial member', () => {
        const range = new vscode.Range(1, 10, 1, 12);

        assert.deepStrictEqual(convertSingle(member({}), range).range, range);
    });

    test('should not set a range when none is given', () => {
        assert.strictEqual(convertSingle(member({})).range, undefined);
    });

    test('should keep the members order', () => {
        const completions = new StructMembersToCompletionItems().execute([
            member({ name: 'b' }),
            member({ name: 'a' }),
        ]);

        assert.deepStrictEqual(
            completions.map((completion) => completion.label),
            ['b', 'a']
        );
    });
});
