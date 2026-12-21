import type { DeclaredVariable } from '../code/getVariablesFromBlock.use.case';
import { getMember, type StructType, type StructTypeMember, type StructTypeRegistry } from './structType';

export interface MemberPath {
    variableName: string;
    memberNames: string[];
}

export interface MemberAccessPath extends MemberPath {
    partialMember: string;
}

const VARIABLE = String.raw`\$?\w+\$?`;
const OPTIONAL_INDEX = String.raw`(?:\s*\{[^{}]*\})?`;
const ARROW = String.raw`\s*->\s*`;
const MEMBER_SEGMENT = `${ARROW}\\w+${OPTIONAL_INDEX}`;

const ACCESS_BEFORE_CURSOR = new RegExp(
    `(?<![\\w$])(${VARIABLE})${OPTIONAL_INDEX}((?:${MEMBER_SEGMENT})*)${ARROW}(\\w*)$`,
);

const INDEX = /\{[^{}]*\}/g;

function extractMemberNames(segments: string): string[] {
    const segmentsWithoutIndexes = segments.replace(INDEX, '');
    return [...segmentsWithoutIndexes.matchAll(/->\s*(\w+)/g)].map((match) => match[1]);
}

/**
 * Parses the member access path (`vStc->a{1}->b->par`) ending at the cursor.
 * The caller must pass only the current line's text before the cursor: the
 * pattern is anchored at the end and its cost grows with the number of `->`.
 */
export function parseMemberAccessBeforeCursor(textBeforeCursor: string): MemberAccessPath | null {
    const match = ACCESS_BEFORE_CURSOR.exec(textBeforeCursor);
    if (!match) {
        return null;
    }
    return {
        variableName: match[1],
        memberNames: extractMemberNames(match[2]),
        partialMember: match[3],
    };
}

const WHOLE_PATH = new RegExp(`^(${VARIABLE})${OPTIONAL_INDEX}((?:${MEMBER_SEGMENT})*)$`);

/** Parses a whole operand as a variable or member path (`vStc{1}->a{2}->b`). */
export function parseMemberPath(text: string): MemberPath | null {
    const match = WHOLE_PATH.exec(text.trim());
    if (!match) {
        return null;
    }
    return { variableName: match[1], memberNames: extractMemberNames(match[2]) };
}

const WORD_CHAR = /[\w$]/;
const PRECEDED_BY_ARROW = /->\s*$/;
const FOLLOWED_BY_ARROW = new RegExp(`^${OPTIONAL_INDEX}${ARROW}`);
const WHOLE_VARIABLE = new RegExp(`^${VARIABLE}$`);

function findWordRange(lineText: string, character: number): { start: number; end: number } | null {
    let start = character;
    while (start > 0 && WORD_CHAR.test(lineText[start - 1])) {
        start--;
    }
    let end = character;
    while (end < lineText.length && WORD_CHAR.test(lineText[end])) {
        end++;
    }
    return start === end ? null : { start, end };
}

/**
 * Returns the member access path up to (and including) the word at `character`.
 * The caller must pass only the line's text: the cost grows with the number of `->`.
 */
export function parseMemberAccessAt(lineText: string, character: number): MemberPath | null {
    const range = findWordRange(lineText, character);
    if (!range) {
        return null;
    }
    const textBeforeWord = lineText.slice(0, range.start);
    if (PRECEDED_BY_ARROW.test(textBeforeWord)) {
        const access = parseMemberAccessBeforeCursor(lineText.slice(0, range.end));
        if (!access) {
            return null;
        }
        return {
            variableName: access.variableName,
            memberNames: [...access.memberNames, access.partialMember],
        };
    }
    const word = lineText.slice(range.start, range.end);
    if (!WHOLE_VARIABLE.test(word) || !FOLLOWED_BY_ARROW.test(lineText.slice(range.end))) {
        return null;
    }
    return { variableName: word, memberNames: [] };
}

export function resolveVariableStructType(
    variableName: string,
    variables: DeclaredVariable[],
    registry: StructTypeRegistry,
): StructType | undefined {
    const declared = findDeclaredVariable(variableName, variables);
    if (declared?.dataType.toLowerCase() !== 'struct' || !declared.typeAnnotation) {
        return undefined;
    }
    return registry.get(declared.typeAnnotation);
}

export function resolveMemberPathType(
    rootType: StructType,
    memberNames: string[],
    registry: StructTypeRegistry,
): StructType | undefined {
    let current: StructType | undefined = rootType;
    for (const memberName of memberNames) {
        if (!current) {
            return undefined;
        }
        const next = getMember(current, memberName);
        current = next ? registry.get(next.dataType) : undefined;
    }
    return current;
}

export function resolveStructType(
    variableName: string,
    memberNames: string[],
    variables: DeclaredVariable[],
    registry: StructTypeRegistry,
): StructType | undefined {
    const rootType = resolveVariableStructType(variableName, variables, registry);
    return rootType ? resolveMemberPathType(rootType, memberNames, registry) : undefined;
}

export function resolveMember(
    variableName: string,
    memberNames: string[],
    variables: DeclaredVariable[],
    registry: StructTypeRegistry,
): StructTypeMember | undefined {
    if (memberNames.length === 0) {
        return undefined;
    }
    const ownerType = resolveStructType(variableName, memberNames.slice(0, -1), variables, registry);
    return ownerType ? getMember(ownerType, memberNames[memberNames.length - 1]) : undefined;
}


/** Reads the word at `character` as a variable unless it is a member name (`x->word`). */
export function parseVariableAt(lineText: string, character: number): MemberPath | null {
    const range = findWordRange(lineText, character);
    if (!range || PRECEDED_BY_ARROW.test(lineText.slice(0, range.start))) {
        return null;
    }
    return { variableName: lineText.slice(range.start, range.end), memberNames: [] };
}

export function findDeclaredVariable(
    variableName: string,
    variables: DeclaredVariable[],
): DeclaredVariable | undefined {
    const lowerCaseName = variableName.toLowerCase();
    return variables.find((item) => item.name.toLowerCase() === lowerCaseName);
}
