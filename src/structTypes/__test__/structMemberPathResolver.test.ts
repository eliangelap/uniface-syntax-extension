import * as assert from 'node:assert';
import type { DeclaredVariable } from '../../code/getVariablesFromBlock.use.case';
import { StructType, StructTypeMember, StructTypeRegistry } from '../structType';
import {
    findDeclaredVariable,
    parseMemberAccessAt,
    parseMemberAccessBeforeCursor,
    parseMemberPath,
    parseVariableAt,
    resolveMember,
    resolveMemberPathType,
    resolveStructType,
    resolveVariableStructType,
} from '../structMemberPathResolver';

suite('parseMemberAccessBeforeCursor', () => {
    test('should parse a nested path with a partial member', () => {
        assert.deepStrictEqual(parseMemberAccessBeforeCursor('x = vStc->endereco->ci'), {
            variableName: 'vStc',
            memberNames: ['endereco'],
            partialMember: 'ci',
        });
    });

    test('should parse a path ending right after the arrow', () => {
        assert.deepStrictEqual(parseMemberAccessBeforeCursor('vStc->'), {
            variableName: 'vStc',
            memberNames: [],
            partialMember: '',
        });
    });

    test('should ignore member indexes', () => {
        assert.deepStrictEqual(parseMemberAccessBeforeCursor('vStc->telefones{2}->'), {
            variableName: 'vStc',
            memberNames: ['telefones'],
            partialMember: '',
        });
    });

    test('should accept an index containing a variable or expression', () => {
        assert.deepStrictEqual(parseMemberAccessBeforeCursor('vStc->telefones{vIdx + 1}->nu'), {
            variableName: 'vStc',
            memberNames: ['telefones'],
            partialMember: 'nu',
        });
    });

    test('should ignore member accesses inside an index', () => {
        assert.deepStrictEqual(parseMemberAccessBeforeCursor('vStc->tel{vOutro->idx}->'), {
            variableName: 'vStc',
            memberNames: ['tel'],
            partialMember: '',
        });
    });

    test('should accept spaces around the arrow', () => {
        assert.deepStrictEqual(parseMemberAccessBeforeCursor('vStc -> endereco ->  '), {
            variableName: 'vStc',
            memberNames: ['endereco'],
            partialMember: '',
        });
    });

    test('should accept variable names with dollar signs', () => {
        assert.deepStrictEqual(parseMemberAccessBeforeCursor('$stc$->a'), {
            variableName: '$stc$',
            memberNames: [],
            partialMember: 'a',
        });
    });

    test('should return null when there is no arrow before the cursor', () => {
        assert.strictEqual(parseMemberAccessBeforeCursor('x = vStc'), null);
    });

    test('should return null when the arrow is not the last access before the cursor', () => {
        assert.strictEqual(parseMemberAccessBeforeCursor('vStc->endereco = vOutro'), null);
    });
});

suite('parseMemberAccessAt', () => {
    const line = 'x = vStc->endereco{1} -> cidade';

    test('should return an empty member path when hovering the variable', () => {
        assert.deepStrictEqual(parseMemberAccessAt(line, line.indexOf('vStc') + 1), {
            variableName: 'vStc',
            memberNames: [],
        });
    });

    test('should return the path up to the hovered member inclusive', () => {
        assert.deepStrictEqual(parseMemberAccessAt(line, line.indexOf('cidade') + 2), {
            variableName: 'vStc',
            memberNames: ['endereco', 'cidade'],
        });
    });

    test('should return the path up to an intermediate hovered member', () => {
        assert.deepStrictEqual(parseMemberAccessAt(line, line.indexOf('endereco')), {
            variableName: 'vStc',
            memberNames: ['endereco'],
        });
    });

    test('should handle a cursor at the end of the hovered word', () => {
        assert.deepStrictEqual(parseMemberAccessAt(line, line.length), {
            variableName: 'vStc',
            memberNames: ['endereco', 'cidade'],
        });
    });

    test('should ignore member accesses inside an index when hovering a member', () => {
        const indexLine = 'vStc->tel{vOutro->idx}->numero';
        assert.deepStrictEqual(parseMemberAccessAt(indexLine, indexLine.indexOf('numero') + 1), {
            variableName: 'vStc',
            memberNames: ['tel', 'numero'],
        });
    });

    test('should resolve a variable name with dollar signs when hovering it', () => {
        assert.deepStrictEqual(parseMemberAccessAt('$stc$->a', 1), {
            variableName: '$stc$',
            memberNames: [],
        });
    });

    test('should resolve the variable when it has an index before the arrow', () => {
        assert.deepStrictEqual(parseMemberAccessAt('vStc{1}->a', 1), {
            variableName: 'vStc',
            memberNames: [],
        });
        assert.deepStrictEqual(parseMemberAccessAt('vStc{1}->a', 'vStc{1}->a'.length), {
            variableName: 'vStc',
            memberNames: ['a'],
        });
    });

    test('should return null when the position is not on a word', () => {
        assert.strictEqual(parseMemberAccessAt(line, line.indexOf('=')), null);
    });

    test('should return null when the hovered word is not part of a member access', () => {
        assert.strictEqual(parseMemberAccessAt(line, 0), null);
    });

    test('should return null when hovering a word inside an index', () => {
        const indexLine = 'vStc->telefones{vIdx}->numero';
        assert.strictEqual(parseMemberAccessAt(indexLine, indexLine.indexOf('vIdx') + 1), null);
    });
});

