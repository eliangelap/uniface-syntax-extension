import * as assert from 'node:assert';
import { getMember } from '../structType';
import { StructTypeDefinitionParser } from '../structTypeDefinitionParser';
import { ProcLinesScanner, scanProcLines } from '../../util/procCodeScanner';

function parse(lines: string[]) {
    return new StructTypeDefinitionParser().execute(lines);
}

function parseSingleMember(memberLine: string) {
    const type = parse([';@type TSample {', memberLine, ';}']).get('TSample');
    assert.ok(type, 'type TSample should be parsed');
    assert.strictEqual(type.members.length, 1);
    return type.members[0];
}

suite('StructTypeDefinitionParser', () => {
    test('should parse a type with its members', () => {
        const registry = parse([
            ';@type TStcInPessoa {',
            ';    string      nm_pessoa',
            ';    numeric     nr_idade',
            ';}',
        ]);

        assert.deepStrictEqual(registry.get('TStcInPessoa'), {
            name: 'TStcInPessoa',
            line: 0,
            members: [
                {
                    name: 'nm_pessoa',
                    dataType: 'string',
                    isOptional: false,
                    isArray: false,
                    line: 1,
                },
                {
                    name: 'nr_idade',
                    dataType: 'numeric',
                    isOptional: false,
                    isArray: false,
                    line: 2,
                },
            ],
        });
    });

    test('should mark a member with ? as optional', () => {
        const member = parseSingleMember(';    string?     genero');

        assert.strictEqual(member.name, 'genero');
        assert.strictEqual(member.isOptional, true);
        assert.strictEqual(member.isArray, false);
    });

    test('should mark a member with [] as array', () => {
        const member = parseSingleMember(';    TTelefone[] telefones');

        assert.strictEqual(member.name, 'telefones');
        assert.strictEqual(member.dataType, 'TTelefone');
        assert.strictEqual(member.isArray, true);
        assert.strictEqual(member.isOptional, false);
    });

    test('should accept [] followed by ?', () => {
        const member = parseSingleMember(';    TTelefone[]? telefones');

        assert.strictEqual(member.dataType, 'TTelefone');
        assert.strictEqual(member.isArray, true);
        assert.strictEqual(member.isOptional, true);
    });

    test('should accept ? followed by []', () => {
        const member = parseSingleMember(';    TTelefone?[] telefones');

        assert.strictEqual(member.dataType, 'TTelefone');
        assert.strictEqual(member.isArray, true);
        assert.strictEqual(member.isOptional, true);
    });

    test('should normalize primitive types to lowercase', () => {
        assert.strictEqual(parseSingleMember(';    STRING nm_pessoa').dataType, 'string');
    });

    test('should map the number alias to numeric', () => {
        assert.strictEqual(parseSingleMember(';    Number nr_idade').dataType, 'numeric');
    });

    test('should keep referenced type names as written', () => {
        assert.strictEqual(parseSingleMember(';    TEndereco endereco').dataType, 'TEndereco');
    });

    test('should ignore a comment after the member name', () => {
        const member = parseSingleMember(';    TEndereco   endereco        ; optional comment');

        assert.strictEqual(member.name, 'endereco');
        assert.strictEqual(member.dataType, 'TEndereco');
    });

    test('should discard a type without closing brace without affecting others', () => {
        const registry = parse([
            ';@type TClosed {',
            ';    string nm_pessoa',
            ';}',
            ';@type TUnclosed {',
            ';    string nm_pessoa',
        ]);

        assert.ok(registry.has('TClosed'));
        assert.strictEqual(registry.has('TUnclosed'), false);
    });

    test('should discard the open type when a new opening appears before closing', () => {
        const registry = parse([
            ';@type TFirst {',
            ';    string nm_first',
            ';@type TSecond {',
            ';    string nm_second',
            ';}',
        ]);

        assert.strictEqual(registry.has('TFirst'), false);
        assert.deepStrictEqual(
            registry.get('TSecond')?.members.map((member) => member.name),
            ['nm_second']
        );
    });

    test('should discard the open type when an uncommented code line appears in the body', () => {
        const registry = parse([
            ';@type TBroken {',
            ';    string nm_pessoa',
            '    $x$ = 1',
            ';}',
            ';@type TNext {',
            ';    string nm_next',
            ';}',
        ]);

        assert.strictEqual(registry.has('TBroken'), false);
        assert.deepStrictEqual(
            registry.get('TNext')?.members.map((member) => member.name),
            ['nm_next']
        );
    });

    test('should discard the open type when a blockdata line appears in the body', () => {
        const registry = parse([
            ';@type TBroken {',
            ';    string nm_pessoa',
            'blockdata ~',
            '; inside blockdata',
            '~',
            ';}',
            ';@type TNext {',
            ';    string nm_next',
            ';}',
        ]);

        assert.strictEqual(registry.has('TBroken'), false);
        assert.ok(registry.has('TNext'));
    });

    test('should open a type when the opening has a trailing comment', () => {
        const registry = parse([';@type TSample {  ; description', ';    string nm_pessoa', ';}']);

        assert.strictEqual(registry.get('TSample')?.members.length, 1);
    });

    test('should close a type when the closing brace has a trailing comment', () => {
        const registry = parse([';@type TSample {', ';    string nm_pessoa', ';}  ; end TSample']);

        assert.strictEqual(registry.get('TSample')?.members.length, 1);
    });

    test('should keep the first definition when a type name is duplicated', () => {
        const registry = parse([
            ';@type TDup {',
            ';    string nm_first',
            ';}',
            ';@type tdup {',
            ';    string nm_second',
            ';}',
        ]);

        assert.strictEqual(registry.getAll().length, 1);
        assert.strictEqual(registry.get('TDup')?.members[0].name, 'nm_first');
    });

    test('should keep the first member when a member name is duplicated in a type', () => {
        const registry = parse([';@type TSample {', ';    string nome', ';    numeric nome', ';}']);

        assert.deepStrictEqual(
            registry.get('TSample')?.members.map((item) => `${item.dataType} ${item.name}`),
            ['string nome']
        );
    });

    test('should keep members whose names differ only by case as distinct members', () => {
        const registry = parse([';@type TSample {', ';    numeric Id', ';    string id', ';}']);

        assert.deepStrictEqual(
            registry.get('TSample')?.members.map((item) => `${item.dataType} ${item.name}`),
            ['numeric Id', 'string id']
        );
    });

    test('should read a two-word comment in the body as a member (documented limitation)', () => {
        const registry = parse([
            ';@type TSample {',
            ';    campos opcionais',
            ';;   campos opcionais',
            ';}',
        ]);

        assert.deepStrictEqual(
            registry.get('TSample')?.members.map((member) => [member.dataType, member.name]),
            [['campos', 'opcionais']]
        );
    });

    test('should ignore empty and unrecognized lines in the body', () => {
        const registry = parse([
            ';@type TSample {',
            ';',
            ';    describes a person with many fields',
            '',
            ';    string nm_pessoa',
            ';}',
        ]);

        assert.deepStrictEqual(
            registry.get('TSample')?.members.map((member) => member.name),
            ['nm_pessoa']
        );
    });

    test('should accept @type case-insensitively', () => {
        const registry = parse([';@TYPE TSample {', ';    string nm_pessoa', ';}']);

        assert.ok(registry.has('TSample'));
    });

    test('should not open a type when the comment follows code on the same line', () => {
        const registry = parse(['$x$ = 1 ;@type TSample {', ';    string nm_pessoa', ';}']);

        assert.strictEqual(registry.has('TSample'), false);
    });

    test('should not treat a semicolon inside a string as a comment', () => {
        const registry = parse(['$x$ = ";@type TSample {"', ';    string nm_pessoa', ';}']);

        assert.strictEqual(registry.has('TSample'), false);
    });

    test('should parse definitions inside and outside entry and operation blocks', () => {
        const registry = parse([
            ';@type TOutside {',
            ';    string nm_outside',
            ';}',
            'entry sampleEntry',
            '    ;@type TInside {',
            '    ;    string nm_inside',
            '    ;}',
            'end',
        ]);

        assert.ok(registry.has('TOutside'));
        assert.ok(registry.has('TInside'));
    });

    test('should find types case-insensitively', () => {
        const registry = parse([';@type TSample {', ';    string nm_pessoa', ';}']);

        assert.strictEqual(registry.get('tsample')?.name, 'TSample');
        assert.ok(registry.has('TSAMPLE'));
    });

    test('should find members case-sensitively', () => {
        const registry = parse([';@type TSample {', ';    string nm_pessoa', ';}']);
        const type = registry.get('TSample');
        assert.ok(type);

        assert.strictEqual(getMember(type, 'nm_pessoa')?.name, 'nm_pessoa');
        assert.strictEqual(getMember(type, 'NM_PESSOA'), undefined);
        assert.strictEqual(getMember(type, 'missing'), undefined);
    });

    test('should return distinct members for names that differ only by case', () => {
        const registry = parse([';@type TSample {', ';    numeric Id', ';    string id', ';}']);
        const type = registry.get('TSample');
        assert.ok(type);

        assert.strictEqual(getMember(type, 'Id')?.dataType, 'numeric');
        assert.strictEqual(getMember(type, 'id')?.dataType, 'string');
        assert.strictEqual(getMember(type, 'ID'), undefined);
    });

    test('should list all parsed types', () => {
        const registry = parse([';@type TFirst {', ';}', ';@type TSecond {', ';}']);

        assert.deepStrictEqual(
            registry.getAll().map((type) => type.name),
            ['TFirst', 'TSecond']
        );
    });

    test('should scan the document lines a single time per execution', () => {
        const scannedInputs: (readonly string[])[] = [];
        const spyScanner: ProcLinesScanner = (lines) => {
            scannedInputs.push(lines);
            return scanProcLines(lines);
        };
        const lines = [';@type TSample {', ';  string name', ';}', 'x = 1'];

        const registry = new StructTypeDefinitionParser(spyScanner).execute(lines);

        assert.deepStrictEqual(scannedInputs, [lines]);
        assert.ok(registry.get('TSample'));
    });

    test('should keep the type open across a line continued from a comment', () => {
        const registry = parse([
            ';@type TSample {',
            ';  string name ; note %\\',
            'continued note.',
            ';  numeric age',
            ';}',
        ]);

        assert.deepStrictEqual(
            registry.get('TSample')?.members.map((member) => member.name),
            ['name', 'age']
        );
    });

    test('should not parse a line continued from a comment as a member', () => {
        const registry = parse([
            ';@type TS {',
            ';  string name ; nota %\\',
            'continued note',
            ';}',
        ]);

        assert.deepStrictEqual(
            registry.get('TS')?.members.map((member) => member.name),
            ['name']
        );
    });

    test('should not open a type on a line continued from a comment', () => {
        const registry = parse(['; nota %\\', '@type TS {', ';  string name', ';}']);

        assert.strictEqual(registry.get('TS'), undefined);
    });
    for (const reservedName of ['Numeric', 'NUMBER', 'struct']) {
        test(`should not register a type named after the reserved type ${reservedName}`, () => {
            const registry = parse([`;@type ${reservedName} {`, ';  string name', ';}']);

            assert.strictEqual(registry.get(reservedName), undefined);
            assert.deepStrictEqual(registry.getAll(), []);
        });
    }

    test('should register a valid type defined after types with reserved names', () => {
        const registry = parse([
            ';@type Numeric {',
            ';  string x',
            ';}',
            ';@type NUMBER {',
            ';  string y',
            ';}',
            ';@type struct {',
            ';  string z',
            ';}',
            ';@type TValid {',
            ';  string name',
            ';}',
        ]);

        assert.deepStrictEqual(
            registry.getAll().map((type) => type.name),
            ['TValid']
        );
        assert.deepStrictEqual(
            registry.get('TValid')?.members.map((member) => member.name),
            ['name']
        );
    });

    test('should not leak the body of a reserved type into an unclosed previous type', () => {
        const registry = parse([
            ';@type TOpen {',
            ';  string a',
            ';@type Numeric {',
            ';  string x',
            ';}',
        ]);

        assert.deepStrictEqual(registry.getAll(), []);
    });
});
