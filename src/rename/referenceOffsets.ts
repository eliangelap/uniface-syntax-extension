import { GetStatementList } from '../code/getStatementList.use.case';
import { variableTypes } from '../regExpConstants';
import type { DeclaredVariable } from '../code/getVariablesFromBlock.use.case';
import { getNativeStatement } from '../code/statementDirections';
import type { StatementContextAnalyzer } from '../undeclaredVariables/statementContextAnalyzer';

export const statements = new Set(
    new GetStatementList().execute().map(({ name }) => name.toLowerCase())
);
export const reserved = new Set([
    ...statements,
    ...variableTypes,
    'function',
    'in',
    'out',
    'inout',
    'true',
    'false',
    'null',
]);

function excludeFieldArguments(code: string) {
    const native = getNativeStatement(code);
    if (!native?.signature.directions.includes('field')) {
        return code;
    }
    let depth = 0;
    let argument = 0;
    let start = native.start;
    let masked = code.slice(0, start);
    for (let i = start; i <= code.length; i++) {
        if (code[i] === '(' || code[i] === '[') {
            depth++;
        } else if (code[i] === ')' || code[i] === ']') {
            depth--;
        }
        if ((depth === 0 && code[i] === ',') || i === code.length) {
            const value = code.slice(start, i);
            masked +=
                native.signature.directions[argument] === 'field'
                    ? ' '.repeat(value.length)
                    : value;
            masked += code[i] ?? '';
            start = i + 1;
            argument++;
        }
    }
    return masked;
}

export function referenceOffsets(
    line: string,
    context: StatementContextAnalyzer,
    symbols: DeclaredVariable[],
    text: string
) {
    if (/^\s*#/.test(line)) {
        return [];
    }
    const roots = line.replace(/->\s*\w+/g, (member, offset: number) =>
        /["']/.test(text.slice(offset, offset + member.length)) ? member : '#'.repeat(member.length)
    );
    // Uniface gives single-letter extraction formats precedence over local names.
    // Struct collection subscripts are ordinary expressions.
    const source = roots.replace(
        /(\$?\w+(?:\s*\.\s*\w+)?|\))(\s*\[\s*)([IFRYMDHNSTAWX])(?=\s*[:,\]])/gi,
        (match, receiver: string, prefix: string) => {
            const struct = symbols.some(
                s => s.name.toLowerCase() === receiver.toLowerCase() && s.dataType.toLowerCase() === 'struct'
            );
            return struct ? match : receiver + prefix + ' ';
        }
    );
    const masked = excludeFieldArguments(source)
        .replace(/\bgoto\s+\w+\b/gi, (label) => ' '.repeat(label.length))
        .replace(
            /^(\s*activate(?:\s*\/[A-Za-z_]\w*)*\s+\w+)(\s*\.\s*\w+)/i,
            (_, receiver: string, operation: string) => receiver + '.'.repeat(operation.length)
        )
        .replace(/<[A-Za-z_]\w*>/g, (constant) => ' '.repeat(constant.length))
        .replace(/\b\w+\s*\.\s*\w+(?:\/init)?\b/gi, (field) => ' '.repeat(field.length));
    const { code, ignoredTokenStarts } = context.analyze(masked);
    return Array.from(code.matchAll(/\b[A-Za-z_]\w*\b/g)).filter(
        ({ index, 0: name }) =>
            code[index - 1] !== '$' &&
            code[index - 1] !== '.' &&
            !ignoredTokenStarts.has(index) &&
            !/^\s*\(/.test(code.slice(index + name.length))
    );
}
