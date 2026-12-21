import * as vscode from 'vscode';
import { formatStructMemberType } from './formatStructMemberType';
import type { StructTypeMember } from './structType';

export class StructMembersToCompletionItems {
    execute(
        members: StructTypeMember[],
        range?: vscode.CompletionItem['range']
    ): vscode.CompletionItem[] {
        return members.map((member) => {
            const completion = new vscode.CompletionItem(
                member.name,
                vscode.CompletionItemKind.Field
            );
            completion.insertText = member.name;
            completion.detail = formatStructMemberType(member);
            if (range) {
                completion.range = range;
            }
            return completion;
        });
    }
}
