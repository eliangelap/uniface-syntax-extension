import type { BlockCode } from '../code/getBlockAroundPosition.use.case';
import { blockEndRegex, blockStartRegex, variableTypes } from '../regExpConstants';
import { StatementContextAnalyzer } from '../undeclaredVariables/statementContextAnalyzer';
import { getLogicalProcCodeLines, type ILogicalProcLine } from '../util/logicalProcCode';

import { extractionFormat, referenceOffsets, reserved, statements } from './referenceOffsets';

export class LocalRenameError extends Error {}

const identifier = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;
const typedDeclaration = new RegExp(
    String.raw`^\s*(${variableTypes.join('|')})\s+(\w+(?:\s*,\s*\w+)*)\s*$`,
    'i'
);
const signedHandle = /^\s*(?:(?:public|partner)\s+)?(handle)\s+\w+(?:\s*,\s*\w+)*\s+(\w+)\s*$/i;
const structParameter = /^\s*by(?:ref|val)\s+(struct)\s+(\w+)\s*$/i;

function parseDeclaration(code: string, line: number, parameter: boolean) {
    const direction = /\s*:\s*(?:in|out|inout)\s*$/i;
    if (parameter && !direction.test(code)) {
        throw new LocalRenameError('Ambiguous parameter direction.');
    }
    const body = parameter ? code.replace(direction, '') : code;
    if (parameter && /^\s*(?:\w+\s+)?\$[a-z]\w{0,31}\$\s*$/i.test(body)) {
        return [];
    }
    const match =
        typedDeclaration.exec(body) ??
        signedHandle.exec(body) ??
        (parameter && structParameter.exec(body));
    if (!match || (parameter && match[2].includes(','))) {
        throw new LocalRenameError('Ambiguous local declaration.');
    }
    const [, dataType, names] = match;
    const start = body.lastIndexOf(names);
    return Array.from(names.matchAll(/\w+/g), (token) => {
        const name = token[0];
        if (!identifier.test(name)) {
            throw new LocalRenameError('Invalid local declaration.');
        }
        return { name, dataType, line, offset: start + token.index, extraction: false };
    });
}

function checkScope(lines: ILogicalProcLine[]) {
    if (
        !blockStartRegex.test(lines[0]?.code ?? '') ||
        !blockEndRegex.test(lines.at(-1)?.code ?? '')
    ) {
        throw new LocalRenameError('Rename requires a complete ProcScript block.');
    }
    const sections = new Set<string>();
    const declarationLines = new Map<number, ReturnType<typeof parseDeclaration>>();
    const names = new Set<string>();
    let previous = '';
    let section = '';
    for (const [index, { code }] of lines.entries()) {
        if (
            (index > 0 && blockStartRegex.test(code)) ||
            (index < lines.length - 1 && blockEndRegex.test(code)) ||
            /^\s*#enddefine\b/i.test(code)
        ) {
            throw new LocalRenameError('Ambiguous ProcScript block boundary.');
        }
        const marker = code.trim().toLowerCase();
        if (!marker) {
            continue;
        }
        if (marker === 'params' || marker === 'variables') {
            const consecutive = marker === 'variables' && previous === 'endvariables';
            if (section || (sections.has(marker) && !consecutive)) {
                throw new LocalRenameError('Ambiguous declaration section.');
            }
            sections.add(marker);
            section = marker;
        } else if (marker === 'endparams' || marker === 'endvariables') {
            if (marker !== 'end' + section) {
                throw new LocalRenameError('Mismatched declaration section.');
            }
            if (previous === section) {
                throw new LocalRenameError('Ambiguous empty declaration section.');
            }
            section = '';
        } else if (section) {
            const parsed = parseDeclaration(code, index, section === 'params');
            for (const symbol of parsed) {
                const key = symbol.name.toLowerCase();
                if (names.has(key)) {
                    throw new LocalRenameError('Ambiguous duplicate declaration.');
                }
                names.add(key);
            }
            declarationLines.set(index, parsed);
        }
        previous = marker;
    }
    if (section) {
        throw new LocalRenameError('Incomplete declaration section.');
    }
    return { declarationLines, names };
}

function physicalParts(line: ILogicalProcLine, offset: number, length: number, base: number) {
    const end = offset + length;
    return line.spans
        .filter((span) => span.start < end && span.end > offset && span.end > span.start)
        .map((span) => ({
            line: base + span.line,
            start: Math.max(offset, span.start) - span.start,
            end: Math.min(end, span.end) - span.start,
        }));
}

function collectOccurrences(
    lines: ILogicalProcLine[],
    base: number,
    { declarationLines, names }: ReturnType<typeof checkScope>,
    cancelled: () => boolean
) {
    const symbols = Array.from(declarationLines.values()).flat();
    const context = new StatementContextAnalyzer(statements);
    const occurrences = [];
    for (const [index, logical] of lines.entries()) {
        if (cancelled()) {
            throw new LocalRenameError('Rename cancelled.');
        }
        if (index === 0 || index === lines.length - 1) {
            continue;
        }
        const entries = declarationLines.get(index);
        const declaration = entries !== undefined;
        const tokens = entries ?? referenceOffsets(logical.code, context, symbols, logical.text);
        for (const { name, offset, extraction } of tokens) {
            if (names.has(name.toLowerCase())) {
                const parts = physicalParts(logical, offset, name.length, base);
                occurrences.push({ name, parts, declaration, index, extraction });
            }
        }
    }
    return { occurrences, symbols };
}

export function resolveLocalRename(
    block: BlockCode,
    position: { line: number; character: number },
    cancelled: () => boolean
) {
    const lines = getLogicalProcCodeLines(block.lines, { includeInterpolations: true });
    const { occurrences: candidates, symbols: declarations } = collectOccurrences(
        lines,
        block.startLine,
        checkScope(lines),
        cancelled
    );
    const target = candidates.find(({ parts }) =>
        parts.some(
            ({ line, start, end }) =>
                position.line === line && position.character >= start && position.character < end
        )
    );
    const key = target?.name.toLowerCase();
    const matches = declarations.filter(({ name }) => name.toLowerCase() === key);
    if (!target || !key || reserved.has(key) || matches.length !== 1) {
        throw new LocalRenameError('Select a uniquely declared local variable or parameter.');
    }
    const occurrences = candidates.filter(({ name }) => name.toLowerCase() === key);
    const declared = occurrences.filter(({ declaration }) => declaration);
    if (declared.length !== 1 || declared[0].index !== matches[0].line) {
        throw new LocalRenameError('Ambiguous local declaration.');
    }
    return { target, occurrences, declarations };
}

export function validateLocalName(result: ReturnType<typeof resolveLocalRename>, newName: string) {
    const key = newName.toLowerCase();
    if (!identifier.test(newName) || reserved.has(key)) {
        throw new LocalRenameError('Invalid or reserved ProcScript identifier.');
    }
    if (extractionFormat.test(newName) && result.occurrences.some((o) => o.extraction)) {
        throw new LocalRenameError(
            'This name would turn a local reference into an extraction format.'
        );
    }
    if (
        key !== result.target.name.toLowerCase() &&
        result.declarations.some(({ name }) => name.toLowerCase() === key)
    ) {
        throw new LocalRenameError('This name is already declared in the current block.');
    }
}
