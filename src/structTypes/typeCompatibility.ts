import type { OperandType } from './operandTypeResolver';

const NUMBER_TYPES = new Set(['numeric', 'float']);

function arePrimitivesCompatible(target: string, source: string): boolean {
    return target === source || (NUMBER_TYPES.has(target) && NUMBER_TYPES.has(source));
}

export function areTypesCompatible(target: OperandType, source: OperandType): boolean {
    if (target.kind === 'primitive' && source.kind === 'primitive') {
        return arePrimitivesCompatible(target.name, source.name);
    }
    if (target.kind === 'struct' && source.kind === 'struct') {
        return target.typeName.toLowerCase() === source.typeName.toLowerCase();
    }
    return false;
}

export function formatOperandType(type: OperandType): string {
    return type.kind === 'primitive' ? type.name : type.typeName;
}
