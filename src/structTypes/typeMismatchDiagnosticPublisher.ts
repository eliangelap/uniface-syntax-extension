import * as vscode from 'vscode';

export const typeMismatchDiagnosticCode = 'uniface.typeMismatch';

export interface TypeMismatchIssue {
    target: string;
    source: string;
    targetType: string;
    sourceType: string;
    range: vscode.Range;
}

export interface TypeMismatchDiagnosticPublisherContract {
    publish(document: vscode.TextDocument, issues: TypeMismatchIssue[]): void;
    clear(document: vscode.TextDocument): void;
    dispose(): void;
}

export class TypeMismatchDiagnosticPublisher implements TypeMismatchDiagnosticPublisherContract {
    constructor(
        private readonly diagnostics: vscode.DiagnosticCollection =
            vscode.languages.createDiagnosticCollection('uniface-type-mismatch')
    ) {}

    public publish(document: vscode.TextDocument, issues: TypeMismatchIssue[]): void {
        this.diagnostics.set(
            document.uri,
            issues.map((issue) => {
                const diagnostic = new vscode.Diagnostic(
                    issue.range,
                    `Type mismatch: cannot assign "${issue.sourceType}" (${issue.source}) to "${issue.targetType}" (${issue.target}).`,
                    vscode.DiagnosticSeverity.Error
                );
                diagnostic.code = typeMismatchDiagnosticCode;
                return diagnostic;
            })
        );
    }

    public clear(document: vscode.TextDocument): void {
        this.diagnostics.delete(document.uri);
    }

    public dispose(): void {
        this.diagnostics.dispose();
    }
}
