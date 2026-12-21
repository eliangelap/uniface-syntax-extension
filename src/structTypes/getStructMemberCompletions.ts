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
        const access = parseMemberAccessBeforeCursor(
            codeLines[position.line].slice(0, position.character)
        );

        if (!access) {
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

        const partialMemberRange = new vscode.Range(
            position.line,
            position.character - access.partialMember.length,
            position.line,
            position.character
        );

        return new StructMembersToCompletionItems().execute(
            accessedType.members,
            partialMemberRange
        );
    }

    private isAnnotatedStruct(
        variableName: string,
        declaredVariables: DeclaredVariable[]
    ): boolean {
        const variable = findDeclaredVariable(variableName, declaredVariables);
        return variable?.dataType.toLowerCase() === 'struct' && !!variable.typeAnnotation;
    }
}
