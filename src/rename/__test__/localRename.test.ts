import * as assert from 'node:assert';
import { getLogicalProcCodeLines } from '../../util/logicalProcCode';
import { resolveLocalRename, validateLocalName } from '../localRename';

suite('Local rename', () => {
    const resolve = (lines: string[], line = 2, character = 7) =>
        resolveLocalRename(
            { lines, startLine: 0, text: lines.join('\n') },
            { line, character },
            () => false
        );
    const header = ['entry vA', 'variables', 'string vA, vAB, avA', 'endvariables'];

    test('distinguishes roots, indices and arguments from unrelated names', () => {
        const lines = [
            ...header,
            'call vA(vA, vAB, avA)',
            'vA->vA[vA] = other->vA',
            'vA:',
            'goto vA',
            'message <vA>, vA.ent, ent.vA, $vA, vA()',
            '#define vA 1',
            '; vA %\\',
            'vA = vA',
            'blockdata #',
            'message "%%vA%%%"',
            '#',
            'if (vA > 0)',
            'while (vA)',
            'return vA',
            'endwhile',
            'endif',
            'end',
        ];
        const result = resolve(lines);
        assert.deepStrictEqual(
            result.occurrences.map(({ parts }) => parts),
            [
                [{ line: 2, start: 7, end: 9 }],
                [{ line: 4, start: 8, end: 10 }],
                [{ line: 5, start: 0, end: 2 }],
                [{ line: 5, start: 7, end: 9 }],
                [{ line: 15, start: 4, end: 6 }],
                [{ line: 16, start: 7, end: 9 }],
                [{ line: 17, start: 7, end: 9 }],
            ]
        );
        for (const [line, column] of [
            [0, 6],
            [4, 5],
            [5, 4],
            [6, 0],
            [7, 5],
            [10, 2],
            [11, 0],
            [13, 0],
        ]) {
            assert.throws(() => resolve(lines, line, column));
        }
    });

    test('rejects invalid, reserved and conflicting names but accepts case changes', () => {
        const result = resolve([...header, 'params', 'string pNome : in', 'endparams', 'end']);
        for (const name of [
            '',
            ' ',
            '1x',
            'a b',
            'a-b',
            '$x',
            'if',
            'FUNCTION',
            'string',
            'vab',
            'PNOME',
        ]) {
            assert.throws(() => validateLocalName(result, name), /invalid|reserved|declared/i);
        }
        validateLocalName(result, 'VA');
    });

    test('refuses missing ends, unknown symbols and duplicate declarations', () => {
        for (const lines of [
            header,
            [...header.slice(0, 3), 'end'],
            [...header, 'params', 'numeric VA : out', 'endparams', 'end'],
            [...header.slice(0, 2), 'string vA, Va', 'endvariables', 'end'],
        ]) {
            assert.throws(() => resolve(lines));
        }
        assert.throws(() => resolve([...header, 'unknown = 1', 'end'], 4, 1));
    });

    test('protects extraction formats, field modifiers and malformed interpolations', () => {
        const lines = [
            'entry example',
            'variables',
            'numeric D, init, vA',
            'date vDate',
            'endvariables',
            'message vDate[D], $date[D], D, field.ent/init',
            'message "%%itemCount for vA %\\',
            ' %%itemCode%%%"',
            'activate vA.vA(vA)',
            'end',
        ];
        assert.strictEqual(resolve(lines, 2, 8).occurrences.length, 2);
        assert.strictEqual(resolve(lines, 2, 11).occurrences.length, 1);
        assert.deepStrictEqual(
            resolve(lines, 2, 17).occurrences.map((o) => o.parts[0].line),
            [2, 8, 8]
        );
    });

    test('refuses a module boundary split by continuation', () => {
        assert.throws(() => resolve([...header, 'ent%\\', 'ry other', 'message vA', 'end']));
    });

    test('excludes native field arguments and inline goto targets', () => {
        const result = resolve([...header, 'getlistitems/id vA, vA, vA', 'if (vA) goto vA', 'end']);
        assert.deepStrictEqual(
            result.occurrences.map((o) => o.parts[0].start),
            [7, 16, 4]
        );
    });

    test('rejects components, duplicate sections and interrupted declarations', () => {
        const components = ['function sample', 'params', 'string $vA$ : out', 'endparams', 'end'];
        assert.throws(() => resolve(components, 2, 8), /uniquely declared/);
        assert.throws(() => resolve([...header, 'variables', 'endvariables', 'end']), /Ambiguous/);
        assert.throws(() => resolve([...header.slice(0, 3), 'endparams', 'end']), /Mismatched/);
    });

    test('does not rename literal arguments, escaped delimiters or struct members', () => {
        const lines = [...header, 'message "%%" %%$item("vA", vA)%%% / %%vA->vA%%%"', 'end'];
        const result = resolve(lines);
        assert.deepStrictEqual(
            result.occurrences.map((o) => o.parts[0].start),
            [7, 27, 38]
        );
    });

    test('keeps the local receiver of an activation with spaced modifiers', () => {
        const result = resolve([...header, 'activate /async vA.op(vA)', 'end']);
        assert.deepStrictEqual(
            result.occurrences.map((o) => o.parts[0].start),
            [7, 16, 22]
        );
    });
    test('renames substitutions from either end without touching literal text', () => {
        const lines = [
            ...header,
            'message "%%vA vA %%(vA) %%(vA + (1)) vA"',
            'return vStruct->"%%vA%%%"',
            'return vStruct->vA',
            'perform "sample %%vA%%%"',
            'blockdata #',
            '%%vA%%%',
            '#',
            'end',
        ];
        for (const [line, character] of [
            [2, 7],
            [4, 11],
            [4, 21],
            [5, 19],
        ]) {
            const result = resolve(lines, line, character);
            assert.deepStrictEqual(
                result.occurrences.map((o) => o.parts[0].line),
                [2, 4, 4, 4, 5]
            );
        }
    });

    test('keeps local string indices but not date or numeric formats', () => {
        const lines = [
            'entry sample',
            'variables',
            'numeric vStart, D',
            'string vText',
            'endvariables',
            'return vText[vStart:4] + vText[1,vStart] + vText[vStart]',
            'return title.ent[(vStart + 1):vStart] + title.ent[D] + $date[D]',
            'end',
        ];
        const result = resolve(lines, 5, 14);
        assert.deepStrictEqual(
            result.occurrences.map((o) => o.parts[0].line),
            [2, 5, 5, 5, 6, 6]
        );
        assert.strictEqual(resolve(lines, 2, 16).occurrences.length, 1);
    });

    test('enforces ASCII name boundaries for variables and parameters', () => {
        for (const lines of [
            [...header, 'end'],
            ['entry demo', 'params', 'string pA : in', 'endparams', 'end'],
        ]) {
            const result = resolve(lines);
            validateLocalName(result, 'a');
            validateLocalName(result, 'x'.repeat(32));
            assert.throws(() => validateLocalName(result, '_vNew'));
            assert.throws(() => validateLocalName(result, 'x'.repeat(33)));
        }
    });

    test('uses exact declarations across consecutive blocks including signed handles', () => {
        const lines = [
            'operation demo',
            'params',
            'byRef struct pData : inout',
            'endparams',
            'variables',
            'numeric vA',
            'endvariables',
            '; comment',
            'variables',
            'public handle SERVICE_SAMPLE vOther',
            'partner handle vA, SECOND vService',
            'endvariables',
            'return vA + vOther',
            'end',
        ];
        const result = resolve(lines, 5, 8);
        assert.deepStrictEqual(
            result.occurrences.map((o) => o.parts[0].line),
            [5, 12]
        );
        for (const name of ['VOTHER', 'vService', 'pData']) {
            assert.throws(() => validateLocalName(result, name), /declared/);
        }
        assert.strictEqual(resolve(lines, 12, 13).occurrences.length, 2);
        assert.throws(() => resolve(lines, 10, 16));
        for (const bad of ['unknown vHidden', 'numeric a, ???', 'string VA', 'variables']) {
            assert.throws(() =>
                resolve(
                    lines.map((s, i) => (i === 9 ? bad : s)),
                    5,
                    8
                )
            );
        }
        assert.throws(() =>
            resolve(
                lines.map((s, i) => (i === 7 ? 'message vA' : s)),
                5,
                8
            )
        );
    });

    test('does not recognize a partial or out-of-range general variable', () => {
        for (const invalid of ['$0', '$01', '$100', '$999', '$$1']) {
            const [line] = getLogicalProcCodeLines(['message "%%' + invalid + '"'], {
                includeInterpolations: true,
            });
            assert.strictEqual(line.code.trim(), 'message', invalid);
        }
    });

    test('finds locals on either side of system, global and general substitutions', () => {
        const general = Array.from({ length: 99 }, (_, index) => '%%$' + (index + 1));
        for (const external of ['%%$componentname', '%%$$GLOBAL_SAMPLE', '%%$vA', '%%$$vA', ...general]) {
            for (const local of ['%%vA', '%%(vA)', '%%vA%%%']) {
                for (const pair of [
                    [external, local],
                    [local, external],
                ]) {
                    const message = 'message "' + pair.join(' / ') + '"';
                    const start = message.indexOf(local) + local.indexOf('vA');
                    const lines = [...header, message, 'end'];
                    for (const result of [resolve(lines), resolve(lines, 4, start)]) {
                        assert.deepStrictEqual(
                            result.occurrences.map((o) => o.parts[0].start),
                            [7, start],
                            message
                        );
                    }
                }
            }
        }
    });

    test('rejects format names only where they would change extraction semantics', () => {
        const resolveIndex = (expression: string) =>
            resolve(
                [
                    'entry demo',
                    'variables',
                    'numeric vStart',
                    'string vText',
                    'struct vItems',
                    'endvariables',
                    'return ' + expression,
                    'end',
                ],
                2,
                9
            );
        for (const expression of [
            'vText[vStart]',
            'vText[ vStart : 4]',
            'vText[vStart,4]',
            'field.ent[vStart:4]',
            'vItems[vStart] + vText[vStart]',
        ]) {
            const result = resolveIndex(expression);
            for (const name of ['D', 'd', 'Y', 'i']) {
                assert.throws(() => validateLocalName(result, name), /extraction format/i);
            }
            validateLocalName(result, 'Z');
            validateLocalName(result, 'Day');
        }
        for (const expression of [
            'vItems[vStart]',
            'vStart',
            'vText[1:vStart]',
            'vText[vStart + 1:4]',
        ]) {
            const result = resolveIndex(expression);
            assert.strictEqual(result.occurrences.length, 2);
            validateLocalName(result, 'D');
            validateLocalName(result, 'd');
        }
    });
});
