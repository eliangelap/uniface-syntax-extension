import * as vscode from 'vscode';
import { AnalyzedBlock, DocumentAnalysisSnapshot } from '../util/documentAnalysisSnapshot';
import { hasCodeLineContinuation } from '../util/procCodeScanner';
import { resolveOperandType, type OperandType } from './operandTypeResolver';
import type { StructTypeRegistry } from './structType';
import { StructTypeDefinitionParser } from './structTypeDefinitionParser';
import { areTypesCompatible, formatOperandType } from './typeCompatibility';
import {
    TypeMismatchDiagnosticPublisher,
    TypeMismatchDiagnosticPublisherContract,
    TypeMismatchIssue,
} from './typeMismatchDiagnosticPublisher';

const OPTIONAL_INDEX = String.raw`(?:\s*\{[^{}]*\})?`;
const OPERAND = String.raw`\$?\w+\$?${OPTIONAL_INDEX}(?:\s*->\s*\w+${OPTIONAL_INDEX})*`;
/**
 * `<operand> = <rest>` on a line whose strings and comments are already masked.
 * Anchoring the target as a plain operand excludes statements that start with a
 * keyword (`if (...)`, `while`, `for`...) and declarations (`string name`), while
 * `(?!=)` keeps `==` out. The source is resolved later and anything that is not
 * a plain operand resolves to an unknown type.
 */
const ASSIGNMENT = new RegExp(String.raw`^(\s*)(${OPERAND})\s*=(?!=)\s*(\S(?:.*\S)?)\s*$`);

const MEMBER_ACCESS = /->/;

interface Assignment {
    /** Operands as masked code, used for type resolution. */
    target: string;
    source: string;
    /** Operands as written, used in the message. */
    rawTarget: string;
    rawSource: string;
    start: number;
    end: number;
}

export class TypeMismatchAnalyzer implements vscode.Disposable {
    constructor(
        private readonly publisher: TypeMismatchDiagnosticPublisherContract =
            new TypeMismatchDiagnosticPublisher()
    ) {}

    public analyzeSnapshot(snapshot: DocumentAnalysisSnapshot): void {
        const { document, missingBlockEnds } = snapshot;
        if (document.languageId !== 'uniface' || missingBlockEnds.length > 0) {
            this.publisher.clear(document);
            return;
        }

        const registry = new StructTypeDefinitionParser().execute(snapshot.lines);
        if (registry.getAll().length === 0) {
            this.publisher.publish(document, []);
            return;
        }

        const issues = snapshot.blocks.flatMap((block) =>
            this.findIssues(block, snapshot, registry)
        );
        this.publisher.publish(snapshot.document, issues);
    }

    public clearDiagnostics(document: vscode.TextDocument): void {
        this.publisher.clear(document);
    }

    public dispose(): void {
        this.publisher.dispose();
    }

    private findIssues(
        block: AnalyzedBlock,
        snapshot: DocumentAnalysisSnapshot,
        registry: StructTypeRegistry
    ): TypeMismatchIssue[] {
        const variables = [...block.parameters, ...block.variables];
        if (!variables.some((variable) => variable.typeAnnotation)) {
            return [];
        }

        const issues: TypeMismatchIssue[] = [];

        for (let index = 0; index < block.lines.length; index++) {
            const line = block.startLine + index;
            if (this.continuesPreviousLine(snapshot.codeLines, line)) {
                continue;
            }

            const assignment = this.parseAssignment(snapshot.codeLines[line], snapshot.lines[line]);
            if (!assignment) {
                continue;
            }

            const targetType = resolveOperandType(assignment.target, variables, registry);
            const sourceType = resolveOperandType(assignment.source, variables, registry);
            if (
                targetType &&
                sourceType &&
                this.involvesStructTyping(assignment, targetType, sourceType) &&
                !areTypesCompatible(targetType, sourceType)
            ) {
                issues.push({
                    target: assignment.rawTarget,
                    source: assignment.rawSource,
                    targetType: formatOperandType(targetType),
                    sourceType: formatOperandType(sourceType),
                    range: new vscode.Range(line, assignment.start, line, assignment.end),
                });
            }
        }

        return issues;
    }

    /**
     * Reads the masked line so a marker inside a string is not taken as a continuation;
     * a comment after the marker is already masked, and a continued comment line is fully masked.
     */
    private continuesPreviousLine(codeLines: string[], line: number): boolean {
        return line > 0 && hasCodeLineContinuation(codeLines[line - 1]);
    }

    /** Plain primitive-to-primitive assignments are outside the scope of `;@type`. */
    private involvesStructTyping(
        assignment: Assignment,
        targetType: OperandType,
        sourceType: OperandType
    ): boolean {
        return (
            MEMBER_ACCESS.test(assignment.target) ||
            MEMBER_ACCESS.test(assignment.source) ||
            targetType.kind === 'struct' ||
            sourceType.kind === 'struct'
        );
    }

    /**
     * Matches on the masked line and also reads the operands from the raw line
     * (masking keeps columns), so strings inside indexes stay in the message.
     */
    private parseAssignment(codeLine: string, rawLine: string): Assignment | undefined {
        const match = ASSIGNMENT.exec(codeLine);
        if (!match) {
            return undefined;
        }

        const [, indentation, target, source] = match;
        const start = indentation.length;
        const end = match[0].trimEnd().length;
        return {
            target,
            source,
            rawTarget: rawLine.slice(start, start + target.length),
            rawSource: rawLine.slice(end - source.length, end),
            start,
            end,
        };
    }
}
