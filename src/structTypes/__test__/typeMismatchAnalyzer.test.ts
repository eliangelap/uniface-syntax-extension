import * as assert from 'node:assert';
import * as vscode from 'vscode';
import {
    DocumentAnalysisSnapshot,
    DocumentAnalysisSnapshotBuilder,
} from '../../util/documentAnalysisSnapshot';
import { TypeMismatchAnalyzer } from '../typeMismatchAnalyzer';
import {
    TypeMismatchDiagnosticPublisherContract,
    TypeMismatchIssue,
} from '../typeMismatchDiagnosticPublisher';

class DiagnosticPublisherStub implements TypeMismatchDiagnosticPublisherContract {
    public issues: TypeMismatchIssue[] | undefined;
    public clearedDocuments: vscode.TextDocument[] = [];

    public publish(_document: vscode.TextDocument, issues: TypeMismatchIssue[]): void {
        this.issues = issues;
    }

    public clear(document: vscode.TextDocument): void {
        this.clearedDocuments.push(document);
    }

    public dispose(): void {}
}

const typeDefinitions = [
    ';@type TTeste {',
    ';\tstring nome',
    ';\tnumeric idade',
    ';\tstring? genero',
    ';}',
    '',
    ';@type TTeste2 {',
    ';\tnumeric nome',
    ';\tnumeric idade',
    ';\tstring? genero',
    ';}',
    '',
];

async function createSnapshot(
    lines: string[],
    language = 'uniface'
): Promise<DocumentAnalysisSnapshot> {
    const document = await vscode.workspace.openTextDocument({
        content: lines.join('\n'),
        language,
    });
    return new DocumentAnalysisSnapshotBuilder().build(document);
}

function analyze(snapshot: DocumentAnalysisSnapshot): DiagnosticPublisherStub {
    const publisher = new DiagnosticPublisherStub();
    new TypeMismatchAnalyzer(publisher).analyzeSnapshot(snapshot);
    return publisher;
}

const contactTypeDefinitions = [
    ';@type TContato {',
    ';\tTTelefone[] tel',
    ';\tfloat peso',
    ';\tany extra',
    ';}',
    ';@type TTelefone {',
    ';\tstring numero',
    ';\tnumeric ramal',
    ';}',
    ';@type TCaseMembers {',
    ';\tnumeric Id',
    ';\tstring id',
    ';}',
    '',
];

const declarations = [
    '\tparams',
    '\t\tstruct p : in ; @type TTeste',
    '\tendparams',
    '\tvariables',
    '\t\tstruct v ; @type TTeste2',
    '\t\tstruct v2 ; @type TTeste2',
    '\t\tstruct c ; @type TContato',
    '\t\tstruct semTipo',
    '\t\tstruct vCase ; @type TCaseMembers',
    '\t\tstring vDsNome',
    '\t\tnumeric vNrIdade',
    '\t\tany vQualquer',
    '\tendvariables',
];

async function analyzeStatements(statements: string[]): Promise<DiagnosticPublisherStub> {
    return analyze(
        await createSnapshot([
            ...typeDefinitions,
            ...contactTypeDefinitions,
            'entry plTeste',
            ...declarations,
            ...statements.map((statement) => `\t${statement}`),
            'end',
        ])
    );
}

function describeIssues(publisher: DiagnosticPublisherStub): string[] {
    return (publisher.issues ?? []).map(
        (issue) => `${issue.target}:${issue.targetType} = ${issue.source}:${issue.sourceType}`
    );
}

