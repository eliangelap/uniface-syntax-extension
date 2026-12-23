import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { DocumentAnalysisSnapshotBuilder } from '../../util/documentAnalysisSnapshot';
import { UnusedLabelsAnalyzer, unusedLabelDiagnosticCode } from '../unusedLabelsAnalyzer';

suite('UnusedLabelsAnalyzer', () => {
    test('finds unused labels in each block and ignores comments, strings and blockdata', async () => {
        const document = await vscode.workspace.openTextDocument({
            language: 'uniface',
            content: [
                'entry first',
                'goto used',
                'USED:',
                '  unused:',
                '; goto unused',
                'message "goto unused"',
                'blockdata #',
                'goto unused',
                '#',
                'end',
                'operation second',
                'goto unused',
                'end',
                'function third',
                'goto later',
                'LATER:',
                'end',
                'trigger fourth',
                'only_here:',
                'end',
            ].join('\n'),
        });
        let published: readonly vscode.Diagnostic[] = [];
        const collection = {
            set: (_uri: vscode.Uri, values: readonly vscode.Diagnostic[]) => { published = values; },
            delete: () => {},
            dispose: () => {},
        } as unknown as vscode.DiagnosticCollection;
        const analyzer = new UnusedLabelsAnalyzer(collection);
        analyzer.analyzeSnapshot(new DocumentAnalysisSnapshotBuilder().build(document));
        assert.deepStrictEqual(published.map((diagnostic) => diagnostic.message), [
            'Label "unused" is declared but is not used.',
            'Label "only_here" is declared but is not used.',
        ]);
        assert.strictEqual(published[0].code, unusedLabelDiagnosticCode);
        assert.strictEqual(published[0].severity, vscode.DiagnosticSeverity.Warning);
        assert.deepStrictEqual(published[0].range, new vscode.Range(3, 2, 3, 8));
        analyzer.dispose();
    });

    test('replaces diagnostics when a reference is added and removed', async () => {
        let published: readonly vscode.Diagnostic[] = [];
        const collection = {
            set: (_uri: vscode.Uri, values: readonly vscode.Diagnostic[]) => { published = values; },
            delete: () => { published = []; },
            dispose: () => {},
        } as unknown as vscode.DiagnosticCollection;
        const analyzer = new UnusedLabelsAnalyzer(collection);
        const builder = new DocumentAnalysisSnapshotBuilder();
        for (const [content, count] of [
            ['entry test\nlabel:\nend', 1],
            ['entry test\nlabel:\ngoto LABEL\nend', 0],
            ['entry test\nlabel:\nend', 1],
        ] as const) {
            const document = await vscode.workspace.openTextDocument({ language: 'uniface', content });
            analyzer.analyzeSnapshot(builder.build(document));
            assert.strictEqual(published.length, count);
        }
        analyzer.dispose();
    });
    test('recognizes continued goto targets and preserves a split unused label range', async () => {
        const document = await vscode.workspace.openTextDocument({
            language: 'uniface',
            content: [
                'entry test',
                'goto %\\',
                '  used',
                'goto oth%\\',
                'er',
                'used:',
                'other:',
                '; commented %\\',
                'goto unused',
                'un%\\',
                'used:',
                'end',
            ].join('\r\n'),
        });
        let published: readonly vscode.Diagnostic[] = [];
        const collection = {
            set: (_uri: vscode.Uri, values: readonly vscode.Diagnostic[]) => { published = values; },
            delete: () => {},
            dispose: () => {},
        } as unknown as vscode.DiagnosticCollection;
        const analyzer = new UnusedLabelsAnalyzer(collection);
        analyzer.analyzeSnapshot(new DocumentAnalysisSnapshotBuilder().build(document));
        assert.deepStrictEqual(published.map((diagnostic) => diagnostic.message), [
            'Label "unused" is declared but is not used.',
        ]);
        assert.deepStrictEqual(published[0].range, new vscode.Range(9, 0, 10, 4));
        analyzer.dispose();
    });
});
