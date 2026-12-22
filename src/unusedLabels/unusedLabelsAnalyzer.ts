import * as vscode from 'vscode';
import { DocumentAnalysisSnapshot } from '../util/documentAnalysisSnapshot';
import { getGotoTarget, getLabelDeclaration } from '../util/labelSyntax';

export const unusedLabelDiagnosticCode = 'uniface.unusedLabel';

export class UnusedLabelsAnalyzer implements vscode.Disposable {
    constructor(
        private readonly diagnostics: vscode.DiagnosticCollection = vscode.languages.createDiagnosticCollection('uniface-unused-labels')
    ) {}

    public analyzeSnapshot(snapshot: DocumentAnalysisSnapshot): void {
        const { document, blocks, codeLines, missingBlockEnds } = snapshot;
        if (document.languageId !== 'uniface' || missingBlockEnds.length > 0 || blocks.length === 0) {
            this.clearDiagnostics(document);
            return;
        }

        const diagnostics: vscode.Diagnostic[] = [];
        for (const block of blocks) {
            const lines = codeLines.slice(block.startLine, block.startLine + block.lines.length);
            const targets = new Set(lines.map(getGotoTarget).filter((target) => target !== undefined)
                .map((target) => target.name.toLowerCase()));
            lines.forEach((line, offset) => {
                const label = getLabelDeclaration(line);
                if (!label || targets.has(label.name.toLowerCase())) {
                    return;
                }
                const lineNumber = block.startLine + offset;
                const diagnostic = new vscode.Diagnostic(
                    new vscode.Range(lineNumber, label.start, lineNumber, label.start + label.name.length),
                    `Label "${label.name}" is declared but is not used.`,
                    vscode.DiagnosticSeverity.Warning
                );
                diagnostic.code = unusedLabelDiagnosticCode;
                diagnostics.push(diagnostic);
            });
        }
        this.diagnostics.set(document.uri, diagnostics);
    }

    public clearDiagnostics(document: vscode.TextDocument): void {
        this.diagnostics.delete(document.uri);
    }

    public dispose(): void {
        this.diagnostics.dispose();
    }
}
