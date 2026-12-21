import type { StructTypeMember } from './structType';

/** Formats a member type as written in `@type` definitions: `string?`, `TTelefone[]`. */
export function formatStructMemberType(member: StructTypeMember): string {
    return `${member.dataType}${member.isArray ? '[]' : ''}${member.isOptional ? '?' : ''}`;
}
