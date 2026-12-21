import type { DeclaredVariable } from './getVariablesFromBlock.use.case';

const typeAnnotationRegex = /^@type\s+(\w+)/i;

export function getTypeAnnotation(comment: string | null): string | undefined {
    return comment ? typeAnnotationRegex.exec(comment.trim())?.[1] : undefined;
}

export function withTypeAnnotation(
    variable: DeclaredVariable,
    typeAnnotation: string | undefined
): DeclaredVariable {
    return typeAnnotation ? { ...variable, typeAnnotation } : variable;
}
