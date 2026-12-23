import * as vscode from 'vscode';
import { DocumentAnalysisSnapshot } from '../util/documentAnalysisSnapshot';
import { getGotoTarget, getLabelDeclaration } from '../util/labelSyntax';
import { getLogicalProcCodeLines, getPhysicalRange } from '../util/logicalProcCode';

export const unusedLabelDiagnosticCode = 'uniface.unusedLabel';

export class UnusedLabelsAnalyzer implements vscode.Disposable {
    constructor(
        private readonly diagnostics: vscode.DiagnosticCollection = vscode.languages.createDiagnosticCollection('uniface-unused-labels')
    ) {}

    public analyzeSnapshot(snapshot: DocumentAnalysisSnapshot): void {
        const { document, blocks, missingBlockEnds } = snapshot;
        if (document.languageId !== 'uniface' || missingBlockEnds.length > 0 || blocks.length === 0) {
            this.clearDiagnostics(document);
            return;
        }

        const diagnostics: vscode.Diagnostic[] = [];
        for (const block of blocks) {
            const lines = getLogicalProcCodeLines(block.lines);
            const targets = new Set(
                lines
                    .map((line) => getGotoTarget(line.code))
                    .filter((target) => target !== undefined)
                    .map((target) => target.name.toLowerCase())
            );
            lines.forEach((line) => {
                const label = getLabelDeclaration(line.code);
                if (!label || targets.has(label.name.toLowerCase())) {
                    return;
                }
                const range = getPhysicalRange(line, label.start, label.start + label.name.length);
                if (!range) {
                    return;
                }
                const { start, end } = range;
                const diagnostic = new vscode.Diagnostic(
                    new vscode.Range(
                        block.startLine + start.line,
                        start.start,
                        block.startLine + end.line,
                        end.start
                    ),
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
