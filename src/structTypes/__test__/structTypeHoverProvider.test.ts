import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { StructTypeHoverProvider } from '../structTypeHoverProvider';

const content = [
    ';@type TTelefone {',
    ';    string numero',
    ';}',
    'entry teste',
    '    params',
    '        struct pStc : in ;@type TTelefone',
    '    endparams',
    '    variables',
    '        struct vStc ;@type TTelefone',
    '    endvariables',
    '    vStc->numero = pStc->numero',
    'end',
].join('\n');

const usageLine = 10;

const cancelledToken: vscode.CancellationToken = {
    isCancellationRequested: true,
    onCancellationRequested: () => ({ dispose: () => undefined }),
};

async function openDocument(): Promise<vscode.TextDocument> {
    return vscode.workspace.openTextDocument({ content, language: 'uniface' });
}

async function hoverAt(
    document: vscode.TextDocument,
    character: number,
    token = new vscode.CancellationTokenSource().token
) {
    return new StructTypeHoverProvider().provideHover(
        document,
        new vscode.Position(usageLine, character),
        token
    );
}

function markdownOf(hover: vscode.Hover | null | undefined): string {
    assert.ok(hover);
    return (hover.contents[0] as vscode.MarkdownString).value;
}

suite('StructTypeHoverProvider', () => {
    test('resolves the annotated component parameter by its full name', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: content.replaceAll('pStc', '$dados$'),
            language: 'uniface',
        });
        const character = document.lineAt(usageLine).text.lastIndexOf('numero') + 1;

        assert.match(markdownOf(await hoverAt(document, character)), /numero: string/);
    });

    test('should hover a member of an annotated variable with the word range', async () => {
        const document = await openDocument();
        const character = document.lineAt(usageLine).text.indexOf('numero') + 1;

        const hover = await hoverAt(document, character);

        assert.strictEqual(markdownOf(hover), ['```uniface', 'numero: string', '```'].join('\n'));
        assert.deepStrictEqual(
            hover?.range,
            new vscode.Range(usageLine, character - 1, usageLine, character + 5)
        );
    });

    test('should hover an annotated struct parameter', async () => {
        const document = await openDocument();
        const character = document.lineAt(usageLine).text.indexOf('pStc') + 1;

        assert.match(
            markdownOf(await hoverAt(document, character)),
            /struct pStc ;@type TTelefone/
        );
    });

    test('should hover an annotated struct variable on its declaration line', async () => {
        const document = await openDocument();
        const character = document.lineAt(8).text.indexOf('vStc') + 1;

        const hover = await new StructTypeHoverProvider().provideHover(
            document,
            new vscode.Position(8, character),
            new vscode.CancellationTokenSource().token
        );

        assert.match(markdownOf(hover), /struct vStc ;@type TTelefone/);
    });

    test('should return undefined when nothing typed is hovered', async () => {
        const document = await openDocument();

        assert.strictEqual(await hoverAt(document, 0), undefined);
    });

    test('should return undefined when the request is cancelled', async () => {
        const document = await openDocument();
        const character = document.lineAt(usageLine).text.indexOf('numero') + 1;

        assert.strictEqual(await hoverAt(document, character, cancelledToken), undefined);
    });

    test('should return undefined without scanning blocks when the document has no @type', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: [
                'entry teste',
                '    variables',
                '        struct vStc',
                '    endvariables',
                '    vStc->numero = 1',
                'end',
            ].join('\n'),
            language: 'uniface',
        });
        let blockLookups = 0;
        const provider = new StructTypeHoverProvider({
            execute: () => {
                blockLookups++;
                return null;
            },
        });

        const hover = provider.provideHover(
            document,
            new vscode.Position(4, 5),
            new vscode.CancellationTokenSource().token
        );

        assert.strictEqual(hover, undefined);
        assert.strictEqual(blockLookups, 0);
    });
});
