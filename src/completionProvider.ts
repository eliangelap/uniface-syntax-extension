import * as vscode from 'vscode';
import { GetStatementList } from './code/getStatementList.use.case';
import { GetBlockAroundPosition } from './code/getBlockAroundPosition.use.case';
import { GetEntriesCompletionList } from './code/getEntriesCompletionList.use.case';
import { GetParametersFromBlock } from './code/getParametersFromBlock.use.case';
import { GetUnifaceProcFunctionList } from './code/getUnifaceProcFunctionList.use.case';
import { GetVariablesFromBlock } from './code/getVariablesFromBlock.use.case';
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
        const line = document.lineAt(position).text;
        const lineText = line.trim();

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
        const dollarPrefixedTokenRange = this.getDollarPrefixedTokenRange(line, position);
        const isGlobal = dollarPrefixedTokenRange && line[dollarPrefixedTokenRange.start.character - 1] === '$';
        const suggestedParameters = isGlobal
            ? parameters.filter((parameter) => !parameter.name.startsWith('$'))
            : parameters;

        completions.push(
            ...this.getStatementCompletions(),
            ...new VariablesToCompletionItems().execute(
                [...suggestedParameters, ...variables],
                dollarPrefixedTokenRange
                    ? this.getComponentTokenRange(line, dollarPrefixedTokenRange)
                    : undefined
            ),
            ...this.getSnippetCompletions()
        );

        if (dollarPrefixedTokenRange) {
            const procFunctionCompletions = reservedFunctions.map((procFunction) => {
                const completion = new vscode.CompletionItem(
                    procFunction.name,
                    vscode.CompletionItemKind.Method
                );

                completion.insertText = procFunction.name;
                completion.range = dollarPrefixedTokenRange;
                completion.documentation = new vscode.MarkdownString(
                    `[Official documentation](${procFunction.link})`
                );

                if (procFunction.deprecated) {
                    completion.tags = [vscode.CompletionItemTag.Deprecated];
                    completion.detail = 'Deprecated';
                }

                return completion;
            });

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
        line: string,
        position: vscode.Position
    ): vscode.Range | null {
        const textBeforeCursor = line.slice(0, position.character);
        const match = /\$\w*$/.exec(textBeforeCursor);

        if (match?.index === undefined) {
            return null;
        }

        return new vscode.Range(position.line, match.index, position.line, position.character);
    }

    private getComponentTokenRange(line: string, prefix: vscode.Range): vscode.Range {
        const { start, end } = prefix;
        if (end.character === start.character + 1) {
            const closedToken = /\$\w+\$$/.exec(line.slice(0, end.character));
            if (closedToken) {
                return new vscode.Range(start.line, closedToken.index, end.line, end.character);
            }
        }

        const suffix = /^\w*\$?/.exec(line.slice(end.character))?.[0] ?? '';
        return new vscode.Range(start.line, start.character, end.line, end.character + suffix.length);
    }

    private getStatementCompletions(): vscode.CompletionItem[] {
        return new GetStatementList().execute().map((statement) => {
            const completion = new vscode.CompletionItem(
                statement.name,
                vscode.CompletionItemKind.Keyword
            );
            completion.insertText = statement.name;

            if (statement.docs || statement.syntax || statement.link) {
                const documentation = new vscode.MarkdownString();
                if (statement.docs) {
                    documentation.appendMarkdown(statement.docs);
                }
                if (statement.syntax) {
                    documentation.appendCodeblock(statement.syntax, 'uniface');
                }
                if (statement.link) {
                    documentation.appendMarkdown(`\n\n[Official documentation](${statement.link})`);
                }
                completion.documentation = documentation;
            }
            if (statement.params.length > 0) {
                completion.detail = statement.params.join(', ');
            }
            if (statement.deprecated) {
                completion.tags = [vscode.CompletionItemTag.Deprecated];
                completion.detail = 'Deprecated';
            }
            return completion;
        });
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
