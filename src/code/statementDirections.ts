import type { ParameterDirection } from './getParametersFromBlock.use.case';

type Direction = ParameterDirection | 'handle' | 'field';

interface Signature {
    modifiers?: RegExp;
    directions: readonly Direction[];
    syntax?: 'forlist' | 'selectdb' | 'optionalParentheses';
    singleArgument?: Direction;
}

const loadFile: Signature = {
    modifiers: /^\/(text|raw|image|web)$/,
    directions: ['in', 'out', 'in'],
};
const transform: Signature = { directions: ['in', 'out'] };
const item = /^\/id(\/case)?$/;

// Rocket Uniface Library 10.4. Keys follow the statement catalog. Optional trailing
// arguments have no effect when absent. "field" is not a local variable binding.
const signatures = new Map<string, Signature>([
    ['jsontostruct', { directions: ['out', 'in'] }],
    ['structtojson', { modifiers: /^(\/bmp|\/whitespace)+$/, directions: ['out', 'in'] }],
    [
        'componenttostruct',
        { modifiers: /^(\/mod|\/one|\/reconnecttags|\/firetriggers)+$/, directions: ['out', 'in'] },
    ],
    [
        'xmltostruct',
        {
            modifiers: /^(\/full|\/whitespace|\/validate|\/schema)+$/,
            directions: ['out', 'in', 'in'],
        },
    ],
    [
        'structtoxml',
        {
            modifiers: /^\/schema(\/validate|\/cs|\/location)*$/,
            directions: ['out', 'in', 'in', 'in'],
        },
    ],
    [
        'xmlsave',
        {
            modifiers: /^(\/mod|\/one|\/dtd|\/ref|\/incldefmap|\/root)+$/,
            directions: ['out', 'in', 'in'],
        },
    ],
    ['fileload', loadFile],
    ['lfileload', loadFile],
    ['stripattributes', transform],
    ['lowercase', transform],
    ['uppercase', transform],
    ['getitem', { modifiers: item, directions: ['out', 'in', 'in'] }],
    ['putitem', { modifiers: item, directions: ['inout', 'in', 'in'] }],
    ['delitem', { modifiers: item, directions: ['inout', 'in'] }],
    [
        'getlistitems',
        {
            modifiers: /^\/id(\/(component|global|field|local))?$/,
            directions: ['in', 'field', 'field'],
        },
    ],
    ['getlistitems/occ', { modifiers: /^\/init$/, directions: ['in', 'in'] }],
    ['putlistitems', { modifiers: /^\/occ(\/modonly)?$/, directions: ['out', 'in'] }],
    [
        'putlistitems/id',
        {
            modifiers: /^\/(component|global|field)$/,
            directions: ['out', 'in', 'in'],
            singleArgument: 'inout',
        },
    ],
    ['sort/list', { syntax: 'optionalParentheses', directions: ['inout', 'in'] }],
    [
        'newinstance',
        { modifiers: /^(\/sync|\/async|\/attached)+$/, directions: ['in', 'handle', 'in'] },
    ],
    ['forlist', { syntax: 'forlist', directions: ['out', 'out'] }],
    ['forlist/id', { syntax: 'forlist', directions: ['out', 'out', 'out'] }],
    ['selectdb', { syntax: 'selectdb', directions: ['out'] }],
]);

export interface NativeStatement {
    signature: Signature;
    headEnd: number;
    start: number;
    end: number;
}

// The scanner has already masked strings and comments without shifting offsets.
export function getNativeStatement(code: string): NativeStatement | undefined {
    const head = /^\s*(?:\w+\s*:\s*)?(\w+)((?:\s*\/\w+)*)(?=\s|\(|$)/.exec(code);
    if (!head) {
        return undefined;
    }
    const name = head[1].toLowerCase();
    let modifiers = head[2].replace(/\s/g, '').toLowerCase();
    const variant = /^\/\w+/.exec(modifiers)?.[0];
    const specific = variant && signatures.get(name + variant);
    const signature = specific || signatures.get(name);
    if (specific) {
        modifiers = modifiers.slice(variant.length);
    }
    if (!signature || (modifiers && !signature.modifiers?.test(modifiers))) {
        return undefined;
    }

    let start = head[0].length;
    let end = code.length;
    if (signature.syntax === 'forlist') {
        const separator = /\s+in\s/i.exec(code.slice(start));
        if (!separator) {
            return undefined;
        }
        end = start + separator.index;
    }
    if (signature.syntax === 'selectdb') {
        const to = /\bto\b\s*/i.exec(code.slice(start));
        if (!to) {
            return undefined;
        }
        start += to.index + to[0].length;
    }
    if (signature.syntax === 'selectdb' || signature.syntax === 'optionalParentheses') {
        const open = /^\s*\(/.exec(code.slice(start));
        const close = /\)\s*$/.exec(code);
        if (open && close) {
            start += open[0].length;
            end = close.index;
        }
    }
    return { signature, headEnd: head[0].length, start, end };
}

export function getNativeDirection(
    signature: Signature,
    index: number,
    count: number,
    dataType: string
): Direction | undefined {
    if (signature.syntax === 'selectdb') {
        return 'out';
    }
    if (count === 1 && signature.singleArgument) {
        return signature.singleArgument;
    }
    const direction = signature.directions[index];
    return direction === 'handle'
        ? dataType.toLowerCase() === 'handle'
            ? 'out'
            : 'in'
        : direction;
}