function member(name: string, dataType: string, isArray = false): StructTypeMember {
    return { name, dataType, isOptional: false, isArray, line: 0 };
}

function structType(name: string, members: StructTypeMember[]): StructType {
    return { name, members, line: 0 };
}

function variable(name: string, dataType: string, typeAnnotation?: string): DeclaredVariable {
    return { name, dataType, line: 0, typeAnnotation };
}

function buildRegistry(): StructTypeRegistry {
    const registry = new StructTypeRegistry();
    registry.add(
        structType('TPessoa', [
            member('nome', 'string'),
            member('endereco', 'TEndereco'),
            member('telefones', 'TTelefone', true),
        ])
    );
    registry.add(structType('TEndereco', [member('cidade', 'string'), member('pais', 'TPais')]));
    registry.add(structType('TPais', [member('sigla', 'string')]));
    registry.add(structType('TTelefone', [member('numero', 'string')]));
    registry.add(structType('TNode', [member('value', 'numeric'), member('next', 'TNode')]));
    return registry;
}

suite('resolveStructType', () => {
    const registry = buildRegistry();
    const variables = [
        variable('vPessoa', 'struct', 'TPessoa'),
        variable('vNode', 'struct', 'TNode'),
        variable('vSemTipo', 'struct'),
        variable('vTexto', 'string', 'TPessoa'),
        variable('vFantasma', 'struct', 'TInexistente'),
    ];

    test('should resolve the annotated type of a struct variable', () => {
        assert.strictEqual(resolveStructType('vPessoa', [], variables, registry)?.name, 'TPessoa');
    });

    test('should resolve a member type one level deep', () => {
        assert.strictEqual(
            resolveStructType('vPessoa', ['endereco'], variables, registry)?.name,
            'TEndereco'
        );
    });

    test('should resolve a member type two levels deep', () => {
        assert.strictEqual(
            resolveStructType('vPessoa', ['endereco', 'pais'], variables, registry)?.name,
            'TPais'
        );
    });

    test('should resolve the element type of an array member', () => {
        assert.strictEqual(
            resolveStructType('vPessoa', ['telefones'], variables, registry)?.name,
            'TTelefone'
        );
    });

    test('should resolve an array member accessed with a variable index', () => {
        const access = parseMemberAccessBeforeCursor('vPessoa->telefones{vIdx}->');
        assert.ok(access);
        const type = resolveStructType(
            access.variableName,
            access.memberNames,
            variables,
            registry
        );
        assert.strictEqual(type?.name, 'TTelefone');
    });

    test('should return undefined when a member in the middle does not exist', () => {
        assert.strictEqual(
            resolveStructType('vPessoa', ['inexistente', 'cidade'], variables, registry),
            undefined
        );
    });

    test('should return undefined when a member in the path is primitive', () => {
        assert.strictEqual(resolveStructType('vPessoa', ['nome'], variables, registry), undefined);
        assert.strictEqual(
            resolveStructType('vPessoa', ['endereco', 'cidade', 'x'], variables, registry),
            undefined
        );
    });

    test('should return undefined for a struct variable without annotation', () => {
        assert.strictEqual(resolveStructType('vSemTipo', [], variables, registry), undefined);
    });

    test('should return undefined for an annotated variable that is not a struct', () => {
        assert.strictEqual(resolveStructType('vTexto', [], variables, registry), undefined);
    });

    test('should return undefined when the annotated type is not registered', () => {
        assert.strictEqual(resolveStructType('vFantasma', [], variables, registry), undefined);
    });

    test('should return undefined for an unknown variable', () => {
        assert.strictEqual(resolveStructType('vNinguem', [], variables, registry), undefined);
    });

    test('should be case-insensitive for variable and types', () => {
        const mixedCaseVariables = [variable('vPessoa', 'STRUCT', 'tpessoa')];
        assert.strictEqual(
            resolveStructType('VPESSOA', ['endereco', 'pais'], mixedCaseVariables, registry)?.name,
            'TPais'
        );
    });

    test('should be case-sensitive for members', () => {
        assert.strictEqual(
            resolveStructType('vPessoa', ['ENDERECO'], variables, registry),
            undefined
        );
    });

    test('should resolve recursive types', () => {
        const access = parseMemberAccessBeforeCursor('vNode->next->next->');
        assert.ok(access);
        const type = resolveStructType(
            access.variableName,
            access.memberNames,
            variables,
            registry
        );
        assert.strictEqual(type?.name, 'TNode');
    });
});

