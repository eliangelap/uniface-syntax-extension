import { formatStructMemberType } from './formatStructMemberType';
import type { StructType, StructTypeMember } from './structType';

/** Formats a type as its members with aligned type columns. */
export function formatStructType(type: StructType): string[] {
    const memberTypes = type.members.map(formatStructMemberType);
    const columnWidth = Math.max(0, ...memberTypes.map((memberType) => memberType.length));
    return [
        `${type.name} {`,
        ...type.members.map(
            (member, index) => `    ${memberTypes[index].padEnd(columnWidth)} ${member.name}`
        ),
        '}',
    ];
}

export function formatStructVariableHover(
    variableName: string,
    typeAnnotation: string,
    type: StructType
): string {
    return toUnifaceCodeBlock([
        `struct ${variableName} ;@type ${typeAnnotation}`,
        ...formatStructType(type),
    ]);
}

export function formatStructMemberHover(member: StructTypeMember, memberType?: StructType): string {
    return toUnifaceCodeBlock([
        `${member.name}: ${formatStructMemberType(member)}`,
        ...(memberType ? formatStructType(memberType) : []),
    ]);
}

function toUnifaceCodeBlock(lines: string[]): string {
    return ['```uniface', ...lines, '```'].join('\n');
}
