import * as vscode from 'vscode';
import type { StructTypeMember } from './structType';

export class StructMembersToCompletionItems {
    execute(members: StructTypeMember[], range?: vscode.Range): vscode.CompletionItem[] {
        return members.map((member) => {
            const completion = new vscode.CompletionItem(
                member.name,
                vscode.CompletionItemKind.Field
            );
            completion.insertText = member.name;
            completion.detail = formatMemberType(member);
            if (range) {
                completion.range = range;
            }
            return completion;
        });
    }
}

function formatMemberType(member: StructTypeMember): string {
    return `${member.dataType}${member.isArray ? '[]' : ''}${member.isOptional ? '?' : ''}`;
}
