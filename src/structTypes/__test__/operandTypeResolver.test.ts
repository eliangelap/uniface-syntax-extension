import * as assert from 'node:assert';
import type { DeclaredVariable } from '../../code/getVariablesFromBlock.use.case';
import { StructTypeRegistry, type StructTypeMember } from '../structType';
import { resolveOperandType } from '../operandTypeResolver';

function member(name: string, dataType: string): StructTypeMember {
    return { name, dataType, isOptional: false, isArray: false, line: 0 };
}

function variable(name: string, dataType: string, typeAnnotation?: string): DeclaredVariable {
    return { name, dataType, line: 0, typeAnnotation };
}

function buildRegistry(): StructTypeRegistry {
    const registry = new StructTypeRegistry();
    registry.add({ name: 'TTeste', members: [member('nome', 'string')], line: 0 });
    registry.add({ name: 'TTeste2', members: [member('nome', 'numeric')], line: 0 });
    registry.add({
        name: 'TPessoa',
        members: [
            member('telefones', 'TTelefone'),
            member('extra', 'any'),
            member('ghost', 'TInexistente'),
        ],
        line: 0,
    });
    registry.add({ name: 'TTelefone', members: [member('numero', 'float')], line: 0 });
    registry.add({
        name: 'TCaseMembers',
        members: [member('Id', 'numeric'), member('id', 'string')],
        line: 0,
    });
    return registry;
}

const variables: DeclaredVariable[] = [
    variable('vNome', 'String'),
    variable('$vTotal$', 'numeric'),
    variable('vQualquer', 'any'),
    variable('p_stc_pessoa', 'struct', 'TTeste'),
    variable('v_stc_pessoa', 'struct', 'TTeste2'),
    variable('vPessoa', 'struct', 'TPessoa'),
    variable('vSemTipo', 'struct'),
    variable('vTipoInexistente', 'struct', 'TNaoExiste'),
    variable('vCase', 'struct', 'TCaseMembers'),
];

suite('resolveOperandType', () => {
    const registry = buildRegistry();

    suite('plain variables', () => {
        test('should resolve a primitive variable to its lower-case data type', () => {
            assert.deepStrictEqual(resolveOperandType(' vNome ', variables, registry), {
                kind: 'primitive',
                name: 'string',
            });
        });

        test('should resolve a dollar-delimited variable case-insensitively', () => {
            assert.deepStrictEqual(resolveOperandType('$VTOTAL$', variables, registry), {
                kind: 'primitive',
                name: 'numeric',
            });
        });

        test('should treat an any variable as unknown', () => {
            assert.strictEqual(resolveOperandType('vQualquer', variables, registry), undefined);
        });

        test('should resolve an annotated struct variable to its registered type name', () => {
            assert.deepStrictEqual(resolveOperandType('p_stc_pessoa', variables, registry), {
                kind: 'struct',
                typeName: 'TTeste',
            });
        });

        test('should treat a struct without annotation as unknown', () => {
            assert.strictEqual(resolveOperandType('vSemTipo', variables, registry), undefined);
        });

        test('should treat a struct annotated with an unregistered type as unknown', () => {
            assert.strictEqual(
                resolveOperandType('vTipoInexistente', variables, registry),
                undefined
            );
        });

        test('should treat an undeclared variable as unknown', () => {
            assert.strictEqual(resolveOperandType('vNaoDeclarada', variables, registry), undefined);
        });
    });

    suite('non-path operands', () => {
        for (const operand of [
            '"texto"',
            '10',
            'vNome + vNome',
            '$func(vNome)',
            '$newstruct',
            '',
        ]) {
            test(`should treat ${JSON.stringify(operand)} as unknown`, () => {
                assert.strictEqual(resolveOperandType(operand, variables, registry), undefined);
            });
        }
    });

    suite('member paths', () => {
        test('should resolve members with the same name to the type of each struct', () => {
            assert.deepStrictEqual(resolveOperandType('v_stc_pessoa->nome', variables, registry), {
                kind: 'primitive',
                name: 'numeric',
            });
            assert.deepStrictEqual(
                resolveOperandType('p_stc_pessoa -> nome', variables, registry),
                {
                    kind: 'primitive',
                    name: 'string',
                }
            );
        });

        test('should resolve an indexed path to the final primitive member', () => {
            assert.deepStrictEqual(
                resolveOperandType('vPessoa->telefones{vIdx + 1}->numero', variables, registry),
                {
                    kind: 'primitive',
                    name: 'float',
                }
            );
        });

        test('should resolve a member of a registered struct type', () => {
            assert.deepStrictEqual(
                resolveOperandType('vPessoa->telefones{1}', variables, registry),
                {
                    kind: 'struct',
                    typeName: 'TTelefone',
                }
            );
        });

        test('should treat an any member as unknown', () => {
            assert.strictEqual(
                resolveOperandType('vPessoa->extra', variables, registry),
                undefined
            );
        });

        test('should treat a missing member as unknown', () => {
            assert.strictEqual(
                resolveOperandType('vPessoa->naoExiste', variables, registry),
                undefined
            );
        });

        test('should treat a member of an unregistered type as unknown', () => {
            assert.strictEqual(
                resolveOperandType('vPessoa->ghost', variables, registry),
                undefined
            );
            assert.strictEqual(
                resolveOperandType('vPessoa->ghost->x', variables, registry),
                undefined
            );
        });

        test('should treat a path through a primitive member as unknown', () => {
            assert.strictEqual(
                resolveOperandType('p_stc_pessoa->nome->x', variables, registry),
                undefined
            );
        });

        test('should treat a path rooted in an untyped or primitive variable as unknown', () => {
            assert.strictEqual(
                resolveOperandType('vSemTipo->nome', variables, registry),
                undefined
            );
            assert.strictEqual(resolveOperandType('vNome->nome', variables, registry), undefined);
        });

        test('should resolve members whose names differ only by case to their own types', () => {
            assert.deepStrictEqual(resolveOperandType('vCase->Id', variables, registry), {
                kind: 'primitive',
                name: 'numeric',
            });
            assert.deepStrictEqual(resolveOperandType('vCase->id', variables, registry), {
                kind: 'primitive',
                name: 'string',
            });
        });

        test('should treat a member written in a different case as unknown', () => {
            assert.strictEqual(resolveOperandType('vCase->ID', variables, registry), undefined);
        });

        test('should treat an incomplete path as unknown', () => {
            assert.strictEqual(resolveOperandType('vPessoa->', variables, registry), undefined);
        });
    });
});
