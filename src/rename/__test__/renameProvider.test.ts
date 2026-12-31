import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { LocalRenameProvider } from '../renameProvider';

const original = `operation exemploRename
    variables
        string vNome, vNomeCompleto
    endvariables

    vNome = "Maria"
    vNomeCompleto = vNome
    message "Nome: %%vNome%%% / %%VNOME%%%"
    message "Texto literal: vNome"
    ; vNome é uma variável local
end

entry outroContexto
    variables
        string vNome
    endvariables

    vNome = "João"
    message "Nome: %%vNome%%%"
end`;

const expected = `operation exemploRename
    variables
        string vNomePessoa, vNomeCompleto
    endvariables

    vNomePessoa = "Maria"
    vNomeCompleto = vNomePessoa
    message "Nome: %%vNomePessoa%%% / %%vNomePessoa%%%"
    message "Texto literal: vNome"
    ; vNome é uma variável local
end

entry outroContexto
    variables
        string vNome
    endvariables

    vNome = "João"
    message "Nome: %%vNome%%%"
end`;

const prepare = 'vscode.prepareRename';
const rename = 'vscode.executeDocumentRenameProvider';
let sequence = 0;

async function open(content: string, suffix = 'proc') {
    const uri = vscode.Uri.parse(`untitled:rename-test-${++sequence}.${suffix}`);
    const doc = await vscode.workspace.openTextDocument(uri);
    assert.strictEqual(doc.languageId, 'uniface');
    const edit = new vscode.WorkspaceEdit();
    edit.insert(uri, new vscode.Position(0, 0), content);
    assert.ok(await vscode.workspace.applyEdit(edit));
    return doc;
}

