export type StringDelimiter = '"' | "'" | null;

export interface CodeScannerState {
    stringDelimiter: StringDelimiter;
    isInsideInterpolation: boolean;
    interpolationStringDelimiter: StringDelimiter;
    blockdataDelimiter: string | null;
    /** A comment is open at the end of the line; a `%\\` marker carries it to the next line. */
    isInsideComment: boolean;
}

export interface CodeScanResult {
    code: string;
    state: CodeScannerState;
    isBlockdata: boolean;
    commentStart: number | null;
    /** Comment text without the leading `;`; a continued comment line is entirely comment. */
    comment: string | null;
    /** The line continues a comment from the previous line through a `%\\` marker. */
    isContinuedComment: boolean;
}

export function createCodeScannerState(): CodeScannerState {
    return {
        stringDelimiter: null,
        isInsideInterpolation: false,
        interpolationStringDelimiter: null,
        blockdataDelimiter: null,
        isInsideComment: false,
    };
}

export function getContinuationMarkerIndex(line: string): number | undefined {
    return /%\\[ \t]*(?:;.*)?\r?$/.exec(line)?.index;
}

export type LineContinuation = 'comment' | 'code';

/** `%\\` followed only by spaces and tabs, optionally before a CRLF line ending. */
const MARKER_AT_END = /%\\[ \t]*\r?$/;
/** Inside a comment, `%\\` may also be followed by another comment. */
const MARKER_IN_COMMENT = /%\\[ \t]*(?:;[^\r\n]*)?\r?$/;

/** Masked code ending with `%\\`: a comment after the marker is already masked. */
export function hasCodeLineContinuation(code: string): boolean {
    return MARKER_AT_END.test(code);
}

/**
 * Decides from the scan result whether the line carries a comment or code to the next line,
 * so a marker inside a closed string is never taken as a continuation.
 */
export function getLineContinuation(
    line: string,
    result: Pick<CodeScanResult, 'code' | 'state' | 'commentStart' | 'isContinuedComment'>
): LineContinuation | null {
    const commentStart = result.isContinuedComment ? 0 : result.commentStart;
    if (commentStart !== null && MARKER_IN_COMMENT.test(line.slice(commentStart))) {
        return 'comment';
    }

    if (hasCodeLineContinuation(result.code)) {
        return 'code';
    }

    // An open string masks its own marker, so it is read from the raw line.
    const { stringDelimiter, isInsideInterpolation } = result.state;
    return (stringDelimiter || isInsideInterpolation) && MARKER_AT_END.test(line) ? 'code' : null;
}

/** Returns the physical marker position only when the scanner confirms a continuation. */
export function getLineContinuationMarkerIndex(line: string, result: CodeScanResult): number | undefined {
    const continuation = getLineContinuation(line, result);
    if (!continuation) {
        return undefined;
    }
    if (continuation === 'code') {
        const codeMarker = result.code.lastIndexOf('%\\');
        if (codeMarker !== -1) {
            return codeMarker;
        }
    }
    const marker = line.lastIndexOf('%\\');
    return marker === -1 ? undefined : marker;
}

export function getNextCodeScannerState(
    line: string,
    result: Pick<CodeScanResult, 'code' | 'state' | 'commentStart' | 'isContinuedComment'>
): CodeScannerState {
    const { state } = result;
    if (state.blockdataDelimiter) {
        return state;
    }

    const continuation = getLineContinuation(line, result);
    return continuation
        ? { ...state, isInsideComment: continuation === 'comment' }
        : createCodeScannerState();
}

export type ScannedProcLine = Pick<
    CodeScanResult,
    'code' | 'comment' | 'isBlockdata' | 'isContinuedComment'
>;

export type ProcLinesScanner = (lines: readonly string[]) => ScannedProcLine[];

