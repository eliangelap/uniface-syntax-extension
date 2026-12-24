export interface StructTypeMember {
    name: string;
    dataType: string;
    isOptional: boolean;
    isArray: boolean;
    line: number;
}

export interface StructType {
    name: string;
    members: StructTypeMember[];
    line: number;
}

export class StructTypeRegistry {
    private readonly types = new Map<string, StructType>();

    add(type: StructType): void {
        const key = type.name.toLowerCase();
        if (!this.types.has(key)) {
            this.types.set(key, type);
        }
    }

    get(name: string): StructType | undefined {
        return this.types.get(name.toLowerCase());
    }

    has(name: string): boolean {
        return this.types.has(name.toLowerCase());
    }

    getAll(): StructType[] {
        return [...this.types.values()];
    }
}

/** Member names are case-sensitive in Uniface. */
export function getMember(type: StructType, name: string): StructTypeMember | undefined {
    return type.members.find((member) => member.name === name);
}
