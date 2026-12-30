import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { CompletionItemProvider } from '../completionProvider';

suite('CompletionItemProvider', () => {
    for (const token of ['$tex|$', '$te|xto$', '$textoResumo$|', '$te|xto']) {
        test(`replaces the entire component token at ${token}`, async () => {
            const marked = `result = ${token} ; keep`;
            const line = marked.replace('|', '');
            const document = await vscode.workspace.openTextDocument({
                language: 'uniface',
                content: ['entry sample', 'params', '$textoResumo$ : out', 'endparams', line, 'end'].join('\n'),
            });
            const position = new vscode.Position(4, marked.indexOf('|'));
            const items = new CompletionItemProvider().provideCompletionItems(document, position);
            const component = items.find((item) => item.insertText === '$textoResumo$');

            assert.ok(component?.range instanceof vscode.Range);
            const { start, end } = component.range;
            const result = line.slice(0, start.character) + component.insertText + line.slice(end.character);
            assert.strictEqual(result, 'result = $textoResumo$ ; keep');
        });
    }

    test('keeps component suggestions distinct from locals and global prefixes', async () => {
        const document = await vscode.workspace.openTextDocument({
            language: 'uniface',
            content: [
                'entry sample',
                'params',
                '$textoResumo$ : out',
                'string textoResumo : in',
                'endparams',
                '$tex',
                '$$tex',
                'end',
            ].join('\n'),
        });
        const provider = new CompletionItemProvider();
        const itemsAt = (line: number) =>
            provider.provideCompletionItems(document, document.lineAt(line).range.end);
        const items = itemsAt(5);
        const component = items.find((item) => item.insertText === '$textoResumo$');
        assert.strictEqual(component?.label, '$textoResumo$');
        assert.deepStrictEqual(component.range, new vscode.Range(5, 0, 5, 4));
        assert.ok(items.some((item) => item.label === 'string textoResumo'));
        assert.ok(!itemsAt(6).some((item) => item.insertText === '$textoResumo$'));
    });

    test('lists statements in a code block', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'entry sampleEntry\n\nend\n',
            language: 'uniface',
        });

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            new vscode.Position(1, 0)
        ) as vscode.CompletionItem[];

        const callCompletion = completions.find((completion) => completion.label === 'call');

        assert.ok(callCompletion);
        assert.strictEqual(callCompletion.kind, vscode.CompletionItemKind.Keyword);
        const documentation = callCompletion.documentation as vscode.MarkdownString;
        assert.ok(documentation.value.includes('Official documentation'));
    });

    test('lists snippets outside any block', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: '\n',
            language: 'uniface',
        });

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            new vscode.Position(0, 0)
        ) as vscode.CompletionItem[];

        assert.ok(
            completions.some((completion) => completion.kind === vscode.CompletionItemKind.Snippet)
        );
    });

    test('does not list completions in a comment', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'entry sampleEntry\n; comment\nend\n',
            language: 'uniface',
        });

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            new vscode.Position(1, 0)
        );

        assert.deepStrictEqual(completions, []);
    });

    test('prioritizes entries over statements for call commands', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'entry targetEntry\nend\nentry callerEntry\ncall \nend\n',
            language: 'uniface',
        });

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            new vscode.Position(3, 5)
        ) as vscode.CompletionItem[];

        assert.ok(completions.length > 0);
        assert.ok(
            completions.every((completion) => completion.kind === vscode.CompletionItemKind.Method)
        );
    });

    test('prioritizes only entries for inline call commands', async () => {
        const inlineCall = 'if (condition) call ';
        const document = await vscode.workspace.openTextDocument({
            content: `entry targetEntry\nend\nentry callerEntry\n${inlineCall}\nend\n`,
            language: 'uniface',
        });

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            new vscode.Position(3, inlineCall.length)
        ) as vscode.CompletionItem[];

        assert.deepStrictEqual(completions.map((completion) => completion.label), ['callerEntry', 'targetEntry']);
        assert.ok(
            completions.every((completion) => completion.kind === vscode.CompletionItemKind.Method)
        );
    });

    test('replaces the current proc function token with its dollar prefix', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'entry sampleEntry\n    $ab\nend\n',
            language: 'uniface',
        });
        const position = new vscode.Position(1, 7);

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            position
        ) as vscode.CompletionItem[];
        const aboutCompletion = completions.find((completion) => completion.label === '$about');

        assert.ok(aboutCompletion);
        assert.strictEqual(aboutCompletion.insertText, '$about');
        assert.deepStrictEqual(aboutCompletion.range, new vscode.Range(1, 4, 1, 7));
    });

    test('marks deprecated Proc Functions in completion items', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'entry sampleEntry\n    $form\nend\n',
            language: 'uniface',
        });

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            new vscode.Position(1, 9)
        ) as vscode.CompletionItem[];
        const formdbCompletion = completions.find((completion) => completion.label === '$formdb');

        assert.ok(formdbCompletion);
        assert.deepStrictEqual(formdbCompletion.tags, [vscode.CompletionItemTag.Deprecated]);
        assert.strictEqual(formdbCompletion.detail, 'Deprecated');
    });

    test('does not list proc functions outside their cursor context', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'entry sampleEntry\nvalue = \nend\n',
            language: 'uniface',
        });

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            new vscode.Position(1, 8)
        ) as vscode.CompletionItem[];

        assert.ok(
            completions.every((completion) => completion.kind !== vscode.CompletionItemKind.Method)
        );
    });

    test('does not duplicate parameter and variable suggestions with the same name', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry sampleEntry',
                'params',
                'string sharedName : in',
                'endparams',
                'variables',
                'numeric sharedName',
                'endvariables',
                '',
                'end',
            ].join('\n'),
            language: 'uniface',
        });

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            new vscode.Position(7, 0)
        ) as vscode.CompletionItem[];
        const sharedNameCompletions = completions.filter(
            (completion) => completion.insertText === 'sharedName'
        );

        assert.strictEqual(sharedNameCompletions.length, 1);
    });

    test('lists local variables in an incomplete block before the next module', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry incompleteEntry',
                'variables',
                'string currentValue',
                'endvariables',
                'current',
                'operation nextOperation',
            ].join('\n'),
            language: 'uniface',
        });

        const completions = new CompletionItemProvider().provideCompletionItems(
            document,
            new vscode.Position(4, 7)
        ) as vscode.CompletionItem[];

        assert.ok(completions.some((completion) => completion.insertText === 'currentValue'));
    });
    suite('struct member completions', () => {
        const typeDefinitions = [
            ';@type TEndereco {',
            ';    string cidade',
            ';    string? uf',
            ';}',
            ';@type TTelefone {',
            ';    string numero',
            ';}',
            ';@type TPessoa {',
            ';    string nm_pessoa',
            ';    numeric nr_idade',
            ';    TEndereco endereco',
            ';    TTelefone[] telefones',
            ';}',
        ];

        async function completeAtEndOf(
            codeLine: string,
            options: { declarations?: string[]; context?: vscode.CompletionContext } = {}
        ) {
            const declarations = options.declarations ?? [
                'variables',
                'struct vStc ;@type TPessoa',
                'struct vPlain',
                'endvariables',
            ];
            const lines = [...typeDefinitions, 'entry sampleEntry', ...declarations, codeLine, 'end'];
            const document = await vscode.workspace.openTextDocument({
                content: lines.join('\n'),
                language: 'uniface',
            });
            const line = lines.length - 2;
            const position = new vscode.Position(line, codeLine.length);
            const completions = new CompletionItemProvider().provideCompletionItems(
                document,
                position,
                undefined,
                options.context
            ) as vscode.CompletionItem[];
            return { completions, line };
        }

        function labelsOf(completions: vscode.CompletionItem[]) {
            return completions.map((completion) => completion.label);
        }

        const triggeredByArrow: vscode.CompletionContext = {
            triggerKind: vscode.CompletionTriggerKind.TriggerCharacter,
            triggerCharacter: '>',
        };

        test('should list only the members of an annotated struct variable', async () => {
            const { completions } = await completeAtEndOf('    vStc->');

            assert.deepStrictEqual(labelsOf(completions), [
                'nm_pessoa',
                'nr_idade',
                'endereco',
                'telefones',
            ]);
            assert.ok(
                completions.every((completion) => completion.kind === vscode.CompletionItemKind.Field)
            );
        });

        test('should list the members of a nested struct member', async () => {
            const { completions } = await completeAtEndOf('    vStc->endereco->');

            assert.deepStrictEqual(labelsOf(completions), ['cidade', 'uf']);
        });

        test('should list the members of an indexed array member', async () => {
            const { completions } = await completeAtEndOf('    vStc->telefones{2}->');

            assert.deepStrictEqual(labelsOf(completions), ['numero']);
        });

        test('should replace the partial member being typed', async () => {
            const { completions, line } = await completeAtEndOf('    x = vStc->nm');

            assert.ok(completions.length > 0);
            for (const completion of completions) {
                assert.deepStrictEqual(completion.range, {
                    inserting: new vscode.Range(line, 14, line, 16),
                    replacing: new vscode.Range(line, 14, line, 16),
                });
            }
        });

        test('should list nothing when the member path does not resolve', async () => {
            const { completions } = await completeAtEndOf('    vStc->inexistente->');

            assert.deepStrictEqual(completions, []);
        });

        test('should list nothing after a primitive member', async () => {
            const { completions } = await completeAtEndOf('    vStc->nm_pessoa->');

            assert.deepStrictEqual(completions, []);
        });

        test('should keep the default completions for a struct without type annotation', async () => {
            const { completions } = await completeAtEndOf('    vPlain->');

            assert.ok(labelsOf(completions).includes('call'));
        });

        test('should list the members of an annotated struct parameter', async () => {
            const { completions } = await completeAtEndOf('    p->', {
                declarations: ['params', 'struct p : in ;@type TEndereco', 'endparams'],
            });

            assert.deepStrictEqual(labelsOf(completions), ['cidade', 'uf']);
        });

        test('should ignore an arrow inside a string', async () => {
            const { completions } = await completeAtEndOf('    x = "vStc->');

            assert.ok(labelsOf(completions).includes('call'));
            assert.ok(
                completions.every((completion) => completion.kind !== vscode.CompletionItemKind.Field)
            );
        });

        test('should ignore an arrow inside a trailing comment', async () => {
            const { completions } = await completeAtEndOf('    x = 1 ; vStc->');

            assert.ok(
                completions.every((completion) => completion.kind !== vscode.CompletionItemKind.Field)
            );
        });

        test('should list nothing when triggered by ">" outside a member access', async () => {
            const { completions } = await completeAtEndOf('    if (a >', { context: triggeredByArrow });

            assert.deepStrictEqual(completions, []);
        });

        test('should list nothing when triggered by ">" after an unannotated struct', async () => {
            const { completions } = await completeAtEndOf('    vPlain->', { context: triggeredByArrow });

            assert.deepStrictEqual(completions, []);
        });

        test('should list the members when triggered by ">" after a typed struct', async () => {
            const { completions } = await completeAtEndOf('    vStc->endereco->', {
                context: triggeredByArrow,
            });

            assert.deepStrictEqual(labelsOf(completions), ['cidade', 'uf']);
        });

        test('should list nothing when triggered by ">" outside any block', async () => {
            const document = await vscode.workspace.openTextDocument({
                content: [...typeDefinitions, 'vStc->'].join('\n'),
                language: 'uniface',
            });

            const completions = new CompletionItemProvider().provideCompletionItems(
                document,
                new vscode.Position(typeDefinitions.length, 6),
                undefined,
                triggeredByArrow
            );

            assert.deepStrictEqual(completions, []);
        });

        test('should keep listing entries for a call in a block with a typed struct', async () => {
            const { completions } = await completeAtEndOf('    call ');

            assert.ok(labelsOf(completions).includes('sampleEntry'));
            assert.ok(
                completions.every((completion) => completion.kind === vscode.CompletionItemKind.Method)
            );
        });
    });
});
