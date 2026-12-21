import * as assert from 'node:assert';
import { resolveOperandType, type OperandType } from '../operandTypeResolver';
import { StructTypeRegistry } from '../structType';
import { areTypesCompatible, formatOperandType } from '../typeCompatibility';

const primitive = (name: string): OperandType => ({ kind: 'primitive', name });
const struct = (typeName: string): OperandType => ({ kind: 'struct', typeName });

suite('areTypesCompatible', () => {
    test('should accept equal primitive types', () => {
        assert.strictEqual(areTypesCompatible(primitive('string'), primitive('string')), true);
    });

    test('should accept numeric and float in both directions', () => {
        assert.strictEqual(areTypesCompatible(primitive('numeric'), primitive('float')), true);
        assert.strictEqual(areTypesCompatible(primitive('float'), primitive('numeric')), true);
    });

    test('should reject different primitive types', () => {
        assert.strictEqual(areTypesCompatible(primitive('numeric'), primitive('string')), false);
        assert.strictEqual(areTypesCompatible(primitive('date'), primitive('datetime')), false);
    });

    test('should accept structs of the same type ignoring case', () => {
        assert.strictEqual(areTypesCompatible(struct('TTeste'), struct('tteste')), true);
    });

    test('should reject structs of different types', () => {
        assert.strictEqual(areTypesCompatible(struct('TTeste'), struct('TTeste2')), false);
    });

    test('should reject mixing struct and primitive in any order', () => {
        assert.strictEqual(areTypesCompatible(struct('TTeste'), primitive('string')), false);
        assert.strictEqual(areTypesCompatible(primitive('string'), struct('TTeste')), false);
    });

    test('should reject assigning a string member to a numeric member of another struct', () => {
        const registry = new StructTypeRegistry();
        const nome = (dataType: string) => ({ name: 'nome', dataType, isOptional: false, isArray: false, line: 0 });
        registry.add({ name: 'TTeste', members: [nome('string')], line: 0 });
        registry.add({ name: 'TTeste2', members: [nome('numeric')], line: 0 });
        const variables = [
            { name: 'p_stc_pessoa', dataType: 'struct', line: 0, typeAnnotation: 'TTeste' },
            { name: 'v_stc_pessoa', dataType: 'struct', line: 1, typeAnnotation: 'TTeste2' },
        ];
        const target = resolveOperandType('v_stc_pessoa->nome', variables, registry);
        const source = resolveOperandType('p_stc_pessoa->nome', variables, registry);
        assert.ok(target && source);
        assert.strictEqual(areTypesCompatible(target, source), false);
    });
});

suite('formatOperandType', () => {
    test('should format a primitive by its name', () => {
        assert.strictEqual(formatOperandType(primitive('numeric')), 'numeric');
    });

    test('should format a struct by its type name', () => {
        assert.strictEqual(formatOperandType(struct('TTeste')), 'TTeste');
    });
});
