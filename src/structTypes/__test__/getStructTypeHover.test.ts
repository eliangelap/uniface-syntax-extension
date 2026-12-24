import * as assert from 'node:assert';
import * as vscode from 'vscode';
import type { DeclaredVariable } from '../../code/getVariablesFromBlock.use.case';
import { GetStructTypeHover } from '../getStructTypeHover';

const typeDefinitions = [
    ';@type TEndereco {',
    ';    string cidade',
    ';    string? uf',
    ';}',
    ';@type TTelefone {',
    ';    string numero',
    ';}',
    ';@type TStcInPessoa {',
    ';    string nm_pessoa',
    ';    numeric nr_idade',
    ';    string? genero',
    ';    TEndereco endereco',
    ';    TTelefone[] telefones',
    ';}',
];

const pessoaTypeFormat = [
    'TStcInPessoa {',
    '    string      nm_pessoa',
    '    numeric     nr_idade',
    '    string?     genero',
    '    TEndereco   endereco',
    '    TTelefone[] telefones',
    '}',
];

const declaredVariables: DeclaredVariable[] = [
    { name: 'vStcPessoa', dataType: 'struct', line: 0, typeAnnotation: 'TStcInPessoa' },
    { name: 'vPlain', dataType: 'struct', line: 0 },
    { name: 'vMissing', dataType: 'struct', line: 0, typeAnnotation: 'TMissing' },
];

function codeBlock(lines: string[]): string {
    return ['```uniface', ...lines, '```'].join('\n');
}

function hoverAt(
    codeLine: string,
    word: string,
    options: { linesBefore?: string[]; variables?: DeclaredVariable[]; types?: string[] } = {}
): string | undefined {
    const documentLines = [
        ...(options.types ?? typeDefinitions),
        ...(options.linesBefore ?? []),
        codeLine,
    ];
    const character = codeLine.indexOf(word) + 1;
    assert.ok(character > 0, `word "${word}" not found in "${codeLine}"`);
    return new GetStructTypeHover().execute(
        documentLines,
        new vscode.Position(documentLines.length - 1, character),
        options.variables ?? declaredVariables
    );
}

