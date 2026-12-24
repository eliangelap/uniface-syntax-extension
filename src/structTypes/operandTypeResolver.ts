import type { DeclaredVariable } from '../code/getVariablesFromBlock.use.case';
import { variableTypes } from '../regExpConstants';
import type { StructTypeRegistry } from './structType';
import {
    findDeclaredVariable,
    parseMemberPath,
    resolveMember,
    resolveVariableStructType,
} from './structMemberPathResolver';

export type OperandType = { kind: 'primitive'; name: string } | { kind: 'struct'; typeName: string };

const UNKNOWN_PRIMITIVE = 'any';
const STRUCT_DATA_TYPE = 'struct';
const PRIMITIVE_TYPES = new Set(variableTypes.filter((type) => type !== STRUCT_DATA_TYPE));

function resolveVariableType(
    variableName: string,
    variables: DeclaredVariable[],
    registry: StructTypeRegistry,
): OperandType | undefined {
    const declared = findDeclaredVariable(variableName, variables);
    if (!declared) {
        return undefined;
    }
    const dataType = declared.dataType.toLowerCase();
    if (dataType === STRUCT_DATA_TYPE) {
        const structType = resolveVariableStructType(variableName, variables, registry);
        return structType ? { kind: 'struct', typeName: structType.name } : undefined;
    }
    return toPrimitive(dataType);
}

function resolveMemberDataType(dataType: string, registry: StructTypeRegistry): OperandType | undefined {
    const structType = registry.get(dataType);
    if (structType) {
        return { kind: 'struct', typeName: structType.name };
    }
    return toPrimitive(dataType.toLowerCase());
}

function toPrimitive(lowerCaseType: string): OperandType | undefined {
    if (lowerCaseType === UNKNOWN_PRIMITIVE || !PRIMITIVE_TYPES.has(lowerCaseType)) {
        return undefined;
    }
    return { kind: 'primitive', name: lowerCaseType };
}

/**
 * Resolves the static type of an assignment operand that is a plain variable or
 * a member path (`vStc->a{1}->b`). Anything else, or anything not statically
 * known, resolves to `undefined`.
 */
export function resolveOperandType(
    operand: string,
    variables: DeclaredVariable[],
    registry: StructTypeRegistry,
): OperandType | undefined {
    const path = parseMemberPath(operand);
    if (!path) {
        return undefined;
    }
    if (path.memberNames.length === 0) {
        return resolveVariableType(path.variableName, variables, registry);
    }
    const member = resolveMember(path.variableName, path.memberNames, variables, registry);
    return member ? resolveMemberDataType(member.dataType, registry) : undefined;
}
