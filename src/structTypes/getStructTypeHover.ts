import type * as vscode from 'vscode';
import type { DeclaredVariable } from '../code/getVariablesFromBlock.use.case';
import { getCodeOutsideStringsAndCommentsLines } from '../util/procCodeScanner';
import { formatStructMemberHover, formatStructVariableHover } from './formatStructType';
import {
    findDeclaredVariable,
    parseMemberAccessAt,
    parseVariableAt,
    resolveMember,
    resolveVariableStructType,
} from './structMemberPathResolver';
import { StructTypeDefinitionParser } from './structTypeDefinitionParser';

/**
 * Builds the hover markdown for an annotated struct variable or one of its
 * members under `position`. Returns `undefined` when nothing typed is hovered.
 */
export class GetStructTypeHover {
    execute(
        documentLines: readonly string[],
        position: vscode.Position,
        declaredVariables: DeclaredVariable[]
    ): string | undefined {
        if (position.line >= documentLines.length) {
            return undefined;
        }

        const codeLine = getCodeOutsideStringsAndCommentsLines(
            documentLines.slice(0, position.line + 1)
        )[position.line];
        const access =
            parseMemberAccessAt(codeLine, position.character) ??
            parseVariableAt(codeLine, position.character);
        const variable = access && findDeclaredVariable(access.variableName, declaredVariables);

        if (!access || !variable?.typeAnnotation) {
            return undefined;
        }

        const registry = new StructTypeDefinitionParser().execute(documentLines);

        if (access.memberNames.length === 0) {
            const type = resolveVariableStructType(variable.name, declaredVariables, registry);
            return type
                ? formatStructVariableHover(variable.name, variable.typeAnnotation, type)
                : undefined;
        }

        const member = resolveMember(
            variable.name,
            access.memberNames,
            declaredVariables,
            registry
        );
        return member ? formatStructMemberHover(member, registry.get(member.dataType)) : undefined;
    }
}
