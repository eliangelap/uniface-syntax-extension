export interface LabelToken {
    name: string;
    start: number;
}

export function getLabelDeclaration(code: string): LabelToken | undefined {
    const match = /^\s*([A-Za-z_]\w*)\s*:/i.exec(code);
    return match ? { name: match[1], start: match[0].indexOf(match[1]) } : undefined;
}

export function getGotoTarget(code: string): LabelToken | undefined {
    const match = /^\s*goto\s+([A-Za-z_]\w*)\b/i.exec(code);
    return match ? { name: match[1], start: match[0].length - match[1].length } : undefined;
}
