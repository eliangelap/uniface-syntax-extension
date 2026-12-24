import { variableRegex } from '../regExpConstants';
import { BlockCode } from './getBlockAroundPosition.use.case';
import { DeclaredItem } from './types/declaredModule';
import { ProcLinesScanner, scanProcLines } from '../util/procCodeScanner';
import { getTypeAnnotation, withTypeAnnotation } from './typeAnnotation';

export interface DeclaredVariable extends DeclaredItem {
    dataType: string;
    typeAnnotation?: string;
}

export class GetVariablesFromBlock {
    constructor(private readonly scanLines: ProcLinesScanner = scanProcLines) {}

    public execute = (block: BlockCode): DeclaredVariable[] => {
        let inVariableBlock = false;
        const variables: DeclaredVariable[] = [];
        const blockStartLine = block.startLine;

        const scannedLines = this.scanLines(block.lines);

        for (let i = 0; i < scannedLines.length; i++) {
            const line = scannedLines[i].code.trim();
            if (/^variables\b(?:\s*;.*)?$/i.test(line)) {
                inVariableBlock = true;
                continue;
            }

            if (!inVariableBlock) {
                continue;
            }

            if (/^endvariables\b(?:\s*;.*)?$/i.test(line)) {
                break;
            }

            variables.push(
                ...this.extractVariables(
                    line,
                    blockStartLine + i,
                    getTypeAnnotation(scannedLines[i].comment)
                )
            );
        }

        return variables;
    };

    private readonly extractVariables = (
        codeLine: string,
        lineNumber: number,
        typeAnnotation: string | undefined
    ): DeclaredVariable[] => {
        const variables: DeclaredVariable[] = [];
        const declaration = codeLine.split(';', 1)[0].trim();
        const varMatch = new RegExp(`^${variableRegex}`, 'i').exec(declaration);

        if (!varMatch) {
            return variables;
        }

        const variableNames = declaration
            .slice(varMatch[1].length)
            .split(',')
            .map((name) => name.trim())
            .filter((name) => /^\w+$/.test(name));

        for (const name of variableNames) {
            variables.push(
                withTypeAnnotation(
                    { dataType: varMatch[1], name, line: lineNumber },
                    typeAnnotation
                )
            );
        }

        return variables;
    };
}
