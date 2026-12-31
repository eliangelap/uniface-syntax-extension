import {
    createCodeScannerState,
    getCodeOutsideStringsAndComments,
    getCodeOutsideStringsAndCommentsLines,
    getLineContinuationMarkerIndex,
    getNextCodeScannerState,
} from './procCodeScanner';

interface ISourceSpan {
    line: number;
    start: number;
    end: number;
}

export interface ILogicalProcLine {
    text: string;
    code: string;
    spans: readonly ISourceSpan[];
}

export interface IProcPosition {
    line: number;
    start: number;
}

export function getLogicalProcCodeLines(
    lines: readonly string[],
    options?: { includeInterpolations: boolean }
): ILogicalProcLine[] {
    const groups: Array<{ text: string; spans: ISourceSpan[] }> = [];
    let parts: string[] = [];
    let length = 0;
    let spans: ISourceSpan[] = [];
    let state = createCodeScannerState();

    for (const [line, raw] of lines.entries()) {
        const scan = getCodeOutsideStringsAndComments(
            raw, state, options?.includeInterpolations ? 'physical' : undefined
        );
        state = getNextCodeScannerState(raw, scan);
        const marker = scan.isBlockdata ? undefined : getLineContinuationMarkerIndex(raw, scan);
        const part = raw.slice(0, marker ?? raw.replace(/\r$/, '').length);
        spans.push({ line, start: length, end: length + part.length });
        length += part.length;
        parts.push(part);

        if (marker === undefined || line === lines.length - 1) {
            groups.push({ text: parts.join(''), spans });
            parts = [];
            length = 0;
            spans = [];
        }
    }

    const codeLines = getCodeOutsideStringsAndCommentsLines(
        groups.map((group) => group.text),
        options?.includeInterpolations
    );
    return groups.map((group, index) => ({ ...group, code: codeLines[index] }));
}

export function getPhysicalPosition(
    logical: ILogicalProcLine,
    offset: number
): IProcPosition | undefined {
    const span = logical.spans.find(
        (candidate) => offset >= candidate.start && offset < candidate.end
    );
    return span ? { line: span.line, start: offset - span.start } : undefined;
}

export function getPhysicalRange(
    logical: ILogicalProcLine,
    startOffset: number,
    endOffset: number
): { start: IProcPosition; end: IProcPosition } | undefined {
    const start = getPhysicalPosition(logical, startOffset);
    const last = getPhysicalPosition(logical, endOffset - 1);
    if (!start || !last || endOffset <= startOffset) {
        return undefined;
    }
    return { start, end: { line: last.line, start: last.start + 1 } };
}
