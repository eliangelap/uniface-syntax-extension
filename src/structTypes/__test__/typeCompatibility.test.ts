import * as assert from 'node:assert';
import type { OperandType } from '../operandTypeResolver';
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
});

suite('formatOperandType', () => {
    test('should format a primitive by its name', () => {
        assert.strictEqual(formatOperandType(primitive('numeric')), 'numeric');
    });

    test('should format a struct by its type name', () => {
        assert.strictEqual(formatOperandType(struct('TTeste')), 'TTeste');
    });
});