/** Scans the lines once, carrying the scanner state from one line to the next. */
export const scanProcLines: ProcLinesScanner = (lines) =>
    scanLines(lines).map(({ code, comment, isBlockdata, isContinuedComment }) => ({
        code,
        comment,
        isBlockdata,
        isContinuedComment,
    }));

export function getCodeOutsideStringsAndCommentsLines(
    lines: readonly string[],
    includeInterpolations = false
): string[] {
    return scanLines(lines, includeInterpolations).map((line) => line.code);
}

export function getCommentOutsideStringsLines(lines: readonly string[]): (string | null)[] {
    return scanProcLines(lines).map((line) => line.comment);
}

function scanLines(lines: readonly string[], includeInterpolations = false): CodeScanResult[] {
    let state = createCodeScannerState();

    return lines.map((line) => {
        const result = getCodeOutsideStringsAndComments(line, state, includeInterpolations ? 'logical' : undefined);
        state = getNextCodeScannerState(line, result);
        return result;
    });
}

export function getCommentOutsideStrings(
    line: string,
    state: CodeScannerState = createCodeScannerState()
): string | null {
    return getCodeOutsideStringsAndComments(line, state).comment;
}

/** Scans the lines up to `lineNumber` and returns that line, or `undefined` when it is out of range. */
export function scanProcLineAt(
    lines: readonly string[],
    lineNumber: number
): ScannedProcLine | undefined {
    return lineNumber < 0 ? undefined : scanProcLines(lines.slice(0, lineNumber + 1))[lineNumber];
}

export function isBlockdataLine(lines: readonly string[], lineNumber: number): boolean {
    return scanProcLineAt(lines, lineNumber)?.isBlockdata ?? false;
}

export function getUnifaceStringEscapeLength(
    line: string,
    index: number,
    delimiter: Exclude<StringDelimiter, null>
): number {
    if (line[index] !== '%' || line[index + 1] !== '%') {
        return 0;
    }

    return line[index + 2] === '%' || line[index + 2] === delimiter ? 3 : 0;
}