suite('GetStructTypeHover', () => {
    test('should show the declaration and type format over an annotated struct variable', () => {
        assert.strictEqual(
            hoverAt('vStcPessoa->nm_pessoa = "x"', 'vStcPessoa'),
            codeBlock(['struct vStcPessoa ;@type TStcInPessoa', ...pessoaTypeFormat])
        );
    });

    test('should show the member type and its type format over a struct member', () => {
        assert.strictEqual(
            hoverAt('x = vStcPessoa->endereco->cidade', 'endereco'),
            codeBlock([
                'endereco: TEndereco',
                'TEndereco {',
                '    string  cidade',
                '    string? uf',
                '}',
            ])
        );
    });

    test('should show only the member type when it is not a registered type', () => {
        assert.strictEqual(
            hoverAt('x = vStcPessoa->genero', 'genero'),
            codeBlock(['genero: string?'])
        );
    });

    test('should mark array members and resolve a member after an indexed path', () => {
        assert.strictEqual(
            hoverAt('x = vStcPessoa->telefones', 'telefones'),
            codeBlock(['telefones: TTelefone[]', 'TTelefone {', '    string numero', '}'])
        );
        assert.strictEqual(
            hoverAt('x = vStcPessoa->telefones{2}->numero', 'numero'),
            codeBlock(['numero: string'])
        );
    });

    test('should resolve variables and types case-insensitively', () => {
        assert.strictEqual(
            hoverAt('x = VSTCPESSOA->endereco->cidade', 'cidade'),
            codeBlock(['cidade: string'])
        );
        assert.strictEqual(
            hoverAt('VSTCPESSOA->x', 'VSTCPESSOA'),
            codeBlock(['struct vStcPessoa ;@type TStcInPessoa', ...pessoaTypeFormat])
        );
    });

    test('should resolve members case-sensitively', () => {
        assert.strictEqual(hoverAt('x = vStcPessoa->ENDERECO->Cidade', 'Cidade'), undefined);
    });

    test('should format a recursive type without expanding it again', () => {
        const types = [';@type TNode {', ';    string nome', ';    TNode? filho', ';}'];
        const variables: DeclaredVariable[] = [
            { name: 'vNode', dataType: 'struct', line: 0, typeAnnotation: 'TNode' },
        ];

        assert.strictEqual(
            hoverAt('x = vNode->filho->filho', 'filho', { types, variables }),
            codeBlock(['filho: TNode?', 'TNode {', '    string nome', '    TNode? filho', '}'])
        );
    });

    test('should show the hover for an annotated struct parameter', () => {
        const variables: DeclaredVariable[] = [
            { name: 'pStc', dataType: 'struct', line: 0, typeAnnotation: 'TTelefone' },
        ];

        assert.strictEqual(
            hoverAt('pStc->numero = 1', 'pStc', { variables }),
            codeBlock(['struct pStc ;@type TTelefone', 'TTelefone {', '    string numero', '}'])
        );
    });

    test('should return undefined for a struct without type annotation', () => {
        assert.strictEqual(hoverAt('vPlain->x = 1', 'vPlain'), undefined);
    });

    test('should return undefined when the annotated type is not registered', () => {
        assert.strictEqual(hoverAt('vMissing->x = 1', 'vMissing'), undefined);
    });

    test('should return undefined for a member that does not exist', () => {
        assert.strictEqual(hoverAt('x = vStcPessoa->inexistente', 'inexistente'), undefined);
    });

    test('should return undefined for a member of a non-struct member', () => {
        assert.strictEqual(hoverAt('x = vStcPessoa->genero->sub', 'sub'), undefined);
    });

    test('should show the variable hover when it is used without member access', () => {
        const expected = codeBlock(['struct vStcPessoa ;@type TStcInPessoa', ...pessoaTypeFormat]);

        assert.strictEqual(hoverAt('vStcPessoa = $newstruct', 'vStcPessoa'), expected);
        assert.strictEqual(hoverAt('call x(vStcPessoa)', 'vStcPessoa'), expected);
    });

    test('should show the variable hover on its declaration line', () => {
        assert.strictEqual(
            hoverAt('        struct vStcPessoa ;@type TStcInPessoa', 'vStcPessoa'),
            codeBlock(['struct vStcPessoa ;@type TStcInPessoa', ...pessoaTypeFormat])
        );
    });

    test('should show the parameter hover on its declaration line', () => {
        const variables: DeclaredVariable[] = [
            { name: 'pStc', dataType: 'struct', line: 0, typeAnnotation: 'TTelefone' },
        ];

        assert.strictEqual(
            hoverAt('        struct pStc : in ;@type TTelefone', 'pStc', { variables }),
            codeBlock(['struct pStc ;@type TTelefone', 'TTelefone {', '    string numero', '}'])
        );
    });

    test('should return undefined for a word that is not an annotated struct variable', () => {
        assert.strictEqual(hoverAt('call x(vStcPessoa)', 'call'), undefined);
        assert.strictEqual(hoverAt('vPlain = $newstruct', 'vPlain'), undefined);
        assert.strictEqual(hoverAt('x = vStcPessoa->genero', 'x'), undefined);
    });

    test('should not treat a member with the variable name as the variable', () => {
        assert.strictEqual(hoverAt('x = vStcPessoa->vStcPessoa', '>vStcPessoa'), undefined);
    });

    test('should return undefined for the variable name inside a string or comment', () => {
        assert.strictEqual(hoverAt('x = "vStcPessoa"', 'vStcPessoa'), undefined);
        assert.strictEqual(hoverAt('x = 1 ; vStcPessoa', 'vStcPessoa'), undefined);
    });

    test('should return undefined inside a string', () => {
        assert.strictEqual(hoverAt('x = "vStcPessoa->genero"', 'genero'), undefined);
    });

    test('should return undefined inside a comment', () => {
        assert.strictEqual(hoverAt('x = 1 ; vStcPessoa->genero', 'genero'), undefined);
    });

    test('should return undefined inside a string continued from the previous line', () => {
        assert.strictEqual(
            hoverAt('vStcPessoa->genero"', 'genero', { linesBefore: ['x = "abc%\\'] }),
            undefined
        );
    });

    test('should return undefined inside blockdata', () => {
        assert.strictEqual(
            hoverAt('vStcPessoa->genero', 'genero', { linesBefore: ['vBlock: blockdata ~'] }),
            undefined
        );
    });
});
