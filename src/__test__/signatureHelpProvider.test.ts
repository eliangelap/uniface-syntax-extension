import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { UnifaceSignatureHelpProvider } from '../signatureHelpProvider';

suite('UnifaceSignatureHelpProvider', () => {
    for (const { args, declarations, names } of [
        {
            args: ['vQuantidade', 'vResumo'],
            declarations: ['numeric pQuantidade : out', '$textoResumo$ : out'],
            names: ['pQuantidade', '$textoResumo$'],
        },
        ...['', 'string '].map((type) => ({
            args: ['vEntrada', 'vResumo', 'vLimite'],
            declarations: ['numeric pEntrada : in', `${type}$textoResumo$ : out`, 'numeric pLimite : in'],
            names: ['pEntrada', '$textoResumo$', 'pLimite'],
        })),
    ]) {
        test(`selects every argument for ${declarations.join(', ')}`, async () => {
            const call = `call gerarResumo(${args.join(', ')})`;
            const content = [
                'entry executarExemplo',
                call,
                'end',
                'entry gerarResumo',
                'params',
                ...declarations,
                'endparams',
                '$textoResumo$ = "Exemplo concluido"',
                'end',
            ].join('\n');
            const document = await vscode.workspace.openTextDocument({ content, language: 'uniface' });
            const editor = await vscode.window.showTextDocument(document);
            const provider = new UnifaceSignatureHelpProvider();
            const source = new vscode.CancellationTokenSource();
            try {
                for (const [index, arg] of args.entries()) {
                    const position = new vscode.Position(1, call.indexOf(arg) + arg.length);
                    editor.selection = new vscode.Selection(position, position);
                    const help = provider.provideSignatureHelp(
                        document,
                        position,
                        source.token,
                        {} as vscode.SignatureHelpContext
                    ) as vscode.SignatureHelp;

                    assert.strictEqual(help.signatures[0].label, `gerarResumo(${names.join(', ')})`);
                    assert.deepStrictEqual(help.signatures[0].parameters.map((item) => item.label), names);
                    assert.strictEqual(help.activeParameter, index);
                }
            } finally {
                source.dispose();
            }
        });
    }

    test('finds function signatures regardless of casing', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: '$curentproperties(',
            language: 'uniface',
        });
        const editor = await vscode.window.showTextDocument(document);
        const position = new vscode.Position(0, '$curentproperties('.length);
        editor.selection = new vscode.Selection(position, position);
        const cancellationTokenSource = new vscode.CancellationTokenSource();

        const signatureHelp = new UnifaceSignatureHelpProvider().provideSignatureHelp(
            document,
            position,
            cancellationTokenSource.token,
            {} as vscode.SignatureHelpContext
        ) as vscode.SignatureHelp;

        cancellationTokenSource.dispose();

        assert.ok(signatureHelp);
        assert.strictEqual(
            signatureHelp.signatures[0].label,
            '$CurEntProperties(string Entity, string Properties (optional))'
        );
        assert.ok(signatureHelp.signatures[0].documentation);
    });

    test('displays deprecation and official documentation link for deprecated Proc Functions', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: '$formdb(',
            language: 'uniface',
        });
        const editor = await vscode.window.showTextDocument(document);
        const position = new vscode.Position(0, '$formdb('.length);
        editor.selection = new vscode.Selection(position, position);
        const cancellationTokenSource = new vscode.CancellationTokenSource();

        const signatureHelp = new UnifaceSignatureHelpProvider().provideSignatureHelp(
            document,
            position,
            cancellationTokenSource.token,
            {} as vscode.SignatureHelpContext
        ) as vscode.SignatureHelp;

        cancellationTokenSource.dispose();

        const documentation = signatureHelp.signatures[0].documentation as vscode.MarkdownString;
        assert.match(documentation.value, /\*\*Deprecated\.\*\*/);
        assert.match(
            documentation.value,
            /https:\/\/docs\.rocketsoftware\.com\/pt-BR\/bundle\/uniface_104\/page\/anh1665702601480\.html/
        );
    });

    test('returns no signature when the cursor is outside a supported call expression', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'value = 1',
            language: 'uniface',
        });
        const editor = await vscode.window.showTextDocument(document);
        const position = new vscode.Position(0, document.lineAt(0).text.length);
        editor.selection = new vscode.Selection(position, position);
        const cancellationTokenSource = new vscode.CancellationTokenSource();

        const signatureHelp = new UnifaceSignatureHelpProvider().provideSignatureHelp(
            document,
            position,
            cancellationTokenSource.token,
            {} as vscode.SignatureHelpContext
        );

        cancellationTokenSource.dispose();

        assert.strictEqual(signatureHelp, null);
    });

    test('returns entry parameters and selects the active argument', async () => {
        const content = [
            'entry calculate',
            'params',
            '    string input : in',
            '    numeric total : out',
            'endparams',
            'end',
            'call calculate(first, second',
        ].join('\n');
        const document = await vscode.workspace.openTextDocument({ content, language: 'uniface' });
        const editor = await vscode.window.showTextDocument(document);
        const position = new vscode.Position(6, 'call calculate(first, second'.length);
        editor.selection = new vscode.Selection(position, position);
        const cancellationTokenSource = new vscode.CancellationTokenSource();

        const signatureHelp = new UnifaceSignatureHelpProvider().provideSignatureHelp(
            document,
            position,
            cancellationTokenSource.token,
            {} as vscode.SignatureHelpContext
        ) as vscode.SignatureHelp;

        cancellationTokenSource.dispose();

        assert.strictEqual(signatureHelp.signatures[0].label, 'calculate(input, total)');
        assert.strictEqual(signatureHelp.signatures[0].documentation, '');
        assert.deepStrictEqual(
            signatureHelp.signatures[0].parameters.map((parameter) => parameter.label),
            ['input', 'total']
        );
        assert.strictEqual(signatureHelp.activeParameter, 1);
    });

    test('keeps the generic signature for an unknown Proc Function', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: '$unknown(',
            language: 'uniface',
        });
        const editor = await vscode.window.showTextDocument(document);
        const position = new vscode.Position(0, '$unknown('.length);
        editor.selection = new vscode.Selection(position, position);
        const cancellationTokenSource = new vscode.CancellationTokenSource();

        const signatureHelp = new UnifaceSignatureHelpProvider().provideSignatureHelp(
            document,
            position,
            cancellationTokenSource.token,
            {} as vscode.SignatureHelpContext
        ) as vscode.SignatureHelp;

        cancellationTokenSource.dispose();

        assert.strictEqual(signatureHelp.signatures[0].label, '$unknown()');
        assert.strictEqual(signatureHelp.signatures[0].documentation, undefined);
    });

    for (const command of ['call', 'CALL', 'putitem', 'sort']) {
        test(`shows the statement label and documentation for ${command}`, async () => {
            const content = command + ' ';
            const document = await vscode.workspace.openTextDocument({ content, language: 'uniface' });
            const editor = await vscode.window.showTextDocument(document);
            const position = new vscode.Position(0, content.length);
            editor.selection = new vscode.Selection(position, position);
            const source = new vscode.CancellationTokenSource();
            const help = new UnifaceSignatureHelpProvider().provideSignatureHelp(
                document,
                position,
                source.token,
                {} as vscode.SignatureHelpContext
            ) as vscode.SignatureHelp;
            source.dispose();

            const signature = help.signatures[0];
            const documentation = signature.documentation as vscode.MarkdownString;
            if (command.toLowerCase() === 'call') {
                assert.match(signature.label, /^call .*LitFunctionName/);
                assert.match(documentation.value, /Execute the specified function/);
            } else {
                const params = signature.parameters.map((parameter) => parameter.label);
                assert.strictEqual(signature.label, [command, params.join(', ')].join(' ').trim());
                assert.ok(documentation.value.includes(command === 'putitem' ? '$valrep' : 'retrieve/e'));
            }
            assert.match(documentation.value, /Official documentation/);
        });
    }

    test('shows statement syntax and official documentation after a space', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'activate ',
            language: 'uniface',
        });
        const editor = await vscode.window.showTextDocument(document);
        const position = new vscode.Position(0, 'activate '.length);
        editor.selection = new vscode.Selection(position, position);
        const cancellationTokenSource = new vscode.CancellationTokenSource();

        const signatureHelp = new UnifaceSignatureHelpProvider().provideSignatureHelp(
            document,
            position,
            cancellationTokenSource.token,
            {} as vscode.SignatureHelpContext
        ) as vscode.SignatureHelp;

        cancellationTokenSource.dispose();

        assert.ok(signatureHelp.signatures[0].label.startsWith('activate'));
        const documentation = signatureHelp.signatures[0].documentation as vscode.MarkdownString;
        assert.match(documentation.value, /Calls an operation on a component instance\./);
        assert.match(documentation.value, /Official documentation/);
    });
});
