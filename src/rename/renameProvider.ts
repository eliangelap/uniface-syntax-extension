import {
    Range,
    WorkspaceEdit,
    type CancellationToken,
    type Position,
    type RenameProvider,
    type TextDocument,
} from 'vscode';
import { GetBlockAroundPosition } from '../code/getBlockAroundPosition.use.case';
import { LocalRenameError, resolveLocalRename, validateLocalName } from './localRename';

function resolve(document: TextDocument, position: Position, token: CancellationToken) {
    if (token.isCancellationRequested) {
        return;
    }
    const version = document.version;
    const cancelled = () =>
        token.isCancellationRequested || document.version !== version || document.isClosed;
    const block = new GetBlockAroundPosition().execute(document, position);
    if (!block) {
        throw new LocalRenameError(
            'Select a local variable or parameter inside a ProcScript block.'
        );
    }
    try {
        const result = resolveLocalRename(block, position, cancelled);
        if (!cancelled()) {
            return { result, cancelled };
        }
    } catch (error) {
        if (!cancelled()) {
            throw error;
        }
    }
}

export class LocalRenameProvider implements RenameProvider {
    public async prepareRename(
        document: TextDocument,
        position: Position,
        token: CancellationToken
    ) {
        const resolved = resolve(document, position, token);
        if (!resolved) {
            return;
        }
        const { name, parts } = resolved.result.target;
        const part = parts.find(({ line }) => line === position.line);
        if (part) {
            return {
                range: new Range(part.line, part.start, part.line, part.end),
                placeholder: name,
            };
        }
    }

    public async provideRenameEdits(
        document: TextDocument,
        position: Position,
        newName: string,
        token: CancellationToken
    ) {
        const resolved = resolve(document, position, token);
        if (!resolved) {
            return;
        }
        const { result, cancelled } = resolved;
        validateLocalName(result, newName);
        await new Promise<void>((resume) => setImmediate(resume));
        const edit = new WorkspaceEdit();
        let previous: Range | undefined;
        for (const { parts } of result.occurrences) {
            let offset = 0;
            for (const part of parts) {
                if (cancelled()) {
                    return;
                }
                const range = new Range(part.line, part.start, part.line, part.end);
                if (previous && previous.end.isAfter(range.start)) {
                    throw new LocalRenameError('Overlapping rename ranges.');
                }
                const next =
                    part === parts.at(-1) ? newName.length : offset + part.end - part.start;
                edit.replace(document.uri, range, newName.slice(offset, next));
                previous = range;
                offset = next;
            }
        }
        return cancelled() ? undefined : edit;
    }
}