export function getCodeOutsideStringsAndComments(
    line: string,
    initialState: CodeScannerState = createCodeScannerState(),
    interpolationMode?: 'physical' | 'logical'
): CodeScanResult {
    let interpolationStart = -1;
    let expressionDepth = 0;
    const literalOnly = interpolationMode && /^\s*perform\b/i.test(line);
    let stringDelimiter = initialState.stringDelimiter;
    let isInsideInterpolation = initialState.isInsideInterpolation;
    let interpolationStringDelimiter = initialState.interpolationStringDelimiter;
    let blockdataDelimiter = initialState.blockdataDelimiter;
    let isBackslashEscaped = false;
    let code = '';
    let isBlockdata = blockdataDelimiter !== null;
    let commentStart: number | null = null;

    if (initialState.isInsideComment) {
        return {
            code: ' '.repeat(line.length),
            isBlockdata: false,
            commentStart: null,
            comment: line,
            isContinuedComment: true,
            state: { ...createCodeScannerState(), isInsideComment: true },
        };
    }

    if (blockdataDelimiter) {
        const isClosingLine = line.trim() === blockdataDelimiter;

        return {
            code: ' '.repeat(line.length),
            isBlockdata: true,
            commentStart: null,
            comment: null,
            isContinuedComment: false,
            state: {
                ...createCodeScannerState(),
                blockdataDelimiter: isClosingLine ? null : blockdataDelimiter,
                isInsideComment: false,
            },
        };
    }

    for (let index = 0; index < line.length; index++) {
        const character = line[index];

        if (isBackslashEscaped) {
            isBackslashEscaped = false;
            code += ' ';
            continue;
        }

        if (isInsideInterpolation) {
            if (interpolationStringDelimiter) {
                const escapeLength = getUnifaceStringEscapeLength(
                    line,
                    index,
                    interpolationStringDelimiter
                );

                if (character === '\\') {
                    isBackslashEscaped = true;
                    code += ' ';
                } else if (escapeLength) {
                    code += ' '.repeat(escapeLength);
                    index += escapeLength - 1;
                } else {
                    if (character === interpolationStringDelimiter) {
                        interpolationStringDelimiter = null;
                    }
                    code += ' ';
                }
            } else if (expressionDepth && (character === '(' || character === ')')) {
                expressionDepth += character === '(' ? 1 : -1;
                isInsideInterpolation = expressionDepth > 0;
                code += isInsideInterpolation ? character : ' ';
            } else if (character === '%' && line[index + 1] === '%' && line[index + 2] === '%') {
                code += '   ';
                index += 2;
                isInsideInterpolation = false;
            } else if (interpolationMode && line.startsWith('%%', index)) {
                code = code.slice(0, Math.max(0, interpolationStart)).padEnd(index + 2);
                interpolationStart = index;
                index++;
            } else if (character === '"' || character === "'") {
                interpolationStringDelimiter = character;
                code += ' ';
            } else if (character === ';') {
                commentStart = index;
                code += ' '.repeat(line.length - code.length);
                break;
            } else {
                code += character;
            }
            continue;
        }

        if (stringDelimiter) {
            const escapeLength = getUnifaceStringEscapeLength(line, index, stringDelimiter);

            if (character === '\\') {
                isBackslashEscaped = true;
                code += ' ';
            } else if (escapeLength) {
                code += ' '.repeat(escapeLength);
                index += escapeLength - 1;
            } else if (
                !literalOnly && line.startsWith('%%', index) &&
                (line[index + 2] === '$' || (interpolationMode && /[A-Za-z_(]/.test(line[index + 2] ?? '')))
            ) {
                if (interpolationMode && line[index + 2] === '(') {
                    code += '   ';
                    index += 2;
                    expressionDepth = 1;
                    isInsideInterpolation = true;
                    interpolationStart = index - 2;
                    continue;
                }
                if (interpolationMode === 'logical') {
                    const rest = line.slice(index + 2);
                    const identifier =
                        /^(?:\$[1-9]\d?\b|\${0,2}[A-Za-z_]\w*(?:\.\w+)?)/.exec(rest)?.[0];
                    // A legacy expression can span operands up to its explicit terminator.
                    const legacy = /^[^"'%]*%%%/.test(rest);
                    // Calls with arguments still need the expression scanner for nested strings.
                    if (identifier && !legacy && rest[identifier.length] !== '(') {
                        code += '  ' + identifier;
                        index += identifier.length + 1;
                        continue;
                    }
                }
                interpolationStart = index;
                code += '  ';
                index += 1;
                isInsideInterpolation = true;
            } else {
                if (character === stringDelimiter) {
                    stringDelimiter = null;
                }
                code += ' ';
            }
            continue;
        }

        if (character === '"' || character === "'") {
            stringDelimiter = character;
            code += ' ';
        } else if (character === ';') {
            commentStart = index;
            code += ' '.repeat(line.length - code.length);
            break;
        } else {
            const blockdata = /^blockdata\s+([^\s])/i.exec(line.slice(index));
            const isWordStart = index === 0 || !/[A-Za-z0-9_]/.test(line[index - 1]);

            if (blockdata && isWordStart) {
                blockdataDelimiter = blockdata[1];
                isBlockdata = true;
                code += ' '.repeat(line.length - index);
                break;
            }

            code += character;
        }
    }

    if (interpolationMode === 'logical' && isInsideInterpolation && interpolationStart >= 0) {
        code = code.slice(0, interpolationStart).padEnd(code.length);
    }

    return {
        code,
        state: {
            stringDelimiter,
            isInsideInterpolation,
            interpolationStringDelimiter,
            blockdataDelimiter,
            isInsideComment: commentStart !== null,
        },
        isBlockdata,
        commentStart,
        comment: commentStart === null ? null : line.slice(commentStart + 1),
        isContinuedComment: false,
    };
}
