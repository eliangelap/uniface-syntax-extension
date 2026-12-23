import { DeclaredVariable } from '../code/getVariablesFromBlock.use.case';
import { DeclaredParameter, ParameterDirection } from '../code/getParametersFromBlock.use.case';
import { getLogicalProcCodeLines, getPhysicalRange } from '../util/logicalProcCode';
import {
    getNativeDirection,
    getNativeStatement,
    NativeStatement,
} from '../code/statementDirections';
import { ProcCodeSanitizer } from '../undeclaredVariables/procCodeSanitizer';

export interface VariableRead {
    name: string;
    line: number;
    start: number;
    endLine?: number;
    endStart?: number;
}

export interface VariableUsageSummary {
    readVariables: Set<string>;
    initializedVariables: Set<string>;
    uninitializedReads: VariableRead[];
}

interface VariableAssignment {
    name: string;
    start: number;
}

interface InvocationEffect extends VariableAssignment {
    line: number;
    read: boolean;
    write: boolean;
    writeLine: number;
    writeStart: number;
}

interface InvocationConsumption {
    closed: boolean;
    nextOffset: number;
}

interface InvocationArgument {
    text: string;
    position?: { line: number; start: number };
}

interface PendingInvocation {
    native?: NativeStatement;
    directions?: readonly ParameterDirection[];
    arguments: InvocationArgument[];
    depth: number;
}

interface CallableBlock {
    lines: string[];
    parameters: readonly DeclaredParameter[];
}

export interface CallableSignatures {
    calls: ReadonlyMap<string, readonly ParameterDirection[]>;
    activations: ReadonlyMap<string, readonly ParameterDirection[]>;
}

const emptyCallableSignatures: CallableSignatures = {
    calls: new Map(),
    activations: new Map(),
};

export class VariableUsageAnalyzer {
    private readonly sanitizer = new ProcCodeSanitizer();

    public getUsedVariables(
        blockLines: string[],
        declaredVariables: DeclaredVariable[]
    ): Set<string> {
        return this.getUsageSummary(blockLines, declaredVariables).readVariables;
    }

    public getUsageSummary(
        blockLines: string[],
        declaredVariables: DeclaredVariable[],
        callableSignatures: CallableSignatures = emptyCallableSignatures
    ): VariableUsageSummary {
        const readVariables = new Set<string>();
        const initializedVariables = new Set<string>();
        const uninitializedReads: VariableRead[] = [];
        const declaredByName = new Map(
            declaredVariables.map((variable) => [variable.name.toLowerCase(), variable])
        );
        const logicalLines = getLogicalProcCodeLines(blockLines);
        const codeLines = logicalLines.map((line) => line.code);
        const { effects: invocationEffects, headerLengths } = this.getInvocationEffects(
            codeLines,
            declaredByName,
            callableSignatures
        );
        const invocationEffectsByPosition = new Map(
            invocationEffects.map((effect) => [`${effect.line}:${effect.start}`, effect])
        );
        const invocationWritesByLine = new Map<number, InvocationEffect[]>();
        for (const effect of invocationEffects) {
            if (effect.write) {
                const writes = invocationWritesByLine.get(effect.writeLine) ?? [];
                writes.push(effect);
                invocationWritesByLine.set(effect.writeLine, writes);
            }
        }
        const interpolatedVariables = this.sanitizer.getInterpolatedVariables(
            logicalLines.map((line) => line.text)
        );
        let isAfterVariablesBlock = false;

        for (let lineIndex = 0; lineIndex < logicalLines.length; lineIndex++) {
            const line = logicalLines[lineIndex].text;
            const trimmedLine = line.trim();

            if (!isAfterVariablesBlock) {
                if (/^endvariables\b(?:\s*;.*)?$/i.test(trimmedLine)) {
                    isAfterVariablesBlock = true;
                }
                continue;
            }

            const code = codeLines[lineIndex];
            const assignment = this.getAssignment(code, declaredByName);
            if (assignment?.isForCounter) {
                // The loop checks the counter even when its body never references it.
                readVariables.add(assignment.name);
            }
            // Consume a member selector as a unit so its name cannot match a local.
            const tokenRegex = /->\s*[A-Za-z_]\w*|\b[A-Za-z_]\w*\b/g;
            tokenRegex.lastIndex = headerLengths.get(lineIndex) ?? 0;
            let token: RegExpExecArray | null;
            const readEvents: VariableRead[] = [];
            while ((token = tokenRegex.exec(code)) !== null) {
                const declaredName = declaredByName.get(token[0].toLowerCase())?.name;
                const tokenStart = token.index;
                const invocationEffect = invocationEffectsByPosition.get(
                    `${lineIndex}:${tokenStart}`
                );
                if (
                    declaredName &&
                    tokenStart !== assignment?.start &&
                    invocationEffect?.read !== false
                ) {
                    readEvents.push({ name: declaredName, line: lineIndex, start: tokenStart });
                }
            }

            for (const variable of interpolatedVariables[lineIndex]) {
                const declaredName = declaredByName.get(variable.name.toLowerCase())?.name;
                if (declaredName) {
                    readEvents.push({ name: declaredName, line: lineIndex, start: variable.start });
                }
            }

            readEvents.sort((first, second) => first.start - second.start);
            const invocationWrites = invocationWritesByLine.get(lineIndex) ?? [];
            let nextInvocationWrite = 0;
            for (const event of readEvents) {
                while (
                    invocationWrites[nextInvocationWrite] &&
                    invocationWrites[nextInvocationWrite].writeStart < event.start
                ) {
                    initializedVariables.add(invocationWrites[nextInvocationWrite].name);
                    nextInvocationWrite++;
                }

                this.addRead(
                    event.name,
                    event.line,
                    event.start,
                    initializedVariables,
                    readVariables,
                    uninitializedReads
                );
            }

            if (assignment) {
                initializedVariables.add(assignment.name);
            }

            while (nextInvocationWrite < invocationWrites.length) {
                initializedVariables.add(invocationWrites[nextInvocationWrite].name);
                nextInvocationWrite++;
            }
        }

        const physicalReads = uninitializedReads.flatMap((read) => {
            const range = getPhysicalRange(
                logicalLines[read.line],
                read.start,
                read.start + read.name.length
            );
            if (!range) {
                return [];
            }
            const { start, end } = range;
            if (start.line === end.line) {
                return [{ name: read.name, ...start }];
            }
            return [{ name: read.name, ...start, endLine: end.line, endStart: end.start }];
        });
        return { readVariables, initializedVariables, uninitializedReads: physicalReads };
    }

