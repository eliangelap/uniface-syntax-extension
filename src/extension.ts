import { LocalRenameProvider } from './rename/renameProvider';
import { UnusedLabelsAnalyzer } from './unusedLabels/unusedLabelsAnalyzer';
import * as vscode from 'vscode';
import { CompletionItemProvider } from './completionProvider';
import { UnifaceDefinitionProvider } from './definition/entryDefinition';
import { StructTypeHoverProvider } from './structTypes/structTypeHoverProvider';
import { formatterProvider } from './formatterProvider';
import { registerGoldDecorationEvents } from './gold/goldDecorator';
import { registerGoldInterceptor } from './gold/goldHandler';
import { registerTreeDataProvider } from './sidebar/entryTreeProvider';
import { EntryCreator } from './snippets/entryCreator';
import { OperationCreator } from './snippets/operationCreator';
import { UnifaceUnusedVariableAnalyzer } from './unusedVariables/unusedVariablesAnalyzer';
import { UnifaceSignatureHelpProvider } from './signatureHelpProvider';
import { UndeclaredVariableAnalyzer } from './undeclaredVariables/undeclaredVariableAnalyzer';
import {
    declareParameterCommand,
    declareVariableCommand,
    UndeclaredVariableQuickFixProvider,
} from './undeclaredVariables/undeclaredVariableQuickFixProvider';
import { DeclareVariableCommand } from './undeclaredVariables/declareVariableCommand';
import { DeclareParameterCommand } from './undeclaredVariables/declareParameterCommand';
import { BlockStructureAnalyzer } from './blockStructure/blockStructureAnalyzer';
import { DeclarationValidationAnalyzer } from './declarationValidation/declarationValidationAnalyzer';
import { TypeMismatchAnalyzer } from './structTypes/typeMismatchAnalyzer';
import { DocumentAnalysisSnapshot, DocumentAnalysisSnapshotBuilder } from './util/documentAnalysisSnapshot';

interface PromptAndInsert {
    promptAndInsert(): Promise<void>;
}

interface DocumentAnalyzer {
    analyzeDocument(document: vscode.TextDocument): void;
}

interface SnapshotAnalyzer extends vscode.Disposable {
    analyzeSnapshot(snapshot: DocumentAnalysisSnapshot): void;
    clearDiagnostics(document: vscode.TextDocument): void;
}

export function runPromptAndInsert(creator: PromptAndInsert): Promise<void> {
    return creator.promptAndInsert();
}

export function shouldAnalyzeDocument(document: vscode.TextDocument): boolean {
    return document.languageId === 'uniface';
}

export function analyzeOpenUnifaceDocuments(
    documents: readonly vscode.TextDocument[],
    analyzers: DocumentAnalyzer[]
): void {
    for (const document of documents) {
        if (!shouldAnalyzeDocument(document)) {
            continue;
        }

        for (const analyzer of analyzers) {
            analyzer.analyzeDocument(document);
        }
    }
}