suite('resolveMember', () => {
    const registry = buildRegistry();
    const variables = [
        variable('vPessoa', 'struct', 'TPessoa'),
        variable('vNode', 'struct', 'TNode'),
    ];

    test('should resolve a direct member', () => {
        assert.strictEqual(
            resolveMember('vPessoa', ['nome'], variables, registry)?.dataType,
            'string'
        );
    });

    test('should resolve a nested member', () => {
        const resolved = resolveMember('vPessoa', ['endereco', 'cidade'], variables, registry);
        assert.strictEqual(resolved?.name, 'cidade');
    });

    test('should resolve an array member', () => {
        assert.strictEqual(
            resolveMember('vPessoa', ['telefones'], variables, registry)?.isArray,
            true
        );
    });

    test('should resolve a member through recursive types', () => {
        assert.strictEqual(
            resolveMember('vNode', ['next', 'next', 'value'], variables, registry)?.name,
            'value'
        );
    });

    test('should be case-insensitive for the variable', () => {
        assert.strictEqual(
            resolveMember('VPESSOA', ['endereco', 'cidade'], variables, registry)?.name,
            'cidade'
        );
    });

    test('should be case-sensitive for members', () => {
        assert.strictEqual(
            resolveMember('vPessoa', ['Endereco', 'CIDADE'], variables, registry),
            undefined
        );
    });

    test('should return undefined when the final member does not exist', () => {
        assert.strictEqual(
            resolveMember('vPessoa', ['endereco', 'rua'], variables, registry),
            undefined
        );
    });

    test('should return undefined when a member in the middle is primitive', () => {
        assert.strictEqual(resolveMember('vPessoa', ['nome', 'x'], variables, registry), undefined);
    });

    test('should return undefined for an empty member path', () => {
        assert.strictEqual(resolveMember('vPessoa', [], variables, registry), undefined);
    });
});

suite('resolveVariableStructType', () => {
    const registry = buildRegistry();
    const variables = [variable('vPessoa', 'struct', 'TPessoa'), variable('vSemTipo', 'struct')];

    test('should resolve the annotated type of a struct variable ignoring case', () => {
        assert.strictEqual(
            resolveVariableStructType('VPESSOA', variables, registry)?.name,
            'TPessoa'
        );
    });

    test('should return undefined for a struct variable without annotation', () => {
        assert.strictEqual(resolveVariableStructType('vSemTipo', variables, registry), undefined);
    });
});

suite('resolveMemberPathType', () => {
    const registry = buildRegistry();
    const rootType = registry.get('TPessoa');

    test('should return the root type for an empty path', () => {
        assert.ok(rootType);
        assert.strictEqual(resolveMemberPathType(rootType, [], registry), rootType);
    });

    test('should walk the member path from an already resolved type', () => {
        assert.ok(rootType);
        assert.strictEqual(
            resolveMemberPathType(rootType, ['endereco', 'pais'], registry)?.name,
            'TPais'
        );
    });

    test('should return undefined when the path reaches a primitive member', () => {
        assert.ok(rootType);
        assert.strictEqual(resolveMemberPathType(rootType, ['nome', 'x'], registry), undefined);
    });
});

suite('parseVariableAt', () => {
    test('should read the standalone word at the position as a variable', () => {
        assert.deepStrictEqual(parseVariableAt('call x(vStc)', 9), {
            variableName: 'vStc',
            memberNames: [],
        });
    });

    test('should read a variable wrapped in dollar signs', () => {
        assert.deepStrictEqual(parseVariableAt('$vStc$ = 1', 2), {
            variableName: '$vStc$',
            memberNames: [],
        });
    });

    test('should return null for a member name after an arrow', () => {
        assert.strictEqual(parseVariableAt('x->vStc', 4), null);
        assert.strictEqual(parseVariableAt('x-> vStc', 5), null);
    });

    test('should return null when there is no word at the position', () => {
        assert.strictEqual(parseVariableAt('x =  y', 4), null);
    });
});

suite('findDeclaredVariable', () => {
    const variables: DeclaredVariable[] = [
        { name: 'vStc', dataType: 'struct', line: 0, typeAnnotation: 'TPessoa' },
    ];

    test('should find a declared variable ignoring case', () => {
        assert.strictEqual(findDeclaredVariable('VSTC', variables), variables[0]);
    });

    test('should return undefined for an undeclared variable', () => {
        assert.strictEqual(findDeclaredVariable('vOther', variables), undefined);
    });
});

suite('parseMemberPath', () => {
    test('should parse a plain variable', () => {
        assert.deepStrictEqual(parseMemberPath('  $vStc$ '), {
            variableName: '$vStc$',
            memberNames: [],
        });
    });

    test('should parse a path with indexes and spaces around arrows', () => {
        assert.deepStrictEqual(parseMemberPath('vStc{1} -> tel{vIdx + 1} ->numero'), {
            variableName: 'vStc',
            memberNames: ['tel', 'numero'],
        });
    });

    test('should reject a path ending with an arrow', () => {
        assert.strictEqual(parseMemberPath('vStc->'), null);
    });

    test('should reject expressions and function calls', () => {
        assert.strictEqual(parseMemberPath('a + b'), null);
        assert.strictEqual(parseMemberPath('$func(x)'), null);
        assert.strictEqual(parseMemberPath('"literal"'), null);
    });
});