    public getCallableSignatures(blocks: readonly CallableBlock[]): CallableSignatures {
        const calls = new Map<string, ParameterDirection[][]>();
        const activations = new Map<string, ParameterDirection[][]>();

        for (const block of blocks) {
            const module = /^\s*(entry|operation)\s+([A-Za-z_]\w*)\b/i.exec(block.lines[0] ?? '');
            if (!module) {
                continue;
            }

            const signatures = module[1].toLowerCase() === 'entry' ? calls : activations;
            const name = module[2].toLowerCase();
            const candidates = signatures.get(name) ?? [];
            candidates.push(block.parameters.map((parameter) => parameter.direction));
            signatures.set(name, candidates);
        }

        return {
            calls: this.getUniqueSignatures(calls),
            activations: this.getUniqueSignatures(activations),
        };
    }

    private getUniqueSignatures(
        candidates: ReadonlyMap<string, ParameterDirection[][]>
    ): ReadonlyMap<string, readonly ParameterDirection[]> {
        return new Map(
            [...candidates]
                .filter(([, signatures]) => signatures.length === 1)
                .map(([name, signatures]) => [name, signatures[0]])
        );
    }

    private getInvocationEffects(
        blockLines: string[],
        declaredByName: ReadonlyMap<string, DeclaredVariable>,
        callableSignatures: CallableSignatures
    ): { effects: InvocationEffect[]; headerLengths: Map<number, number> } {
        const headerLengths = new Map<number, number>();
        const effects: InvocationEffect[] = [];
        let invocation: PendingInvocation | undefined;

        for (let line = 0; line < blockLines.length; line++) {
            const code = blockLines[line];
            if (
                !invocation &&
                this.collectNativeEffects(code, line, declaredByName, effects, headerLengths)
            ) {
                continue;
            }
            let offset = 0;

            while (offset < code.length) {
                if (invocation) {
                    const consumption = this.consumeInvocationCode(code, line, offset, invocation);
                    offset = consumption.nextOffset;
                    if (consumption.closed) {
                        this.addInvocationEffects(
                            invocation,
                            line,
                            offset - 1,
                            declaredByName,
                            effects
                        );
                        invocation = undefined;
                        continue;
                    }

                    break;
                }

                const start = this.getInvocationStart(code, offset);
                if (!start) {
                    break;
                }
                const key = start.library ? start.library + '::' + start.name : start.name;
                const signatures =
                    start.kind === 'call'
                        ? callableSignatures.calls
                        : callableSignatures.activations;
                invocation = {
                    directions: start.kind === 'external' ? undefined : signatures.get(key.toLowerCase()),
                    arguments: [{ text: '' }],
                    depth: 0,
                };
                offset = start.argumentsStart;
            }
        }

        return { effects, headerLengths };
    }

