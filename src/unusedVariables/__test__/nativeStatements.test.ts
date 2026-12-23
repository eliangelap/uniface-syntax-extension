import * as assert from 'node:assert';
import { VariableUsageAnalyzer } from '../variableUsageAnalyzer';

suite('Native statement variable usage', () => {
    const json = 'vJson = "{%%"teste%%":true}"';
    const convert = 'jsonToStruct vStcTeste, vJson';
    const read = 'vValor = vStcTeste->teste';

    function analyze(...lines: string[]) {
        return new VariableUsageAnalyzer().getUsageSummary(
            [
                'variables',
                'string vJson, vValor, vResultado',
                'struct vStcTeste',
                'endvariables',
                ...lines,
            ],
            ['vJson', 'vValor', 'vResultado', 'vStcTeste'].map((name) => ({
                name,
                dataType: name === 'vStcTeste' ? 'struct' : 'string',
                line: 1,
            }))
        );
    }

    test('writes a struct without counting the destination as used', () => {
        const result = analyze(json, convert);
        assert.deepStrictEqual(result.uninitializedReads, []);
        assert.ok(result.initializedVariables.has('vStcTeste'));
        assert.ok(!result.readVariables.has('vStcTeste'));
    });

    test('requires the JSON source to be initialized', () => {
        assert.deepStrictEqual(analyze(convert).uninitializedReads, [
            { name: 'vJson', line: 4, start: 24 },
        ]);
    });

    test('allows subsequent member reads and conversion back to JSON', () => {
        const result = analyze(
            json,
            convert,
            read,
            'structToJson vResultado, vStcTeste',
            'message vResultado'
        );
        assert.deepStrictEqual(result.uninitializedReads, []);
    });

    test('preserves the original read before conversion', () => {
        const result = analyze(read, json, convert);
        assert.deepStrictEqual(result.uninitializedReads, [
            { name: 'vStcTeste', line: 4, start: 9 },
        ]);
        assert.ok(result.initializedVariables.has('vStcTeste'));
    });

    // One letter per local argument: I = input, O = output, B = both.
    const cases: [command: string, args: string, directions: string][] = [
        ['jsonToStruct', 'vStcTeste, vJson', 'OI'],
        ['structToJson', 'vJson, vStcTeste', 'OI'],
        ['structToJson/bmp/whitespace', 'vJson, vStcTeste', 'OI'],
        ['componentToStruct', 'vStcTeste', 'O'],
        ['componentToStruct /mod /one /reconnecttags /firetriggers', 'vStcTeste, vJson', 'OI'],
        ['xmlToStruct', 'vStcTeste, vJson', 'OI'],
        ['xmlToStruct/full/whitespace', 'vStcTeste, vJson', 'OI'],
        ['xmlToStruct/full/validate/schema', 'vStcTeste, vJson, vValor', 'OII'],
        ['structToXml', 'vJson, vStcTeste', 'OI'],
        ['structToXml/schema', 'vJson, vStcTeste, vValor', 'OII'],
        ['structToXml/schema/validate/cs/location', 'vJson, vStcTeste, vValor, vResultado', 'OIII'],
        ['xmlsave/mod/one/dtd/incldefmap/root', 'vJson, vValor, vResultado', 'OII'],
        ['xmlsave/ref', 'vJson, vValor', 'OI'],
        ['stripattributes', 'vJson, vValor', 'IO'],
        ['uppercase', 'vJson, vValor', 'IO'],
        ['lowercase', 'vJson, vValor', 'IO'],
        ['putlistitems', 'vJson, vValor', 'OI'],
        ['putlistitems/id', 'vJson, vValor, vResultado', 'OII'],
        ['putlistitems/occ', 'vJson, vValor', 'OI'],
        ['putlistitems/occ/modonly', 'vJson, vValor', 'OI'],
        ['sort/list', 'vJson, vValor', 'BI'],
        ['forlist', 'vValor in vJson', 'OI'],
        ['forlist', 'vValor, vResultado in vJson', 'OOI'],
        ['forlist/id', 'vValor, vResultado in vJson', 'OOI'],
        ['forlist/id', 'vValor, vResultado, vJson in vStcTeste', 'OOOI'],
        ['selectdb', '(max(id), sum(price)) from "sales" to (vValor, vResultado)', 'OO'],
        ['newinstance', 'vJson, vValor, vResultado', 'III'],
        ['getlistitems/id', 'vJson', 'I'],
        ['getlistitems/occ/init', 'vJson, vValor', 'II'],
    ];
    for (const suffix of ['', '/id', '/id/case']) {
        cases.push(['getitem' + suffix, 'vValor, vJson, vResultado', 'OII']);
        cases.push(['putitem' + suffix, 'vJson, vValor, vResultado', 'BII']);
        cases.push(['delitem' + suffix, 'vJson, vValor', 'BI']);
    }
    for (const suffix of ['', '/component', '/global', '/field']) {
        cases.push(['putlistitems/id' + suffix, 'vJson', 'B']);
    }
    for (const command of ['fileload', 'lfileload']) {
        for (const suffix of ['', '/text', '/raw', '/web', '/image']) {
            cases.push([command + suffix, 'vJson, vValor, vResultado', 'IOI']);
        }
    }

    for (const [command, args, directions] of cases) {
        test(`checks reads and writes of ${command} ${args}`, () => {
            const result = analyze(command + ' ' + args);
            const names = args.match(/\bv\w+/g) ?? [];
            assert.strictEqual(names.length, directions.length);
            const reads = names.filter((_, i) => directions[i] !== 'O');
            const writes = names.filter((_, i) => directions[i] !== 'I');
            assert.deepStrictEqual([...result.readVariables], reads);
            assert.deepStrictEqual(
                result.uninitializedReads.map((r) => r.name),
                reads
            );
            assert.deepStrictEqual([...result.initializedVariables], writes);
        });
    }

    test('distinguishes a handle from an instance name', () => {
        const result = new VariableUsageAnalyzer().getUsageSummary(
            ['endvariables', 'newinstance/attached "sample", vHandle'],
            [{ name: 'vHandle', dataType: 'HANDLE', line: 0 }]
        );
        assert.ok(result.initializedVariables.has('vHandle'));
        assert.ok(!result.readVariables.has('vHandle'));
    });

    test('evaluates nested inputs before committing continued outputs', () => {
        const result = analyze(
            '  GeTiTeM /ID\tVJSON, %\\',
            '  $concat("a,b", $func(vValor, vJson)), "%%vResultado%%%" ; vStcTeste'
        );
        assert.deepStrictEqual(
            result.uninitializedReads.map((r) => r.name),
            ['vValor', 'vJson', 'vResultado']
        );
        assert.deepStrictEqual([...result.initializedVariables], ['vJson']);
    });

    test('keeps member bases and indices as reads', () => {
        const result = analyze('getitem vStcTeste->item{vValor}, vJson, 1');
        assert.deepStrictEqual([...result.readVariables], ['vStcTeste', 'vValor', 'vJson']);
        assert.strictEqual(result.initializedVariables.size, 0);
    });

    test('ignores strings and comments and leaves unknown commands conservative', () => {
        const result = analyze(
            'message "jsonToStruct vStcTeste, vJson"',
            '; fileload vJson, vValor',
            'unknown vResultado, vJson',
            'getitem/unknown vValor, vJson, 1'
        );
        assert.deepStrictEqual([...result.readVariables], ['vResultado', 'vJson', 'vValor']);
        assert.strictEqual(result.initializedVariables.size, 0);
    });

    test('does not read a local named like a qualifier or a struct member', () => {
        const result = new VariableUsageAnalyzer().getUsageSummary(
            ['endvariables', 'getitem/id id, source->id, "key"'],
            ['id', 'source'].map((name) => ({ name, dataType: 'string', line: 0 }))
        );
        assert.deepStrictEqual([...result.readVariables], ['source']);
        assert.deepStrictEqual([...result.initializedVariables], ['id']);
    });

    test('preserves the position of a continued input before the output is written', () => {
        const result = analyze('jsonToStruct %\\', ' vStcTeste, %\\', '   vStcTeste');
        assert.deepStrictEqual(result.uninitializedReads, [
            { name: 'vStcTeste', line: 6, start: 3 },
        ]);
        assert.ok(result.initializedVariables.has('vStcTeste'));
    });

    for (const suffix of [
        '',
        '/id',
        '/id/component',
        '/id/global',
        '/id/field',
        '/id/local',
        '/occ',
    ]) {
        test('does not bind component targets to locals for getlistitems' + suffix, () => {
            const args =
                suffix === ''
                    ? ', vValor'
                    : suffix === '/id'
                      ? ', vValor, vResultado'
                      : suffix === '/occ'
                        ? ', "entity"'
                        : '';
            const result = analyze('getlistitems' + suffix + ' vJson' + args);
            assert.deepStrictEqual([...result.readVariables], ['vJson']);
            assert.strictEqual(result.initializedVariables.size, 0);
        });
    }

    test('supports omitted arguments, parenthesized lists and quoted paths', () => {
        const result = analyze(
            'fileload "a,b", vJson',
            'putitem/id vJson, "id"',
            'sort/list (vJson, "$idpart:a")',
            'putlistitems/id vResultado,, vValor'
        );
        assert.deepStrictEqual([...result.initializedVariables], ['vJson', 'vResultado']);
        assert.deepStrictEqual(
            result.uninitializedReads.map((r) => r.name),
            ['vValor']
        );
    });

    test('finds a destination after a continued string literal', () => {
        const result = analyze('fileload "a,%\\', 'b", vJson', 'message vJson');
        assert.deepStrictEqual(result.uninitializedReads, []);
        assert.ok(result.initializedVariables.has('vJson'));
    });

    for (const eol of ['', '\r']) {
        test('ignores a native statement on a continued comment ' + JSON.stringify(eol), () => {
            const result = analyze(
                json,
                'message "hello" ; %\\' + eol,
                convert + eol,
                'message vStcTeste'
            );
            assert.ok(!result.initializedVariables.has('vStcTeste'));
            assert.deepStrictEqual(result.uninitializedReads, [
                { name: 'vStcTeste', line: 7, start: 8 },
            ]);
        });
    }

    test('recognizes a native statement split inside its name and output identifier', () => {
        const result = analyze(json, 'jsonTo%\\', 'Struct vStc%\\', 'Teste, vJson', read);
        assert.deepStrictEqual(result.uninitializedReads, []);
        assert.ok(result.initializedVariables.has('vStcTeste'));
    });

    test('recognizes a continuation marker followed by a comment', () => {
        const result = analyze(json, 'jsonToStruct %\\ ; destination', '    vStcTeste, vJson', read);
        assert.deepStrictEqual(result.uninitializedReads, []);
        assert.ok(result.initializedVariables.has('vStcTeste'));
    });

    test('maps the read of a split input to its physical source range', () => {
        const result = analyze('jsonToStruct vStcTeste, vJ%\\', 'son');
        assert.deepStrictEqual(result.uninitializedReads, [
            { name: 'vJson', line: 4, start: 24, endLine: 5, endStart: 3 },
        ]);
    });

    for (const suffix of ['/sync', '/async/attached']) {
        test('reads a named instance with newinstance' + suffix, () => {
            const result = analyze('newinstance' + suffix + ' "form", vValor');
            assert.deepStrictEqual(
                result.uninitializedReads.map((r) => r.name),
                ['vValor']
            );
            assert.strictEqual(result.initializedVariables.size, 0);
        });
    }
});
