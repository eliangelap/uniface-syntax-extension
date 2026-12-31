import type { BlockCode } from '../code/getBlockAroundPosition.use.case';
import { GetParametersFromBlock } from '../code/getParametersFromBlock.use.case';
import { scanProcLines } from '../util/procCodeScanner';
import {
    type DeclaredVariable,
    GetVariablesFromBlock,
} from '../code/getVariablesFromBlock.use.case';
import { blockEndRegex, blockStartRegex } from '../regExpConstants';
import { StatementContextAnalyzer } from '../undeclaredVariables/statementContextAnalyzer';
import { getLogicalProcCodeLines, type ILogicalProcLine } from '../util/logicalProcCode';

import { referenceOffsets, reserved, statements } from './referenceOffsets';

export class LocalRenameError extends Error {}

function checkScope(lines: ILogicalProcLine[]) {
    if (
        !blockStartRegex.test(lines[0]?.code ?? '') ||
        !blockEndRegex.test(lines.at(-1)?.code ?? '')
    ) {
        throw new LocalRenameError('Rename requires a complete ProcScript block.');
    }
    const sections = new Set<string>();
    const declarationLines = new Set<number>();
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
        if (marker === 'params' || marker === 'variables') {
            if (section || sections.has(marker)) {
                throw new LocalRenameError('Ambiguous declaration section.');
            }
            sections.add(marker);
            section = marker;
        } else if (marker === 'endparams' || marker === 'endvariables') {
            if (marker !== 'end' + section) {
                throw new LocalRenameError('Mismatched declaration section.');
            }
            section = '';
        } else if (section) {
            declarationLines.add(index);
        }
    }
    if (section) {
        throw new LocalRenameError('Incomplete declaration section.');
    }
    return declarationLines;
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

function getDeclarations(lines: ILogicalProcLine[], block: BlockCode) {
    const logical = { lines: lines.map(({ text }) => text), startLine: 0, text: block.text };
    const scanned = scanProcLines(logical.lines);
    return [
        ...new GetVariablesFromBlock(() => scanned).execute(logical),
        ...new GetParametersFromBlock(() => scanned).execute(logical),
    ];
}

function collectOccurrences(
    lines: ILogicalProcLine[],
    base: number,
    symbols: DeclaredVariable[],
    cancelled: () => boolean
) {
    const declarations = checkScope(lines);
    const names = new Set(symbols.map(({ name }) => name.toLowerCase()));
    const context = new StatementContextAnalyzer(statements);
    const occurrences = [];
    for (const [index, logical] of lines.entries()) {
        if (cancelled()) {
            throw new LocalRenameError('Rename cancelled.');
        }
        if (index === 0 || index === lines.length - 1) {
            continue;
        }
        const declaration = declarations.has(index);
        const tokens = declaration
            ? Array.from(logical.code.matchAll(/\b[A-Za-z_]\w*\b/g)).slice(1)
            : referenceOffsets(logical.code, context, symbols, logical.text);
        for (const token of tokens) {
            const name = token[0];
            if (names.has(name.toLowerCase()) && logical.code[token.index - 1] !== '$') {
                const parts = physicalParts(logical, token.index, name.length, base);
                occurrences.push({ name, parts, declaration, index });
            }
        }
    }
    return occurrences;
}

export function resolveLocalRename(
    block: BlockCode,
    position: { line: number; character: number },
    cancelled: () => boolean
) {
    const lines = getLogicalProcCodeLines(block.lines, { includeInterpolations: true });
    const declarations = getDeclarations(lines, block);
    const candidates = collectOccurrences(lines, block.startLine, declarations, cancelled);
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
    if (!/^[A-Za-z_]\w*$/.test(newName) || reserved.has(key)) {
        throw new LocalRenameError('Invalid or reserved ProcScript identifier.');
    }
    if (
        key !== result.target.name.toLowerCase() &&
        result.declarations.some(({ name }) => name.toLowerCase() === key)
    ) {
        throw new LocalRenameError('This name is already declared in the current block.');
    }
}
