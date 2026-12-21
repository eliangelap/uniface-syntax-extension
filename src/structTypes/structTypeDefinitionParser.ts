import { variableTypes } from '../regExpConstants';
import {
    createCodeScannerState,
    getCodeOutsideStringsAndComments,
    getCommentOutsideStringsLines,
    getNextCodeScannerState,
} from '../util/procCodeScanner';
import { StructType, StructTypeMember, StructTypeRegistry } from './structType';

const openingRegex = /^@type\s+(\w+)\s*\{\s*(?:;.*)?$/i;
const closingRegex = /^\}\s*(?:;.*)?$/;
const memberRegex = /^(\w+)((?:\?|\[\])*)\s+(\w+)\s*(?:;.*)?$/;
const typeAliases: Record<string, string> = { number: 'numeric' };

export class StructTypeDefinitionParser {
    execute(lines: readonly string[]): StructTypeRegistry {
        const registry = new StructTypeRegistry();
        const codeLineFlags = getCodeLineFlags(lines);
        const comments = getCommentOutsideStringsLines(lines);
        let openType: StructType | undefined;

        comments.forEach((comment, line) => {
            if (codeLineFlags[line]) {
                openType = undefined;
                return;
            }

            const text = comment?.trim() ?? '';
            const opening = openingRegex.exec(text);

            if (opening) {
                openType = { name: opening[1], members: [], line };
            } else if (openType && closingRegex.test(text)) {
                registry.add(openType);
                openType = undefined;
            } else if (openType) {
                const member = parseMember(text, line);
                if (member && !hasMember(openType, member.name)) {
                    openType.members.push(member);
                }
            }
        });

        return registry;
    }
}

/** A line counts as code when it has code outside comments or belongs to a blockdata. */
function getCodeLineFlags(lines: readonly string[]): boolean[] {
    let state = createCodeScannerState();

    return lines.map((line) => {
        const result = getCodeOutsideStringsAndComments(line, state);
        state = getNextCodeScannerState(line, result.state);
        return result.isBlockdata || result.code.trim() !== '';
    });
}

function hasMember(type: StructType, name: string): boolean {
    const lowerCaseName = name.toLowerCase();
    return type.members.some((member) => member.name.toLowerCase() === lowerCaseName);
}

function parseMember(text: string, line: number): StructTypeMember | undefined {
    const match = memberRegex.exec(text);
    if (!match) {
        return undefined;
    }

    const [, dataType, modifiers, name] = match;
    return {
        name,
        dataType: normalizeDataType(dataType),
        isOptional: modifiers.includes('?'),
        isArray: modifiers.includes('[]'),
        line,
    };
}

function normalizeDataType(dataType: string): string {
    const lowerCase = dataType.toLowerCase();
    const resolved = typeAliases[lowerCase] ?? lowerCase;
    return variableTypes.includes(resolved) ? resolved : dataType;
}
