import * as vscode from 'vscode';
import { GetStatementList } from './code/getStatementList.use.case';
import { GetBlockAroundPosition } from './code/getBlockAroundPosition.use.case';
import { GetEntriesCompletionList } from './code/getEntriesCompletionList.use.case';
import { GetParametersFromBlock } from './code/getParametersFromBlock.use.case';
import { GetUnifaceProcFunctionList } from './code/getUnifaceProcFunctionList.use.case';
import { GetVariablesFromBlock } from './code/getVariablesFromBlock.use.case';
import { StringListToCompletionItems } from './code/stringListToCompletionItems.use.case';
import { VariablesToCompletionItems } from './code/variablesToCompletionItems.use.case';
import { GetSnippetDefinitions } from './snippets/getSnippetDefinitions.use.case';
import { CustomSnippetsCompletionItems } from './snippets/customSnippetsCompletionItems';
import { CodeAnalyzer } from './util/codeAnalyzer.use.case';
import { isBlockdataLine } from './util/procCodeScanner';
import { GetStructMemberCompletions } from './structTypes/getStructMemberCompletions';

export class CompletionItemProvider implements vscode.CompletionItemProvider {
    public provideCompletionItems = (
        document: vscode.TextDocument,
        position: vscode.Position,
        _token?: vscode.CancellationToken,
        context?: vscode.CompletionContext
    ) => {
        const completions: vscode.CompletionItem[] = [];
        const documentLines = document.getText().split('\n');
        const lineText = document.lineAt(position).text.trim();

        if (
            CodeAnalyzer.isLineCommented(lineText) ||
            isBlockdataLine(documentLines, position.line)
        ) {
            return [];
        }

        const entries = new GetEntriesCompletionList().execute(document, position);

        if (entries.length > 0) {
            return this.removeDuplicateCompletions(entries);
        }

        const isTriggeredByArrow = this.isTriggeredByArrow(context);
        const blockText = new GetBlockAroundPosition().execute(document, position);

        if (!blockText) {
            return isTriggeredByArrow ? [] : this.getSnippetCompletions();
        }

        const parameters = new GetParametersFromBlock().execute(blockText);
        const variables = new GetVariablesFromBlock().execute(blockText);
        const memberCompletions = new GetStructMemberCompletions().execute(
            documentLines,
            position,
            [...parameters, ...variables]
        );

        if (memberCompletions) {
            return memberCompletions;
        }

        if (isTriggeredByArrow) {
            return [];
        }

        const reservedFunctions = new GetUnifaceProcFunctionList().execute();
        const dollarPrefixedTokenRange = this.getDollarPrefixedTokenRange(document, position);

        completions.push(
            ...new StringListToCompletionItems().execute(
                new GetStatementList().execute(),
                vscode.CompletionItemKind.Keyword
            ),
            ...new VariablesToCompletionItems().execute(
                [...parameters, ...variables],
                dollarPrefixedTokenRange ?? undefined
            ),
            ...this.getSnippetCompletions()
        );

        if (dollarPrefixedTokenRange) {
            const procFunctionCompletions = new StringListToCompletionItems().execute(
                reservedFunctions.map((proc) => proc.name),
                vscode.CompletionItemKind.Method
            );

            for (const completion of procFunctionCompletions) {
                completion.range = dollarPrefixedTokenRange;
            }

            completions.push(...procFunctionCompletions);
        }

        return this.removeDuplicateCompletions(completions);
    };

    private isTriggeredByArrow(context: vscode.CompletionContext | undefined): boolean {
        return (
            context?.triggerKind === vscode.CompletionTriggerKind.TriggerCharacter &&
            context.triggerCharacter === '>'
        );
    }

    private getSnippetCompletions(): vscode.CompletionItem[] {
        return new CustomSnippetsCompletionItems().execute(
            new GetSnippetDefinitions().execute(vscode.workspace.getConfiguration('uniface'))
        );
    }

    private getDollarPrefixedTokenRange(
        document: vscode.TextDocument,
        position: vscode.Position
    ): vscode.Range | null {
        const textBeforeCursor = document.lineAt(position).text.slice(0, position.character);
        const match = /\$\w*$/.exec(textBeforeCursor);

        if (match?.index === undefined) {
            return null;
        }

        return new vscode.Range(position.line, match.index, position.line, position.character);
    }

    private removeDuplicateCompletions(
        completions: vscode.CompletionItem[]
    ): vscode.CompletionItem[] {
        const labels = new Set<string>();

        return completions.filter((completion) => {
            const label =
                typeof completion.label === 'string' ? completion.label : completion.label.label;
            const normalizedLabel = label.toLowerCase();

            if (labels.has(normalizedLabel)) {
                return false;
            }

            labels.add(normalizedLabel);
            return true;
        });
    }
}
