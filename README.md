# Uniface ProcScript Tools

A Visual Studio Code extension for Uniface and ProcScript files. It adds language support for `.uniface` and `.proc` files, plus editor tools for authoring, navigation, formatting, GOLD characters, code assistance, and diagnostics.

## Features

### Language support

- Syntax highlighting through the `source.uniface` grammar.
- Recognition of `.uniface` and `.proc` files as the **Uniface** language.
- Language configuration for comments, single- and double-quoted strings, constants, directives, declarations, ProcScript statements, bracket matching, and automatic closing pairs.
- Code formatting through VS Code's **Format Document** command. It normalizes indentation for control structures (`if`, loops, `try`, `selectcase`, and their branches), continuations, comments, `#define` directives, and blank lines; it preserves `blockdata` contents.
- Formatting is deliberately skipped when an `entry` or `operation` has a missing `END`, preserving the source until its structure is corrected.

### Completion and signature help

- Context-aware completion avoids comments and `blockdata` sections.
- Completion for `entry` declarations after `call`, including inline calls.
- Completion for ProcScript statements, plus parameters and variables declared in the current block.
- Completion for built-in ProcScript functions when typing `$`, with a link to the official documentation and a deprecation indicator where applicable.
- Signature help for built-in ProcScript functions and called entries, including their parameters and the active argument.