export function activate(context: vscode.ExtensionContext) {
    registerGoldInterceptor(context);
    registerGoldDecorationEvents(context);
    const entryTree = registerTreeDataProvider(context);

    const variableAnalyzer = new UnifaceUnusedVariableAnalyzer();
    const undeclaredVariableAnalyzer = new UndeclaredVariableAnalyzer();
    const blockStructureAnalyzer = new BlockStructureAnalyzer();
    const declarationValidationAnalyzer = new DeclarationValidationAnalyzer();
    const typeMismatchAnalyzer = new TypeMismatchAnalyzer();
    const unusedLabelsAnalyzer = new UnusedLabelsAnalyzer();
    const declarationCommand = new DeclareVariableCommand();
    const parameterDeclarationCommand = new DeclareParameterCommand();
    const analyzers: SnapshotAnalyzer[] = [
        variableAnalyzer,
        undeclaredVariableAnalyzer,
        blockStructureAnalyzer,
        declarationValidationAnalyzer,
        typeMismatchAnalyzer,
        unusedLabelsAnalyzer,
    ];
    const analysisTimers = new Map<string, ReturnType<typeof setTimeout>>();
    const snapshotBuilder = new DocumentAnalysisSnapshotBuilder();
    const analyzeDocument = (document: vscode.TextDocument) => {
        if (!shouldAnalyzeDocument(document)) {
            return;
        }

        const snapshot = snapshotBuilder.build(document);
        for (const analyzer of analyzers) {
            analyzer.analyzeSnapshot(snapshot);
        }
        entryTree.refreshSnapshot(snapshot);
    };
    const scheduleAnalysis = (document: vscode.TextDocument) => {
        if (!shouldAnalyzeDocument(document)) {
            return;
        }

        const key = document.uri.toString();
        const previousTimer = analysisTimers.get(key);
        if (previousTimer) {
            clearTimeout(previousTimer);
        }

        analysisTimers.set(
            key,
            setTimeout(() => {
                analysisTimers.delete(key);
                analyzeDocument(document);
            }, 250)
        );
    };

    context.subscriptions.push(
        vscode.commands.registerCommand('uniface-extension.entry', () => {
            return runPromptAndInsert(new EntryCreator());
        }),
        vscode.commands.registerCommand('uniface-extension.operation', () => {
            return runPromptAndInsert(new OperationCreator());
        }),
        vscode.commands.registerCommand(declareVariableCommand, (uri, name, usageLine) => {
            return declarationCommand.execute(uri, name, usageLine);
        }),
        vscode.commands.registerCommand(declareParameterCommand, (uri, name, usageLine) => {
            return parameterDeclarationCommand.execute(uri, name, usageLine);
        }),
        vscode.languages.registerCompletionItemProvider('uniface', new CompletionItemProvider(), '>'),
        vscode.languages.registerDocumentFormattingEditProvider('uniface', formatterProvider()),
        vscode.languages.registerDefinitionProvider('uniface', new UnifaceDefinitionProvider()),
        vscode.languages.registerRenameProvider('uniface', new LocalRenameProvider()),
        vscode.languages.registerHoverProvider('uniface', new StructTypeHoverProvider()),
        vscode.languages.registerCodeActionsProvider(
            'uniface',
            new UndeclaredVariableQuickFixProvider(),
            { providedCodeActionKinds: UndeclaredVariableQuickFixProvider.providedCodeActionKinds }
        ),
        vscode.languages.registerSignatureHelpProvider(
            { language: 'uniface' },
            new UnifaceSignatureHelpProvider(),
            ' ',
            '(',
            ','
        ),
        vscode.workspace.onDidOpenTextDocument((doc) => {
            analyzeDocument(doc);
        }),
        vscode.workspace.onDidChangeTextDocument((e) => {
            scheduleAnalysis(e.document);
        }),
        vscode.workspace.onDidCloseTextDocument((doc) => {
            const key = doc.uri.toString();
            const timer = analysisTimers.get(key);
            if (timer) {
                clearTimeout(timer);
                analysisTimers.delete(key);
            }
            variableAnalyzer.clearDiagnostics(doc);
            undeclaredVariableAnalyzer.clearDiagnostics(doc);
            blockStructureAnalyzer.clearDiagnostics(doc);
            declarationValidationAnalyzer.clearDiagnostics(doc);
            typeMismatchAnalyzer.clearDiagnostics(doc);
            unusedLabelsAnalyzer.clearDiagnostics(doc);
        }),
        {
            dispose: () => {
                for (const timer of analysisTimers.values()) {
                    clearTimeout(timer);
                }
                analysisTimers.clear();
            },
        },
        variableAnalyzer,
        undeclaredVariableAnalyzer,
        blockStructureAnalyzer,
        declarationValidationAnalyzer,
        typeMismatchAnalyzer,
        unusedLabelsAnalyzer
    );

    for (const document of vscode.workspace.textDocuments) {
        analyzeDocument(document);
    }
}

export function deactivate() {
    return undefined;
}