async function diagnostics(doc: vscode.TextDocument, name: string) {
    for (let attempt = 0; attempt < 100; attempt++) {
        const messages = vscode.languages.getDiagnostics(doc.uri).map(({ message }) => message);
        if (messages.some((message) => message.includes(`"${name}"`))) {
            return messages;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.fail(`Missing diagnostics for ${name}`);
}

suite('Native local rename', () => {
    suiteSetup(async () => {
        const extension = vscode.extensions.getExtension('eliangela.uniface-sintax-extension');
        assert.ok(extension);
        await extension.activate();
        assert.ok(extension.isActive);
    });

    for (const suffix of ['proc', 'uniface']) {
        test(`returns five identical edits from every valid position in .${suffix}`, async () => {
            const doc = await open(original, suffix);
            const other = await open(original);
            const ranges = [
                [2, 15],
                [5, 4],
                [6, 20],
                [7, 21],
                [7, 34],
            ].map(([line, start]) => new vscode.Range(line, start, line, start + 5));
            let edit: vscode.WorkspaceEdit | undefined;
            for (const range of ranges) {
                const pos = range.start.translate(0, 1);
                const prepared = await vscode.commands.executeCommand<{
                    range: vscode.Range;
                    placeholder: string;
                }>(prepare, doc.uri, pos);
                assert.deepStrictEqual(prepared.range, range);
                assert.strictEqual(prepared.placeholder, doc.getText(range));
                edit = await vscode.commands.executeCommand<vscode.WorkspaceEdit>(
                    rename,
                    doc.uri,
                    pos,
                    'vNomePessoa'
                );
                assert.strictEqual(edit.size, 1);
                assert.deepStrictEqual(
                    edit.get(doc.uri).map((e) => [e.range, e.newText]),
                    ranges.map((r) => [r, 'vNomePessoa'])
                );
            }
            assert.ok(edit && (await vscode.workspace.applyEdit(edit)));
            assert.strictEqual(doc.getText(), expected);
            assert.strictEqual(other.getText(), original);
        });
    }

    test('refreshes diagnostics after applying edits', async () => {
        const doc = await open(
            'entry test\nvariables\nstring vOld\nendvariables\nmessage vOld\nend'
        );
        await diagnostics(doc, 'vOld');
        const edit = await vscode.commands.executeCommand<vscode.WorkspaceEdit>(
            rename,
            doc.uri,
            new vscode.Position(4, 9),
            'vNew'
        );
        assert.ok(await vscode.workspace.applyEdit(edit));
        const messages = await diagnostics(doc, 'vNew');
        assert.ok(
            messages.every(
                (message) => !message.includes('vOld') && !message.includes('not declared')
            )
        );
    });

    test('rejects literal positions and collisions and discards cancellation', async () => {
        const doc = await open(original);
        const pos = new vscode.Position(5, 5);
        await assert.rejects(async () =>
            vscode.commands.executeCommand(prepare, doc.uri, new vscode.Position(8, 30))
        );
        await assert.rejects(async () =>
            vscode.commands.executeCommand(rename, doc.uri, pos, 'vNomeCompleto')
        );
        const provider = new LocalRenameProvider();
        const source = new vscode.CancellationTokenSource();
        source.cancel();
        assert.strictEqual(
            await provider.provideRenameEdits(doc, pos, 'vOther', source.token),
            undefined
        );
        source.dispose();
        assert.strictEqual(doc.getText(), original);
    });

    for (const kind of ['operation', 'entry', 'trigger', 'function']) {
        test('isolates ' + kind + ' between two other modules', async () => {
            const before = 'entry before\nvariables\nstring vA\nendvariables\nreturn vA\nend\n';
            const after = '\nfunction after\nvariables\nstring vA\nendvariables\nreturn vA\nend';
            const body = kind + ' sample\nvariables\nstring vA\nendvariables\nreturn VA\nend';
            const doc = await open(before + body + after);
            const edit = await vscode.commands.executeCommand<vscode.WorkspaceEdit>(
                rename,
                doc.uri,
                new vscode.Position(10, 7),
                'va'
            );
            assert.ok(await vscode.workspace.applyEdit(edit));
            assert.strictEqual(
                doc.getText(),
                before +
                    kind +
                    ' sample\nvariables\nstring va\nendvariables\nreturn va\nend' +
                    after
            );
        });
    }

    for (const direction of ['in', 'out', 'inout']) {
        test('preserves parameter direction ' + direction, async () => {
            const doc = await open(
                'entry test\nparams\n  string pA  : ' +
                    direction +
                    ' ; pA\nendparams\ncall pA(PA)\nend'
            );
            const edit = await vscode.commands.executeCommand<vscode.WorkspaceEdit>(
                rename,
                doc.uri,
                new vscode.Position(2, 10),
                'pData'
            );
            assert.ok(await vscode.workspace.applyEdit(edit));
            assert.strictEqual(
                doc.getText(),
                'entry test\nparams\n  string pData  : ' +
                    direction +
                    ' ; pA\nendparams\ncall pA(pData)\nend'
            );
        });
    }

    for (const eol of ['\n', '\r\n']) {
        test(
            'maps UTF-16, GOLD, escapes and continued expressions with ' + JSON.stringify(eol),
            async () => {
                const content = [
                    'entry demo',
                    'variables',
                    'struct vData',
                    'endvariables',
                    'message "😀\x1b %%vData->nome%%% / %\\',
                    '   %%$item("vData", vData)%%%"',
                    "message '%%vData%%% / %%%vData / vData'",
                    'message "%%vData + %\\',
                    'vDATA%%% / \\" vData"',
                    'vData = %\\ ; vData',
                    '    vData',
                    'return vDa%\\ ; vData',
                    'ta',
                    'message "%%vData %%(vData) %%(vData + 1) vData %%$componentname / %%vData %%$$GLOBAL_SAMPLE / %%(vData)"',
                    'message "%%$1 / %%vData / %%$99 / %%(vData)"',
                    'end',
                ];
                const doc = await open(content.join('\n'));
                const editor = await vscode.window.showTextDocument(doc);
                await editor.edit((builder) =>
                    builder.setEndOfLine(eol === '\n' ? vscode.EndOfLine.LF : vscode.EndOfLine.CRLF)
                );
                assert.strictEqual(doc.getText(), content.join(eol));
                for (const [line, start, length] of [
                    [4, 15, 5],
                    [5, 20, 5],
                    [8, 0, 5],
                    [12, 0, 2],
                    [13, 11, 5],
                    [13, 20, 5],
                    [14, content[14].indexOf('vData'), 5],
                    [14, content[14].lastIndexOf('vData'), 5],
                ]) {
                    const prepared = await vscode.commands.executeCommand<{
                        range: vscode.Range;
                        placeholder: string;
                    }>(prepare, doc.uri, new vscode.Position(line, start + 1));
                    assert.deepStrictEqual(
                        prepared.range,
                        new vscode.Range(line, start, line, start + length)
                    );
                    assert.strictEqual(prepared.placeholder, line === 8 ? 'vDATA' : 'vData');
                }
                const edit = await vscode.commands.executeCommand<vscode.WorkspaceEdit>(
                    rename,
                    doc.uri,
                    new vscode.Position(5, 21),
                    'vRecord'
                );
                assert.ok(await vscode.workspace.applyEdit(edit));
                assert.strictEqual(
                    doc.getText(),
                    [
                        'entry demo',
                        'variables',
                        'struct vRecord',
                        'endvariables',
                        'message "😀\x1b %%vRecord->nome%%% / %\\',
                        '   %%$item("vData", vRecord)%%%"',
                        "message '%%vRecord%%% / %%%vData / vData'",
                        'message "%%vRecord + %\\',
                        'vRecord%%% / \\" vData"',
                        'vRecord = %\\ ; vData',
                        '    vRecord',
                        'return vRe%\\ ; vData',
                        'cord',
                        'message "%%vRecord %%(vRecord) %%(vRecord + 1) vData %%$componentname / %%vRecord %%$$GLOBAL_SAMPLE / %%(vRecord)"',
                        'message "%%$1 / %%vRecord / %%$99 / %%(vRecord)"',
                        'end',
                    ].join(eol)
                );
            }
        );
    }

    test('checks all variable blocks before creating edits', async () => {
        const content = [
            'entry demo',
            'variables',
            'numeric vStart',
            'endvariables',
            'variables',
            'public handle SERVICE_SAMPLE vOther',
            'string vText',
            'endvariables',
            'return vText[vStart:4]',
            'end',
        ].join('\n');
        const doc = await open(content);
        const pos = new vscode.Position(2, 9);
        for (const name of ['_start', 'a'.repeat(33), 'VOTHER', 'vText', 'D', 'd']) {
            await assert.rejects(async () =>
                vscode.commands.executeCommand(rename, doc.uri, pos, name)
            );
        }
        assert.strictEqual(doc.getText(), content);
        const edit = await vscode.commands.executeCommand<vscode.WorkspaceEdit>(
            rename,
            doc.uri,
            pos,
            'vOffset'
        );
        assert.ok(await vscode.workspace.applyEdit(edit));
        assert.strictEqual(doc.getText(), content.replaceAll('vStart', 'vOffset'));
    });

    test('rechecks the document after prepare and refuses newly ambiguous declarations', async () => {
        const doc = await open(original);
        const pos = new vscode.Position(5, 5);
        await vscode.commands.executeCommand(prepare, doc.uri, pos);
        const edit = new vscode.WorkspaceEdit();
        edit.insert(doc.uri, new vscode.Position(2, 20), ', VNOME');
        assert.ok(await vscode.workspace.applyEdit(edit));
        const current = doc.getText();
        await assert.rejects(async () =>
            vscode.commands.executeCommand(rename, doc.uri, pos, 'vOther')
        );
        assert.strictEqual(doc.getText(), current);
    });

    test('discards a pending rename when cancellation arrives after analysis', async () => {
        const doc = await open(original);
        const source = new vscode.CancellationTokenSource();
        const pending = new LocalRenameProvider().provideRenameEdits(
            doc,
            new vscode.Position(5, 5),
            'vNext',
            source.token
        );
        source.cancel();
        assert.strictEqual(await pending, undefined);
        assert.strictEqual(doc.getText(), original);
        source.dispose();
    });

    test('undo restores the entire document in one step', async () => {
        const doc = await open(original);
        await vscode.window.showTextDocument(doc);
        const edit = await vscode.commands.executeCommand<vscode.WorkspaceEdit>(
            rename,
            doc.uri,
            new vscode.Position(7, 22),
            'vNomePessoa'
        );
        assert.ok(await vscode.workspace.applyEdit(edit));
        assert.strictEqual(doc.getText(), expected);
        await vscode.commands.executeCommand('undo');
        assert.strictEqual(doc.getText(), original);
    });
});
