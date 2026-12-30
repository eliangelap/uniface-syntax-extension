import { variableTypes } from '../regExpConstants';
import { CodeAnalyzer } from '../util/codeAnalyzer.use.case';
import { BlockCode } from './getBlockAroundPosition.use.case';
import { DeclaredVariable } from './getVariablesFromBlock.use.case';
import { getTypeAnnotation, withTypeAnnotation } from './typeAnnotation';
import { ProcLinesScanner, scanProcLines } from '../util/procCodeScanner';

export type ParameterDirection = 'in' | 'out' | 'inout';

export interface DeclaredParameter extends DeclaredVariable {
    direction: ParameterDirection;
}

const parameterRegex = new RegExp(
    String.raw`^(?:(${variableTypes.join('|')})\s+)?(\w+|\$[a-z]\w{0,31}\$)\s*:\s*(in|out|inout)\b`,
    'i'
);

export class GetParametersFromBlock {
    constructor(private readonly scanLines: ProcLinesScanner = scanProcLines) {}

    public execute = (block: BlockCode): DeclaredParameter[] => {
        const parameters: DeclaredParameter[] = [];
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

            const [, dataType = '', name, direction] = parameterMatch;
            if (!dataType && !name.startsWith('$')) {
                continue;
            }

            parameters.push(
                withTypeAnnotation(
                    {
                        dataType,
                        name,
                        line: block.startLine + i,
                        direction: direction.toLowerCase() as ParameterDirection,
                    },
                    getTypeAnnotation(scannedLines[i].comment)
                )
            );
        }

        return parameters;
    };
}
