import * as vscode from 'vscode';
import { GetBlockAroundPosition } from '../code/getBlockAroundPosition.use.case';
import { GetParametersFromBlock } from '../code/getParametersFromBlock.use.case';
import { GetVariablesFromBlock } from '../code/getVariablesFromBlock.use.case';
import { GetStructTypeHover } from './getStructTypeHover';

const WORD_PATTERN = /\$?\w+\$?/;

export class StructTypeHoverProvider implements vscode.HoverProvider {
    provideHover(
        document: vscode.TextDocument,
        position: vscode.Position,
        token: vscode.CancellationToken
    ): vscode.Hover | undefined {
        if (token.isCancellationRequested) {
            return undefined;
        }

        const wordRange = document.getWordRangeAtPosition(position, WORD_PATTERN);
        const block = wordRange && new GetBlockAroundPosition().execute(document, position);

        if (!block) {
            return undefined;
        }

        const declaredVariables = [
            ...new GetParametersFromBlock().execute(block),
            ...new GetVariablesFromBlock().execute(block),
        ];

        if (!declaredVariables.some((variable) => variable.typeAnnotation)) {
            return undefined;
        }

        const documentLines = document.getText().split('\n');
        const markdown = new GetStructTypeHover().execute(
            documentLines,
            position,
            declaredVariables
        );

        if (!markdown || token.isCancellationRequested) {
            return undefined;
        }

        return new vscode.Hover(new vscode.MarkdownString(markdown), wordRange);
    }
}