    private collectNativeEffects(
        code: string,
        line: number,
        declaredByName: ReadonlyMap<string, DeclaredVariable>,
        effects: InvocationEffect[],
        headerLengths: Map<number, number>
    ): boolean {
        const native = getNativeStatement(code);
        if (!native) {
            return false;
        }

        const pending: PendingInvocation = { native, arguments: [{ text: '' }], depth: 0 };
        headerLengths.set(line, native.headEnd);
        this.consumeInvocationCode(code.slice(0, native.end), line, native.start, pending);
        this.addInvocationEffects(pending, line, code.length, declaredByName, effects);
        return true;
    }

    private getInvocationStart(
        code: string,
        searchFrom: number
    ):
        | {
              kind: 'call' | 'activate' | 'external';
              name: string;
              library?: string;
              argumentsStart: number;
          }
        | undefined {
        const codeToSearch = code.slice(searchFrom);
        const call = /\bcall\s+(?:([A-Za-z_]\w*)::)?([A-Za-z_]\w*)\s*\(/i.exec(codeToSearch);
        const activate = /\bactivate(?:\s*\/[A-Za-z_]\w*)*\s+(.*?)\.\s*([A-Za-z_]\w*)\s*\(/i.exec(
            codeToSearch
        );
        const candidates: Array<{
            kind: 'call' | 'activate' | 'external';
            match: RegExpExecArray;
            name: string;
            library?: string;
        }> = [];
        if (call) {
            candidates.push({ kind: 'call', match: call, library: call[1], name: call[2] });
        }
        if (activate) {
            const local = activate[1].trim().toLowerCase() === '$instancename';
            candidates.push({
                kind: local ? 'activate' : 'external',
                match: activate,
                name: activate[2],
            });
        }

        const match = candidates.sort((first, second) => first.match.index - second.match.index)[0];
        if (!match) {
            return undefined;
        }

        return {
            kind: match.kind,
            name: match.name,
            library: match.library,
            argumentsStart: searchFrom + match.match.index + match.match[0].lastIndexOf('(') + 1,
        };
    }

    private consumeInvocationCode(
        code: string,
        line: number,
        start: number,
        invocation: PendingInvocation
    ): InvocationConsumption {
        for (let index = start; index < code.length; index++) {
            if (code[index] === '%' && code[index + 1] === '\\') {
                index++;
                continue;
            }

            const argument = invocation.arguments[invocation.arguments.length - 1];
            if ('([{'.includes(code[index])) {
                invocation.depth++;
            } else if (code[index] === ')' && invocation.depth === 0) {
                return { closed: true, nextOffset: index + 1 };
            } else if (')]}'.includes(code[index])) {
                invocation.depth--;
            } else if (code[index] === ',' && invocation.depth === 0) {
                invocation.arguments.push({ text: '' });
                continue;
            }

            argument.text += code[index];
            if (!argument.position && !/\s/.test(code[index])) {
                argument.position = { line, start: index };
            }
        }

        return { closed: false, nextOffset: code.length };
    }

    private addInvocationEffects(
        invocation: PendingInvocation,
        writeLine: number,
        writeStart: number,
        declaredByName: ReadonlyMap<string, DeclaredVariable>,
        effects: InvocationEffect[]
    ): void {
        for (const [index, argument] of invocation.arguments.entries()) {
            const nameMatch = /^\s*([A-Za-z_]\w*)\s*$/.exec(argument.text);
            if (!nameMatch) {
                continue;
            }

            const variable = declaredByName.get(nameMatch[1].toLowerCase());
            const position = argument.position;
            if (!variable || !position) {
                continue;
            }

            const direction = invocation.native
                ? getNativeDirection(
                      invocation.native.signature,
                      index,
                      invocation.arguments.length,
                      variable.dataType
                  )
                : invocation.directions?.[index];
            effects.push({
                name: variable.name,
                start: position.start,
                line: position.line,
                read: direction !== 'out' && direction !== 'field',
                write: direction === 'out' || direction === 'inout',
                writeLine,
                writeStart,
            });
        }
    }

    private getAssignment(
        code: string,
        declaredByName: ReadonlyMap<string, DeclaredVariable>
    ): (VariableAssignment & { isForCounter: boolean }) | undefined {
        const assignment = /^\s*(for\s+)?([A-Za-z_]\w*)\s*=/i.exec(code);
        if (!assignment) {
            return undefined;
        }

        const name = declaredByName.get(assignment[2].toLowerCase())?.name;
        if (!name) {
            return undefined;
        }

        return {
            name,
            start: assignment[0].lastIndexOf(assignment[2]),
            isForCounter: Boolean(assignment[1]),
        };
    }

    private addRead(
        name: string,
        line: number,
        start: number,
        initializedVariables: ReadonlySet<string>,
        readVariables: Set<string>,
        uninitializedReads: VariableRead[]
    ): void {
        readVariables.add(name);
        if (
            !initializedVariables.has(name) &&
            !uninitializedReads.some((usage) => usage.name === name)
        ) {
            uninitializedReads.push({ name, line, start });
        }
    }
}
