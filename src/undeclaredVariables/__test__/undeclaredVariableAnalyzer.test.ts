import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { BlockCode } from '../../code/getBlockAroundPosition.use.case';
import { DeclaredVariable } from '../../code/getVariablesFromBlock.use.case';
import { UndeclaredVariableAnalyzer } from '../undeclaredVariableAnalyzer';
import { UndeclaredVariablesDiagnosticPublisherContract } from '../undeclaredVariablesDiagnosticPublisher';
import { UndeclaredVariableUsage } from '../undeclaredVariableUsageAnalyzer';

class DiagnosticPublisherStub implements UndeclaredVariablesDiagnosticPublisherContract {
    public usages: UndeclaredVariableUsage[] | undefined;
    public clearedDocuments: vscode.TextDocument[] = [];

    public publish(_document: vscode.TextDocument, usages: UndeclaredVariableUsage[]): void {
        this.usages = usages;
    }

    public clear(document: vscode.TextDocument): void {
        this.clearedDocuments.push(document);
    }

    public dispose(): void {}
}

suite('UndeclaredVariableAnalyzer', () => {
    test('does not declare a bare local through a component parameter', async () => {
        const document = await vscode.workspace.openTextDocument({
            language: 'uniface',
            content: [
                'entry sample',
                'params',
                '$textoResumo$ : out',
                'endparams',
                '$textoResumo$ = $$global',
                'return textoResumo',
                'end',
            ].join('\n'),
        });
        const publisher = new DiagnosticPublisherStub();
        new UndeclaredVariableAnalyzer(publisher).analyzeDocument(document);

        assert.deepStrictEqual(publisher.usages?.map((usage) => usage.name), ['textoResumo']);
    });

    test('considers parameters declared before publishing diagnostics', async () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'params',
                '    string parameter : in',
                'endparams',
                'result = parameter',
                'end',
            ],
        };
        const document = await vscode.workspace.openTextDocument({
            content: block.lines.join('\n'),
            language: 'uniface',
        });
        const publisher = new DiagnosticPublisherStub();
        const parameters: DeclaredVariable[] = [{ name: 'parameter', dataType: 'string', line: 2 }];
        const analyzer = new UndeclaredVariableAnalyzer(publisher, undefined, {
            getBlocks: () => [block],
            getVariables: () => [],
            getParameters: () => parameters,
        });

        analyzer.analyzeDocument(document);

        assert.deepStrictEqual(publisher.usages?.map((usage) => usage.name), ['result']);
    });

    test('publishes diagnostics from every block in the document', async () => {
        const firstBlock: BlockCode = {
            text: '',
            startLine: 0,
            lines: ['entry first', 'firstResult = 1', 'end'],
        };
        const secondBlock: BlockCode = {
            text: '',
            startLine: 3,
            lines: ['operation second', 'secondResult = 1', 'end'],
        };
        const document = await vscode.workspace.openTextDocument({
            content: [...firstBlock.lines, ...secondBlock.lines].join('\n'),
            language: 'uniface',
        });
        const publisher = new DiagnosticPublisherStub();
        const analyzer = new UndeclaredVariableAnalyzer(publisher, undefined, {
            getBlocks: () => [firstBlock, secondBlock],
            getVariables: () => [],
            getParameters: () => [],
        });

        analyzer.analyzeDocument(document);

        assert.deepStrictEqual(publisher.usages?.map((usage) => usage.name), [
            'firstResult',
            'secondResult',
        ]);
    });

    test('ignores function calls regardless of where they are declared', async () => {
        const callerBlock: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry caller',
                'resultData->downloadUrl = GETSAMPLEURL() + noReturnFunction()',
                'end',
            ],
        };
        const returnValueFunctionBlock: BlockCode = {
            text: '',
            startLine: 3,
            lines: ['entry getSampleUrl', 'returns string', 'return ""', 'end'],
        };
        const noReturnFunctionBlock: BlockCode = {
            text: '',
            startLine: 7,
            lines: ['entry noReturnFunction', 'return 0', 'end'],
        };
        const document = await vscode.workspace.openTextDocument({
            content: [
                ...callerBlock.lines,
                ...returnValueFunctionBlock.lines,
                ...noReturnFunctionBlock.lines,
            ].join('\n'),
            language: 'uniface',
        });
        const publisher = new DiagnosticPublisherStub();
        const analyzer = new UndeclaredVariableAnalyzer(publisher, undefined, {
            getBlocks: () => [callerBlock, returnValueFunctionBlock, noReturnFunctionBlock],
            getVariables: (block) =>
                block === callerBlock
                    ? [{ name: 'resultData', dataType: 'struct', line: 1 }]
                    : [],
            getParameters: () => [],
        });

        analyzer.analyzeDocument(document);

        assert.deepStrictEqual(publisher.usages, []);
    });

    test('ignores extraction parameters from declared parameters', async () => {
        const block: BlockCode = {
            text: '',
            startLine: 0,
            lines: [
                'entry sample',
                'params',
                'numeric numericParameter :in',
                'endparams',
                'result = numericParameter[1:4] + numericParameter[5:8]',
                'end',
            ],
        };
        const document = await vscode.workspace.openTextDocument({
            content: block.lines.join('\n'),
            language: 'uniface',
        });
        const publisher = new DiagnosticPublisherStub();
        const analyzer = new UndeclaredVariableAnalyzer(publisher, undefined, {
            getBlocks: () => [block],
            getVariables: () => [{ name: 'result', dataType: 'numeric', line: 4 }],
            getParameters: () => [{ name: 'numericParameter', dataType: 'numeric', line: 2 }],
        });

        analyzer.analyzeDocument(document);

        assert.deepStrictEqual(publisher.usages, []);
    });

    test('skips analysis when a block END is missing', async () => {
        const document = await vscode.workspace.openTextDocument({
            content: 'entry incomplete\nresult = undeclaredValue',
            language: 'uniface',
        });
        const publisher = new DiagnosticPublisherStub();
        const analyzer = new UndeclaredVariableAnalyzer(publisher, undefined, {
            getBlocks: () => {
                throw new Error('The block analyzer must not run');
            },
            getVariables: () => [],
            getParameters: () => [],
        });

        analyzer.analyzeDocument(document);

        assert.deepStrictEqual(publisher.clearedDocuments, [document]);
        assert.strictEqual(publisher.usages, undefined);
    });
});