- Member completion after `->` and hover information for `struct` parameters and variables typed with `;@type` comments (see [Struct typing](#struct-typing)).

#### Struct typing

Describe the shape of a struct with a `;@type` comment block anywhere in the file, then
annotate `struct` parameters or variables with `;@type <Name>` at the end of the
declaration line. Everything lives in comments, so the Uniface compiler ignores it.

```uniface
;@type TStcInPessoa {
;    string      nm_pessoa
;    numeric     nr_idade
;    string?     genero          ; optional member
;    TEndereco   endereco        ; nested type
;    TTelefone[] telefones       ; repeated member, accessed as ->telefones{N}
;}

entry sampleEntry
    params
        struct pStcEntrada : in   ;@type TStcInPessoa
    endparams
    variables
        struct vStcPessoa         ;@type TStcInPessoa
    endvariables

    vStcPessoa = pStcEntrada ; then type vStcPessoa-> to list its members
end
```

- Member types are Uniface data types (`number` is accepted as an alias of `numeric`) or
  the name of another `;@type`. `?` marks an optional member and `[]` a repeated one.
- Typing `->` after an annotated struct suggests only the members of its type, following
  nested paths and indexes such as `vStc->telefones{2}->`.
- Hovering an annotated struct or a member in a `->` path shows its type and members.
- Type and variable names are case-insensitive; member names are case-sensitive, as in
  Uniface. Types are scoped to the current file; a type block without the closing `;}` is
  ignored.
- Type names cannot be Uniface data types or the `number` alias.
- Inside a type block, any comment line with two words is read as a member. Use `;;` for
  notes in the body, for example `;; optional fields`.
- Simple assignments that involve a typed struct report an error when the types do not
  match, for example `vStc->nr_idade = pStc->nm_pessoa` (`numeric` × `string`) or a whole
  struct assigned to a struct of another `;@type`. `numeric` and `float` are compatible,
  `any` accepts anything, and expressions, literals, function calls, and unknown types are
  not checked.

### Navigation and explorer

- Go to Definition for entries referenced by `call` (case-insensitive, and ignored inside comments, strings, and `blockdata`).
- A dedicated **Uniface** activity-bar view that lists declared `trigger`, `operation`, `entry`, and `function` modules.
- The module list refreshes as the document changes; select an item to jump to its declaration.

### Rename Symbol

In a `.uniface` or `.proc` file, place the cursor on a local variable or parameter and press **F2** or right-click and choose **Rename Symbol**. You can start from its declaration, a reference, or an interpolation in a single- or double-quoted string. Enter the new name and press **Enter** to apply it. VS Code handles preview when available, cancellation, and undo.

For example, renaming `vNome` to `vNomePessoa` also changes `message "Hello %%VNOME%%%"` to `message "Hello %%vNomePessoa%%%"`. Literal text, comments, and struct members stay unchanged.

Rename matches names case-insensitively within the current `operation`, `entry`, `function`, or `trigger`. It requires a complete block and a unique local declaration in `variables` or `params`. The new name must be a valid identifier and cannot be reserved or conflict with another local variable or parameter. Case-only changes are allowed.

### Authoring assistance

- **Uniface: Create new Entry** prompts for a valid name and inserts a documented, editable entry template with parameters, variables, error handling, and a return.
- **Uniface: Create new Operation** provides the equivalent template for operations.
- Generated templates fill in the current user and date and support VS Code tab stops and placeholders.
- Diagnostics highlight variables declared in a block that are not read, and variables that are read before initialization or never initialized.
- Diagnostics identify variable usages that have not been declared. Quick fixes insert them in the appropriate block either as a variable or a parameter; the type (and, for parameters, direction) is chosen interactively.
- Extraction parameters for `date`, `time`, `datetime`, `numeric`, and `string` values, including `$date`, `$clock`, and `$datim`, are ignored by undeclared-variable diagnostics.
- Diagnostics report a missing `END` for `entry` and `operation` blocks.
- Declaration validation reports duplicate parameter or variable names (case-insensitively) and a missing variable name between consecutive commas, such as `string texto,, texto2`.
- Analyses update when a Uniface document is opened or edited. Variable diagnostics and declaration validation are skipped while the document has a missing `END`, avoiding misleading results from an incomplete block.

#### Custom entry template

Customize the entry generated by **Uniface: Create new Entry** with the
`uniface.snippets.entryTemplate` setting. It is a free multiline text field, so line
breaks can be entered directly in the Settings editor.

```json
{
    "uniface.snippets.entryTemplate": "; Author: {{author}}\n; Date: {{date}}\nentry {{entryName}}\n    ${1:; Add your code here}\nend ;{{entryName}}"
}
```

Available placeholders are `{{entryName}}`, `{{author}}`, and `{{date}}`. VS Code snippet
placeholders such as `${1:default value}` are also supported.

#### Custom operation template

Customize the operation generated by **Uniface: Create new Operation** with the
`uniface.snippets.operationTemplate` setting. It is a free multiline text field, so line
breaks can be entered directly in the Settings editor. It supports `{{operationName}}`,
`{{author}}`, `{{date}}`, and VS Code snippet placeholders.

```json
{
    "uniface.snippets.operationTemplate": "; Author: {{author}}\noperation {{operationName}}\n    ${1:; Add your code here}\nend ;{{operationName}}"
}
```

#### Custom snippets

Three snippets are available anywhere in a Uniface file and can be edited in the
Settings editor (prefix and multiline body each): `wlent` (iterate entity occurrences),
`retv` (retrieve with error validation) and `stor` (store with error validation), through
`uniface.snippets.<id>.prefix` and `uniface.snippets.<id>.body`. Bodies use VS Code snippet
syntax (`${1:placeholder}`, `\\$` for a literal `$`). An empty prefix disables the snippet.

Add more snippets with the `uniface.snippets.custom` setting (edit in `settings.json`).
Each key is a name, `prefix` triggers it, `body` is a list of lines or a string, and
`description` is optional:

```json
{
    "uniface.snippets.custom": {
        "clear-entity": {
            "prefix": "clre",
            "body": ["clear/e \"${1:entidade}\""],
            "description": "Clear an entity"
        }
    }
}
```

### GOLD key support

- Recognizes GOLD sequences typed inside single- or double-quoted strings and replaces them with the corresponding control character.
- Displays supported GOLD control characters with a visible orange decoration and an ASCII-code tooltip, while hiding the underlying control character.

Supported sequences include `+;`, `+=`, `+!`, `+<`, `+>`, `+&`, `+|`, `+?`, and `+*`.

## Commands

| Command                         | Description                                              |
| ------------------------------- | -------------------------------------------------------- |
| `Uniface: Create new Operation` | Prompts for a name and inserts an operation template.    |
| `Uniface: Create new Entry`     | Prompts for a name and inserts an entry template.        |
| `Uniface: Go to function`       | Opens the selected declaration from the Uniface sidebar. |

## Requirements

- Visual Studio Code `^1.125.0`.
- Node.js `24.22.1` for local development.

## Install

Install [Uniface ProcScript Tools from the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=eliangela.uniface-sintax-extension).

## Development

```sh
git clone https://github.com/eliangelap/uniface-syntax-extension.git
cd uniface-syntax-extension
npm ci
```

Open the project in VS Code and press `F5` to launch an Extension Development Host. You can also run:

```sh
code --extensionDevelopmentPath=.
```

### Available scripts

| Script                | Description                                                          |
| --------------------- | -------------------------------------------------------------------- |
| `npm run check-types` | Runs TypeScript type checking without emitting files.                |
| `npm run lint`        | Lints the source files.                                              |
| `npm run compile`     | Type-checks, lints, and bundles the extension with esbuild.          |
| `npm run watch`       | Watches TypeScript and esbuild changes.                              |
| `npm run package`     | Creates a production bundle in `dist/`.                              |
| `npm run test:unit` | Runs unit tests in Node.js without opening VS Code. |
| `npm run test:integration` | Runs only the tests that need the VS Code Extension Host. |
| `npm test`            | Compiles the project and runs all tests in a VS Code host. |
| `npm run test:virtual` | Runs the VS Code tests with a virtual display.                       |
| `npm run test:coverage` | Runs the virtual-display tests and writes coverage reports.          |
| `npm run create:release` | Packages the extension as a VSIX with the local VSCE dependency.    |
| `npm run release`     | Creates a version and changelog update with standard-version.        |

Tests live next to the code they cover, inside `__test__` directories. For example, tests for `src/code/getDeclaredModulesList.use.case.ts` are located in `src/code/__test__/`.

Add the compiled path of each new Node-only test file to `.vscode-test.unit.cjs`. All other test files run in the integration suite by default.

## Contributing

Issues and pull requests are welcome. Before opening a pull request, run:

```sh
npm run check-types
npm run lint
npm run test:virtual
npm run test:coverage
```

### Creating branches from issues

When development starts, add the `create-branch` label to an open issue with exactly one of `bug` or `enhancement`. The workflow creates a branch from `develop` and links it under Development:

- `bug`: `hotfix/123-corrigir-indentacao`
- `enhancement`: `feature/124-renomear-variaveis`

Names contain the issue number and a lowercase ASCII slug of up to 64 characters. Accents, punctuation and spaces are normalized. Issues with an existing linked branch or open linked pull request are skipped. If the labels are ambiguous or the branch name already exists, the workflow fails without overwriting anything. After correcting the issue, remove and reapply `create-branch` to retry. The workflow uses the repository's temporary GitHub Actions token and does not create or merge pull requests. Existing branches are unchanged.

Run the automation tests without installing extension dependencies: `node --test .github/scripts/create-issue-branch.test.cjs`.

## License

This project is distributed under the [LICENSE](LICENSE) in this repository.


### Automated Marketplace releases

Prepare a versioned release branch (`release/vX.Y.Z`) from `develop` with matching versions in `package.json` and `package-lock.json` and a changelog entry. Open a pull request into `main`. Ordinary pull requests and release-branch test builds do not publish to the Marketplace.

When the release PR is merged, the deploy workflow runs on the resulting push to `main` and validates the new version and merge commit, runs the tests in a virtual display, packages and scans the VSIX, and creates the GitHub Release. The Marketplace job verifies the checksum of that exact VSIX and publishes it using OIDC Trusted Publishing; it does not create a new version, change the extension ID, or require a personal access token.

Configure the Marketplace publisher's Trusted Publishing policy for `eliangelap/uniface-syntax-extension`, workflow `deploy.yml` and environment `marketplace`. Restrict that environment to the `main` branch. For a failed Marketplace-only publication, confirm that the version is not already published; if needed, run the workflow manually on `main` with the current release version and SHA-256 from the audited original build. Existing release assets are not overwritten. A merge that leaves the version unchanged does not publish automatically. Automated secret scanning complements, but does not replace, review of public content for confidential information.
