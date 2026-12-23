import * as vscode from 'vscode';
import { getGotoTarget, getLabelDeclaration } from '../util/labelSyntax';
import { getLogicalProcCodeLines, getPhysicalRange } from '../util/logicalProcCode';
import { BlockCode } from '../code/getBlockAroundPosition.use.case';
import { DeclaredVariable } from '../code/getVariablesFromBlock.use.case';
import { GetStatementList } from '../code/getStatementList.use.case';
import { variableTypes } from '../regExpConstants';
import { ExtractionParameterValidator } from './extractionParameterValidator';
import { ProcCodeSanitizer } from './procCodeSanitizer';
import { StatementContextAnalyzer } from './statementContextAnalyzer';
import { UndeclaredVariableUsage } from './undeclaredVariableUsage';
import { unknownLabelDiagnosticCode } from './undeclaredVariablesDiagnosticPublisher';

export { UndeclaredVariableUsage } from './undeclaredVariableUsage';

export class UndeclaredVariableUsageAnalyzer {
    private readonly statements = new Set(
        new GetStatementList().execute().map((statement) => statement.name.toLowerCase())
    );

    private readonly ignoredWords = new Set(
        [...this.statements, ...variableTypes, 'in', 'inout', 'out', 'true', 'false', 'null'].map(
            (word) => word.toLowerCase()
        )
    );

    private readonly sanitizer = new ProcCodeSanitizer();
    private readonly extractionParameterValidator = new ExtractionParameterValidator();
    private readonly statementContextAnalyzer = new StatementContextAnalyzer(this.statements);

    public getUndeclaredUsages(
        block: BlockCode,
        declaredNames: Iterable<string>,
        declaredVariables: Iterable<DeclaredVariable> = []
    ): UndeclaredVariableUsage[] {
        const declared = new Set([...declaredNames].map((name) => name.toLowerCase()));
        const usages: UndeclaredVariableUsage[] = [];
        const logicalLines = getLogicalProcCodeLines(block.lines);
        const sourceLines = logicalLines.map((line) => line.text);
        const sanitizedLines = this.sanitizer.sanitizeLines(sourceLines);
        const interpolatedVariables = this.sanitizer.getInterpolatedVariables(sourceLines);
        const labels = this.getLabels(sanitizedLines);
        let isInsideDeclaration = false;

        this.addDefinedConstants(sanitizedLines, declared);
        this.statementContextAnalyzer.reset();

        for (let lineIndex = 0; lineIndex < logicalLines.length; lineIndex++) {
            const sanitizedLine = sanitizedLines[lineIndex];
            const trimmedLine = sanitizedLine.trim();

            if (/^(params|variables)\b(?:\s*;.*)?$/i.test(trimmedLine)) {
                isInsideDeclaration = true;
                continue;
            }

            if (/^(endparams|endvariables)\b(?:\s*;.*)?$/i.test(trimmedLine)) {
                isInsideDeclaration = false;
                continue;
            }

            if (
                isInsideDeclaration ||
                /^(entry|operation|trigger|function)\b/i.test(trimmedLine) ||
                /^#(?:include|define|startdefine|enddefine)\b/i.test(trimmedLine)
            ) {
                continue;
            }

            this.addUnknownGotoUsage(sanitizedLine, block.startLine + lineIndex, labels, usages);
            this.addInterpolatedVariableUsages(
                interpolatedVariables[lineIndex],
                block.startLine + lineIndex,
                declared,
                usages
            );

            const statementContext = this.statementContextAnalyzer.analyze(sanitizedLine);
            const extractionMask = this.extractionParameterValidator.validate(
                statementContext.code,
                declaredVariables
            );
            this.addTokenUsages(
                extractionMask.code,
                block.startLine + lineIndex,
                declared,
                statementContext.ignoredTokenStarts,
                usages
            );
        }

        return usages.flatMap((usage) => {
            const { start, end } = usage.range;
            const logical = logicalLines[start.line - block.startLine];
            const range = getPhysicalRange(logical, start.character, end.character);
            if (!range) {
                return [];
            }
            const { start: physicalStart, end: physicalEnd } = range;
            return [{
                ...usage,
                range: new vscode.Range(
                    block.startLine + physicalStart.line,
                    physicalStart.start,
                    block.startLine + physicalEnd.line,
                    physicalEnd.start
                ),
            }];
        });
    }

    private addInterpolatedVariableUsages(
        variables: ReadonlyArray<{ name: string; start: number }>,
        line: number,
        declared: ReadonlySet<string>,
        usages: UndeclaredVariableUsage[]
    ): void {
        for (const variable of variables) {
            if (
                declared.has(variable.name.toLowerCase()) ||
                this.ignoredWords.has(variable.name.toLowerCase())
            ) {
                continue;
            }

            usages.push({
                name: variable.name,
                range: new vscode.Range(
                    line,
                    variable.start,
                    line,
                    variable.start + variable.name.length
                ),
            });
        }
    }

    private addTokenUsages(
        code: string,
        line: number,
        declared: ReadonlySet<string>,
        ignoredTokenStarts: ReadonlySet<number>,
        usages: UndeclaredVariableUsage[]
    ): void {
        const tokenRegex = /\b[A-Za-z_]\w*\b/g;
        let match: RegExpExecArray | null;

        while ((match = tokenRegex.exec(code)) !== null) {
            const name = match[0];
            const isFunctionCall = /^\s*\(/.test(code.slice(match.index + name.length));
            if (
                code[match.index - 1] === '$' ||
                ignoredTokenStarts.has(match.index) ||
                declared.has(name.toLowerCase()) ||
                isFunctionCall ||
                this.ignoredWords.has(name.toLowerCase())
            ) {
                continue;
            }

            usages.push({
                name,
                range: new vscode.Range(line, match.index, line, match.index + name.length),
            });
        }
    }

    private addDefinedConstants(lines: string[], declared: Set<string>): void {
        for (const line of lines) {
            const definition = /^\s*#define\s+([A-Za-z_]\w*)\b/i.exec(line);
            if (definition) {
                declared.add(definition[1].toLowerCase());
            }
        }
    }

    private getLabels(lines: readonly string[]): Set<string> {
        const labels = new Set<string>();

        for (const line of lines) {
            const label = getLabelDeclaration(line);
            if (label) {
                labels.add(label.name.toLowerCase());
            }
        }

        return labels;
    }

    private addUnknownGotoUsage(
        code: string,
        line: number,
        labels: ReadonlySet<string>,
        usages: UndeclaredVariableUsage[]
    ): void {
        const goto = getGotoTarget(code);
        if (!goto || labels.has(goto.name.toLowerCase())) {
            return;
        }

        const labelStart = goto.start;
        usages.push({
            name: goto.name,
            range: new vscode.Range(line, labelStart, line, labelStart + goto.name.length),
            message: `Label "${goto.name}" is not declared in this block.`,
            diagnosticCode: unknownLabelDiagnosticCode,
        });
    }
}