suite('TypeMismatchAnalyzer', () => {
    test('does not infer a component type from a local with the same base name', async () => {
        const snapshot = await createSnapshot([
            'entry sample',
            'params',
            '$textoResumo$ : out',
            'endparams',
            'variables',
            'numeric textoResumo',
            'endvariables',
            '$textoResumo$ = "example"',
            'textoResumo = 1',
            'end',
        ]);

        assert.deepStrictEqual(analyze(snapshot).issues, []);
    });

    test('reports assigning a string member to a numeric member of another struct type', async () => {
        const lines = [
            ...typeDefinitions,
            'entry plTeste',
            '\tparams',
            '\t\tstruct p_stc_pessoa : in ; @type TTeste',
            '\tendparams',
            '\tvariables',
            '\t\tstruct v_stc_pessoa ; @type TTeste2',
            '\tendvariables',
            '',
            '\tv_stc_pessoa = $newstruct',
            '\tv_stc_pessoa->nome = p_stc_pessoa->nome',
            'end; plTeste',
        ];
        const assignmentLine = lines.indexOf('\tv_stc_pessoa->nome = p_stc_pessoa->nome');

        const publisher = analyze(await createSnapshot(lines));

        assert.strictEqual(publisher.issues?.length, 1);
        const [issue] = publisher.issues;
        assert.deepStrictEqual(
            {
                target: issue.target,
                source: issue.source,
                targetType: issue.targetType,
                sourceType: issue.sourceType,
            },
            {
                target: 'v_stc_pessoa->nome',
                source: 'p_stc_pessoa->nome',
                targetType: 'numeric',
                sourceType: 'string',
            }
        );
        assert.ok(issue.range.isEqual(new vscode.Range(assignmentLine, 1, assignmentLine, 40)));
    });

    test('clears diagnostics when the document has a missing block end', async () => {
        const snapshot = await createSnapshot([
            ...typeDefinitions,
            'entry plTeste',
            '\tvariables',
            '\t\tstruct p ; @type TTeste',
            '\t\tstruct v ; @type TTeste2',
            '\tendvariables',
            '\tv->nome = p->nome',
            'entry plOutro',
            'end',
        ]);

        const publisher = analyze(snapshot);

        assert.strictEqual(publisher.issues, undefined);
        assert.deepStrictEqual(publisher.clearedDocuments, [snapshot.document]);
    });

    test('clears diagnostics of a document that is not uniface', async () => {
        const snapshot = await createSnapshot(
            [
                ...typeDefinitions,
                'entry plTeste',
                '\tvariables',
                '\t\tstruct p ; @type TTeste',
                '\t\tstruct v ; @type TTeste2',
                '\tendvariables',
                '\tv->nome = p->nome',
                'end',
            ],
            'plaintext'
        );

        const publisher = analyze(snapshot);

        assert.strictEqual(publisher.issues, undefined);
        assert.deepStrictEqual(publisher.clearedDocuments, [snapshot.document]);
    });

    test('publishes no issues when the document declares no struct types', async () => {
        const publisher = analyze(
            await createSnapshot([
                'entry plTeste',
                '\tvariables',
                '\t\tstring a',
                '\t\tnumeric b',
                '\tendvariables',
                '\ta = b',
                'end',
            ])
        );

        assert.deepStrictEqual(publisher.issues, []);
    });

    test('ignores blocks without any type annotation', async () => {
        const publisher = analyze(
            await createSnapshot([
                ...typeDefinitions,
                'entry plTeste',
                '\tvariables',
                '\t\tstring a',
                '\t\tnumeric b',
                '\tendvariables',
                '\ta = b',
                'end',
            ])
        );

        assert.deepStrictEqual(publisher.issues, []);
    });

    test('reports assigning a whole struct of another type', async () => {
        const publisher = await analyzeStatements(['v = p']);

        assert.deepStrictEqual(describeIssues(publisher), ['v:TTeste2 = p:TTeste']);
    });

    test('reports assigning a numeric member to a string variable', async () => {
        const publisher = await analyzeStatements(['vDsNome = p->idade']);

        assert.deepStrictEqual(describeIssues(publisher), ['vDsNome:string = p->idade:numeric']);
    });

    test('reports assigning a string member whose name differs only by case from a numeric one', async () => {
        const publisher = await analyzeStatements(['vNrIdade = vCase->id']);

        assert.deepStrictEqual(describeIssues(publisher), ['vNrIdade:numeric = vCase->id:string']);
    });

    test('does not report assigning the numeric member whose name differs only by case', async () => {
        const publisher = await analyzeStatements(['vNrIdade = vCase->Id']);

        assert.deepStrictEqual(publisher.issues, []);
    });

    test('resolves member paths with indexes', async () => {
        const publisher = await analyzeStatements(['c->tel{2}->numero = vNrIdade']);

        assert.deepStrictEqual(describeIssues(publisher), [
            'c->tel{2}->numero:string = vNrIdade:numeric',
        ]);
    });

    test('keeps strings inside indexes in the reported operands', async () => {
        const publisher = await analyzeStatements(['c->tel{$item("k", vL)}->numero = vNrIdade']);

        assert.deepStrictEqual(describeIssues(publisher), [
            'c->tel{$item("k", vL)}->numero:string = vNrIdade:numeric',
        ]);
    });

    test('accepts compatible assignments', async () => {
        const publisher = await analyzeStatements([
            'v->idade = p->idade',
            'c->peso = p->idade',
            'v = v2',
            'vQualquer = p->nome',
            'c->extra = p->nome',
            'vDsNome = p->nome',
        ]);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });

    test('ignores assignments with operands of unknown type', async () => {
        const publisher = await analyzeStatements([
            'semTipo = p',
            'v->nome = p->inexistente',
            'vNrIdade = "abc"',
            'vNrIdade = vDsNome + vDsNome',
            'vNrIdade = $func(vDsNome)',
            'v = $newstruct',
            'vNaoDeclarada = p->nome',
        ]);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });

    test('ignores comparisons and equal signs inside strings or comments', async () => {
        const publisher = await analyzeStatements([
            'if (v->nome = p->nome)',
            'endif',
            'if (v->nome == p->nome)',
            'endif',
            'vDsNome = "v->nome = p->nome"',
            '; v->nome = p->nome',
            'while (v->nome = p->nome)',
            'endwhile',
        ]);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });

    test('reports an assignment followed by a comment with the range ending at the source', async () => {
        const lines = [
            ...typeDefinitions,
            'entry plTeste',
            ...declarations,
            '\tv->nome = p->nome ; copy name',
            'end',
        ];
        const line = lines.indexOf('\tv->nome = p->nome ; copy name');

        const publisher = analyze(await createSnapshot(lines));

        assert.deepStrictEqual(describeIssues(publisher), ['v->nome:numeric = p->nome:string']);
        assert.ok(publisher.issues?.[0].range.isEqual(new vscode.Range(line, 1, line, 18)));
    });

    test('ignores assignments between plain primitive variables in an annotated block', async () => {
        const publisher = await analyzeStatements(['vDsNome = vNrIdade']);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });

    test('ignores a line that continues the previous statement', async () => {
        const publisher = await analyzeStatements(['vDsNome = "abc" %\\', 'v->nome = p->nome']);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });

    test('ignores an assignment on a line continued from a comment', async () => {
        const publisher = await analyzeStatements([
            '; exemplo comentado %\\',
            'v->idade = p->nome',
        ]);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });

    test('ignores an assignment continued from a trailing comment of a code line', async () => {
        const publisher = await analyzeStatements([
            'vDsNome = "abc" ; nota %\\',
            'v->idade = p->nome',
        ]);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });

    test('ignores an assignment continued from a comment whose marker is followed by another comment', async () => {
        const publisher = await analyzeStatements([
            '; exemplo %\\ ; detalhe',
            'v->idade = p->nome',
        ]);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });

    test('reports the assignment after a code line continued with a marker followed by a comment', async () => {
        const publisher = await analyzeStatements([
            'vDsNome = "abc" %\\ ; nota',
            '"def"',
            'v->idade = p->nome',
        ]);

        assert.deepStrictEqual(describeIssues(publisher), ['v->idade:numeric = p->nome:string']);
    });

    test('ignores a line that continues a statement whose marker is followed by a comment', async () => {
        const publisher = await analyzeStatements([
            'vDsNome = "abc" %\\ ; nota',
            'v->nome = p->nome',
        ]);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });

    test('reports the same assignment when it is not continued from a comment', async () => {
        const publisher = await analyzeStatements(['; exemplo comentado', 'v->idade = p->nome']);

        assert.deepStrictEqual(describeIssues(publisher), ['v->idade:numeric = p->nome:string']);
    });

    test('ignores conditions, inequality and statements with equal signs in arguments', async () => {
        const publisher = await analyzeStatements([
            'repeat',
            'until (v->nome = p->nome)',
            'if (vNrIdade = 1)',
            'elseif (v->nome = p->nome)',
            'endif',
            'v->nome != p->nome',
            'putitem/id vDsNome, "nome", p->nome = v->nome',
            'forlist/id vDsNome, vNrIdade in p->nome = v->nome',
            'endfor',
        ]);

        assert.deepStrictEqual(describeIssues(publisher), []);
    });
    test('does not resolve a primitive member to a type named after that primitive', async () => {
        const publisher = analyze(
            await createSnapshot([
                ';@type Numeric {',
                ';\tstring x',
                ';}',
                ';@type TPessoa {',
                ';\tnumeric idade',
                ';}',
                'entry plTeste',
                '\tvariables',
                '\t\tstruct vStc ;@type TPessoa',
                '\t\tnumeric vIdade',
                '\tendvariables',
                '\tvIdade = vStc->idade',
                'end',
            ])
        );

        assert.deepStrictEqual(describeIssues(publisher), []);
    });
});
