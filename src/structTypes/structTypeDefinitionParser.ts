import { variableTypes } from '../regExpConstants';
import { ProcLinesScanner, ScannedProcLine, scanProcLines } from '../util/procCodeScanner';
import { StructType, StructTypeMember, StructTypeRegistry } from './structType';

const openingRegex = /^@type\s+(\w+)\s*\{\s*(?:;.*)?$/i;
const closingRegex = /^\}\s*(?:;.*)?$/;
const memberRegex = /^(\w+)((?:\?|\[\])*)\s+(\w+)\s*(?:;.*)?$/;
const typeAliases: Record<string, string> = { number: 'numeric' };

export class StructTypeDefinitionParser {
    constructor(private readonly scanLines: ProcLinesScanner = scanProcLines) {}

    execute(lines: readonly string[]): StructTypeRegistry {
        const registry = new StructTypeRegistry();
        let openType: StructType | undefined;

        this.scanLines(lines).forEach((scannedLine, line) => {
            if (isCodeLine(scannedLine)) {
                openType = undefined;
                return;
            }

            if (scannedLine.isContinuedComment) {
                return;
            }

            const text = scannedLine.comment?.trim() ?? '';
            const opening = openingRegex.exec(text);

            if (opening) {
                openType = isReservedTypeName(opening[1])
                    ? undefined
                    : { name: opening[1], members: [], line };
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
function isCodeLine({ code, isBlockdata }: ScannedProcLine): boolean {
    return isBlockdata || code.trim() !== '';
}

/** Primitive Uniface types and their aliases cannot be used as struct type names. */
function isReservedTypeName(name: string): boolean {
    const lowerCaseName = name.toLowerCase();
    return Object.hasOwn(typeAliases, lowerCaseName) || variableTypes.includes(lowerCaseName);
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
