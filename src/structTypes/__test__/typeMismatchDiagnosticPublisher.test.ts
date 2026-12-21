import * as assert from 'node:assert';
import * as vscode from 'vscode';
import {
    typeMismatchDiagnosticCode,
    TypeMismatchDiagnosticPublisher,
} from '../typeMismatchDiagnosticPublisher';

suite('TypeMismatchDiagnosticPublisher', () => {
    test('publishes an error diagnostic describing both sides of the assignment', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'v->nome = p->nome',
            language: 'uniface',
        });
        let diagnostics: readonly vscode.Diagnostic[] | undefined;
        const collection = {
            set: (_uri: vscode.Uri, values: readonly vscode.Diagnostic[]) => {
                diagnostics = values;
            },
            delete: () => undefined,
            dispose: () => undefined,
        } as unknown as vscode.DiagnosticCollection;
        const range = new vscode.Range(0, 0, 0, 17);

        new TypeMismatchDiagnosticPublisher(collection).publish(document, [
            { target: 'v->nome', source: 'p->nome', targetType: 'numeric', sourceType: 'string', range },
        ]);

        assert.strictEqual(diagnostics?.length, 1);
        assert.strictEqual(diagnostics?.[0].severity, vscode.DiagnosticSeverity.Error);
        assert.strictEqual(diagnostics?.[0].code, typeMismatchDiagnosticCode);
        assert.strictEqual(typeMismatchDiagnosticCode, 'uniface.typeMismatch');
        assert.ok(diagnostics?.[0].range.isEqual(range));
        assert.strictEqual(
            diagnostics?.[0].message,
            'Type mismatch: cannot assign "string" (p->nome) to "numeric" (v->nome).'
        );
    });

    test('removes the diagnostics of a document on clear', async () => {
        const document = await vscode.workspace.openTextDocument({ content: '', language: 'uniface' });
        const deleted: vscode.Uri[] = [];
        const collection = {
            set: () => undefined,
            delete: (uri: vscode.Uri) => deleted.push(uri),
            dispose: () => undefined,
        } as unknown as vscode.DiagnosticCollection;

        new TypeMismatchDiagnosticPublisher(collection).clear(document);

        assert.deepStrictEqual(deleted, [document.uri]);
    });
});
