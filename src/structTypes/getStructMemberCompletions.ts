import * as vscode from 'vscode';
import type { DeclaredVariable } from '../code/getVariablesFromBlock.use.case';
import { getCodeOutsideStringsAndCommentsLines } from '../util/procCodeScanner';
import {
    findDeclaredVariable,
    parseMemberAccessBeforeCursor,
    resolveMemberPathType,
    resolveVariableStructType,
} from './structMemberPathResolver';
import { StructMembersToCompletionItems } from './structMembersToCompletionItems';
import { StructTypeDefinitionParser } from './structTypeDefinitionParser';

/**
 * Lists the members of the typed struct accessed right before the cursor.
 * Returns `undefined` when the cursor is not after a member access of an
 * annotated struct, and `[]` when the annotated type or the member path does
 * not resolve to a registered type.
 */
export class GetStructMemberCompletions {
    execute(
        documentLines: readonly string[],
        position: vscode.Position,
        declaredVariables: DeclaredVariable[]
    ): vscode.CompletionItem[] | undefined {
        if (!documentLines[position.line]?.slice(0, position.character).includes('->')) {
            return undefined;
        }

        const codeLines = getCodeOutsideStringsAndCommentsLines(
            documentLines.slice(0, position.line + 1)
        );
        const rawBeforeCursor = documentLines[position.line].slice(0, position.character);
        const codeBeforeCursor = codeLines[position.line].slice(0, position.character);
        const access = parseMemberAccessBeforeCursor(codeBeforeCursor);

        if (!access || this.isCursorOutsideCode(rawBeforeCursor, codeBeforeCursor)) {
            return undefined;
        }

        const registry = new StructTypeDefinitionParser().execute(documentLines);
        const rootType = resolveVariableStructType(
            access.variableName,
            declaredVariables,
            registry
        );

        if (!rootType) {
            return this.isAnnotatedStruct(access.variableName, declaredVariables) ? [] : undefined;
        }

        const accessedType = resolveMemberPathType(rootType, access.memberNames, registry);

        if (!accessedType) {
            return [];
        }

        return new StructMembersToCompletionItems().execute(
            accessedType.members,
            this.getMemberRange(documentLines[position.line], position, access.partialMember)
        );
    }

    /**
     * Masking keeps columns, so any difference between the raw and the masked
     * text after the last code arrow means the cursor is in a comment or string.
     */
    private isCursorOutsideCode(rawBeforeCursor: string, codeBeforeCursor: string): boolean {
        const arrowIndex = codeBeforeCursor.lastIndexOf('->');
        return rawBeforeCursor.slice(arrowIndex) !== codeBeforeCursor.slice(arrowIndex);
    }

    private getMemberRange(
        lineText: string,
        position: vscode.Position,
        partialMember: string
    ): { inserting: vscode.Range; replacing: vscode.Range } {
        const start = position.translate(0, -partialMember.length);
        const wordRest = /^\w*/.exec(lineText.slice(position.character))?.[0] ?? '';
        return {
            inserting: new vscode.Range(start, position),
            replacing: new vscode.Range(start, position.translate(0, wordRest.length)),
        };
    }

    private isAnnotatedStruct(
        variableName: string,
        declaredVariables: DeclaredVariable[]
    ): boolean {
        const variable = findDeclaredVariable(variableName, declaredVariables);
        return variable?.dataType.toLowerCase() === 'struct' && !!variable.typeAnnotation;
    }
}
