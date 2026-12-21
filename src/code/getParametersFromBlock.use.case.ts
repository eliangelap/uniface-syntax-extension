import { variableRegex } from '../regExpConstants';
import { CodeAnalyzer } from '../util/codeAnalyzer.use.case';
import { BlockCode } from './getBlockAroundPosition.use.case';
import { DeclaredVariable } from './getVariablesFromBlock.use.case';
import { getTypeAnnotation, withTypeAnnotation } from './typeAnnotation';
import { ProcLinesScanner, scanProcLines } from '../util/procCodeScanner';

export class GetParametersFromBlock {
    constructor(private readonly scanLines: ProcLinesScanner = scanProcLines) {}

    public execute = (block: BlockCode): DeclaredVariable[] => {
        const parameters: DeclaredVariable[] = [];
        const parameterRegex = RegExp(`^${variableRegex}\\s*:\\s*(in|out|inout)\\b`, 'i');
        let inParametersBlock = false;

        const scannedLines = this.scanLines(block.lines);

        for (let i = 0; i < scannedLines.length; i++) {
            const lineText = scannedLines[i].code.trim();

            if (CodeAnalyzer.isLineCommented(lineText)) {
                continue;
            }

            if (/^params\b(?:\s*;.*)?$/i.test(lineText)) {
                inParametersBlock = true;
                continue;
            }

            if (!inParametersBlock) {
                continue;
            }

            if (/^endparams\b(?:\s*;.*)?$/i.test(lineText)) {
                break;
            }

            const parameterMatch = parameterRegex.exec(lineText);
            if (!parameterMatch) {
                continue;
            }

            parameters.push(
                withTypeAnnotation(
                    {
                        dataType: parameterMatch[1],
                        name: parameterMatch[2],
                        line: block.startLine + i,
                    },
                    getTypeAnnotation(scannedLines[i].comment)
                )
            );
        }

        return parameters;
    };
}
