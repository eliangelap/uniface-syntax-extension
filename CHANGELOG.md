# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## [2.2.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v2.1.3...v2.2.0) (2026-12-31)

### Features

* **Rename Symbol (F2):** ✨ renomeia variáveis e parâmetros locais no bloco atual de operation, entry, function ou trigger, inclusive referências em interpolações. Preserva outros escopos, texto literal, formatação e nomes não locais; valida nomes ambíguos e conflitos ([#78](https://github.com/eliangelap/uniface-syntax-extension/issues/78), [#96](https://github.com/eliangelap/uniface-syntax-extension/pull/96)).

### Maintenance

* **CI/CD:** publica no Visual Studio Marketplace por Trusted Publishing (OIDC) após integrar uma branch de release na main, com testes, verificação do VSIX e checksum.

## [2.1.3](https://github.com/eliangelap/uniface-syntax-extension/compare/v2.1.2...v2.1.3) (2026-12-30)

### Bug Fixes

* **Signature Help e autocomplete:** 🐛 inclui parâmetros de variáveis de componente com e sem tipo explícito e evita duplicação do delimitador `$` ao completar nomes ([#79](https://github.com/eliangelap/uniface-syntax-extension/issues/79), [#81](https://github.com/eliangelap/uniface-syntax-extension/pull/81)).
* **Formatador:** 🐛 respeita a indentação contextual de `#define` em rotinas e blocos internos, preserva strings continuadas, configurações de tabs/espaços e finais de linha LF/CRLF ([#80](https://github.com/eliangelap/uniface-syntax-extension/issues/80), [#84](https://github.com/eliangelap/uniface-syntax-extension/pull/84)).

### Maintenance

* **CI:** automatiza a criação de branches vinculadas a issues com nomes padronizados ([#83](https://github.com/eliangelap/uniface-syntax-extension/pull/83)).

## [2.1.2](https://github.com/eliangelap/uniface-syntax-extension/compare/v2.1.1...v2.1.2) (2026-12-24)

### Bug Fixes

* **marketplace:** 🐛 gera o ícone PNG de 512 × 512 pixels a partir do SVG existente e testa as dimensões permitidas, sem alterar a identidade ou funcionalidades da extensão.

## [2.1.1](https://github.com/eliangelap/uniface-syntax-extension/compare/v2.1.0...v2.1.1) (2026-12-24)

### Bug Fixes

* **marketplace:** 🐛 altera o nome visível para Uniface ProcScript Tools, preservando o identificador `eliangela.uniface-sintax-extension` e as funcionalidades da versão 2.1.0.

## [2.1.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v2.0.0...v2.1.0) (2026-10-27)


### Features

* **tipagem de structs:** ✨ permite anotar parâmetros e variáveis com `;@type`, sugerir membros após `->`, exibir tipos no hover e diagnosticar atribuições incompatíveis ([#72](https://github.com/eliangelap/uniface-syntax-extension/pull/72))

* **parâmetros:** ✨ adicionada declaração rápida de parâmetros ([af3ab87](https://github.com/eliangelap/uniface-syntax-extension/commit/af3ab87e702e941532eb20388a469d09e09cdb8d))
* **variáveis:** ✨ diagnostica leituras anteriores à inicialização e considera direções de parâmetros em `call` e `activate`, além dos destinos de `selectdb` ([ba4eb2d](https://github.com/eliangelap/uniface-syntax-extension/commit/ba4eb2d), [5a05ea6](https://github.com/eliangelap/uniface-syntax-extension/commit/5a05ea6))
* **Proc Functions:** ✨ documenta funções oficiais com links e indicadores para funções obsoletas ([615231e](https://github.com/eliangelap/uniface-syntax-extension/commit/615231e))
* **statements:** ✨ atualiza a documentação e amplia o reconhecimento dos statements ([36e09a5](https://github.com/eliangelap/uniface-syntax-extension/commit/36e09a5))
* **snippets:** ✨ permite configurar snippets personalizados e oferecê-los em qualquer parte de arquivos Uniface ([ba60986](https://github.com/eliangelap/uniface-syntax-extension/commit/ba60986), [5d27e8d](https://github.com/eliangelap/uniface-syntax-extension/commit/5d27e8d))


### Bug Fixes

* **mapeamento ProcScript:** 🐛 preserva posições físicas em linhas continuadas, distingue código de comentários (LF e CRLF), corrige referências a labels e resolução de chamadas qualificadas ([#71](https://github.com/eliangelap/uniface-syntax-extension/pull/71), [#72](https://github.com/eliangelap/uniface-syntax-extension/pull/72))

* **análise:** 🐛 corrige mascaramento de código Uniface ([e9183a9](https://github.com/eliangelap/uniface-syntax-extension/commit/e9183a994ac945b71fccbff5f37f63e08f4aaa75))
* **blockdata:** 🐛 corrige análise em blocos de dados ([cc3c53d](https://github.com/eliangelap/uniface-syntax-extension/commit/cc3c53d15533b2cdcbdde8033a96b8e326ff1419))
* **diagnósticos:** 🐛 remove validação de extração ([9d95a67](https://github.com/eliangelap/uniface-syntax-extension/commit/9d95a6718b92ca08c38825b869211695613d2dcd))
* **extensão:** 🐛 corrige strings continuadas e testes ([45fcdc0](https://github.com/eliangelap/uniface-syntax-extension/commit/45fcdc004d9c2ffd5cbbe3eb2fdfc6a27aa26991))
* **formatador:** 🐛 corrige fechamento de until sem espaço ([b929c75](https://github.com/eliangelap/uniface-syntax-extension/commit/b929c752a61b8a94dfc26cbeb76eec7a0550fa00))
* **parser:** 🐛 corrige análise de strings Uniface ([683196a](https://github.com/eliangelap/uniface-syntax-extension/commit/683196a794a97c9c17e0bb3afb37306fe162cebb))
* **parser:** 🐛 corrige interpolação em linha continuada ([11ae6ad](https://github.com/eliangelap/uniface-syntax-extension/commit/11ae6adb63791e0a71bf70ceeb29beb88bf64349))
* **parser:** 🐛 detecta variáveis interpoladas não declaradas ([7eb647c](https://github.com/eliangelap/uniface-syntax-extension/commit/7eb647ccfbd3190ee5710552624bd590148b539b))
* **parser:** corrige comentários do PR 62 ([#63](https://github.com/eliangelap/uniface-syntax-extension/issues/63)) ([c9461e9](https://github.com/eliangelap/uniface-syntax-extension/commit/c9461e9aa84e960226d390d57890058ac8b009d3))
* reconhecer escape percentual literal antes de interpolação ([74fda3e](https://github.com/eliangelap/uniface-syntax-extension/commit/74fda3e20cb9a272cddf510e45f15533293005bf))
* **análise:** 🐛 reduz falsos positivos em parâmetros de extração aplicados a expressões numéricas e acessos a estruturas ([e160e5c](https://github.com/eliangelap/uniface-syntax-extension/commit/e160e5c))
* **declarações:** 🐛 impede declarações rápidas duplicadas de variáveis e parâmetros, sem diferença de maiúsculas e minúsculas ([7b320f1](https://github.com/eliangelap/uniface-syntax-extension/commit/7b320f1))

### Maintenance

* **testes:** ✅ amplia os testes automatizados, executa testes em display virtual e gera relatórios de cobertura ([7b320f1](https://github.com/eliangelap/uniface-syntax-extension/commit/7b320f1))
* **parser:** 🔧 simplifica padrões de reconhecimento e centraliza a sintaxe dos statements ([0e8fa6b](https://github.com/eliangelap/uniface-syntax-extension/commit/0e8fa6b), [a18328c](https://github.com/eliangelap/uniface-syntax-extension/commit/a18328c))
* **identidade e runtime:** 🔧 preserva o identificador original do Marketplace, padroniza Node.js e mantém o nome visível Uniface Syntax ([9dd5294](https://github.com/eliangelap/uniface-syntax-extension/commit/9dd5294), [4466504](https://github.com/eliangelap/uniface-syntax-extension/commit/4466504))
* **documentação e dependências:** 🔧 atualiza README e lockfile, substitui o VSCE legado pela dependência oficial local e mantém apenas arquivos necessários no VSIX.

## [2.0.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.14.1...v2.0.0) (2026-09-13)


### Bug Fixes

* **variáveis:** 🐛 ignora entidades em funções de ocorrência ([76929ee](https://github.com/eliangelap/uniface-syntax-extension/commit/76929ee81cdc0b2b7bedbcabd4232e5e3b8b2645))

### [1.14.1](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.14.0...v1.14.1) (2026-07-24)


### Bug Fixes

* **formatador:** 🐛 evita indentação negativa ([7d5bab0](https://github.com/eliangelap/uniface-syntax-extension/commit/7d5bab0469a3d1ee7d0012252c18b294d55de16f))

## [1.14.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.12.1...v1.14.0) (2026-07-24)


### Features

* **análise:** ✨ amplia análise dos documentos Uniface ([2291eca](https://github.com/eliangelap/uniface-syntax-extension/commit/2291eca5928fae7e64e8f9f869cce1600125e4b2))
* **sintaxe:** ✨ reconhece strings com aspas simples ([f67af6d](https://github.com/eliangelap/uniface-syntax-extension/commit/f67af6d08e8aa6560768ca634ed3104d6af0b0ce))
* **validação:** ✨ valida estrutura e declarações ([a03e5d3](https://github.com/eliangelap/uniface-syntax-extension/commit/a03e5d3abdf33510fbf71cbf3315bd5d998af8e7))


### Bug Fixes

* **analisador:** 🐛 corrige detecção de variáveis não declaradas ([ad9e2f2](https://github.com/eliangelap/uniface-syntax-extension/commit/ad9e2f2ad5a9e07912257e51120fb517f0af285f))
* **analisador:** 🐛 ignora diretivas de definição ([e654010](https://github.com/eliangelap/uniface-syntax-extension/commit/e6540105b672e60f42a2b7c47da163ddca31d10f))
* **analisador:** 🐛 preserva campos de struct em comparações ([9bc2a8b](https://github.com/eliangelap/uniface-syntax-extension/commit/9bc2a8b30a10ea775ad02c843db8fa489658ffb5))
* **analisador:** 🐛 reconhece contextos especiais ([63839b9](https://github.com/eliangelap/uniface-syntax-extension/commit/63839b9c05542d3376ee0ec9a258a538bfd36201))
* **análise:** 🐛 corrige diagnósticos do PROC ([b045a76](https://github.com/eliangelap/uniface-syntax-extension/commit/b045a76c9d312ee181d4f0e8710efa89b77c399f))
* **análise:** 🐛 corrige if em linha única ([97811aa](https://github.com/eliangelap/uniface-syntax-extension/commit/97811aa7ff1db1576d85234df02d36d47fa16722))
* **completion:** 🐛 corrige entries em call inline ([d1d54f9](https://github.com/eliangelap/uniface-syntax-extension/commit/d1d54f98d581d770f4b5406738553554e66a2d27))
* **dependências:** 🐛 padroniza instalação com npm ([4895fe3](https://github.com/eliangelap/uniface-syntax-extension/commit/4895fe3723945d4cb4674f63ca6c96419953d043))
* **deploy:** 🐛 executa testes com display virtual ([b09052c](https://github.com/eliangelap/uniface-syntax-extension/commit/b09052c9df1888752659904c0c8f534dbdb9db53))
* **gold:** 🐛 oculta caracteres de controle originais ([4a95342](https://github.com/eliangelap/uniface-syntax-extension/commit/4a953429722b9a4ff4e3fceed9e6c7252f4d8873))

## [1.13.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.12.1...v1.13.0) (2026-07-24)


### Features

* **análise:** ✨ amplia análise dos documentos Uniface ([2291eca](https://github.com/eliangelap/uniface-syntax-extension/commit/2291eca5928fae7e64e8f9f869cce1600125e4b2))
* **sintaxe:** ✨ reconhece strings com aspas simples ([f67af6d](https://github.com/eliangelap/uniface-syntax-extension/commit/f67af6d08e8aa6560768ca634ed3104d6af0b0ce))
* **validação:** ✨ valida estrutura e declarações ([a03e5d3](https://github.com/eliangelap/uniface-syntax-extension/commit/a03e5d3abdf33510fbf71cbf3315bd5d998af8e7))


### Bug Fixes

* **analisador:** 🐛 corrige detecção de variáveis não declaradas ([ad9e2f2](https://github.com/eliangelap/uniface-syntax-extension/commit/ad9e2f2ad5a9e07912257e51120fb517f0af285f))
* **analisador:** 🐛 ignora diretivas de definição ([e654010](https://github.com/eliangelap/uniface-syntax-extension/commit/e6540105b672e60f42a2b7c47da163ddca31d10f))
* **analisador:** 🐛 preserva campos de struct em comparações ([9bc2a8b](https://github.com/eliangelap/uniface-syntax-extension/commit/9bc2a8b30a10ea775ad02c843db8fa489658ffb5))
* **analisador:** 🐛 reconhece contextos especiais ([63839b9](https://github.com/eliangelap/uniface-syntax-extension/commit/63839b9c05542d3376ee0ec9a258a538bfd36201))
* **análise:** 🐛 corrige diagnósticos do PROC ([b045a76](https://github.com/eliangelap/uniface-syntax-extension/commit/b045a76c9d312ee181d4f0e8710efa89b77c399f))
* **dependências:** 🐛 padroniza instalação com npm ([4895fe3](https://github.com/eliangelap/uniface-syntax-extension/commit/4895fe3723945d4cb4674f63ca6c96419953d043))
* **gold:** 🐛 oculta caracteres de controle originais ([4a95342](https://github.com/eliangelap/uniface-syntax-extension/commit/4a953429722b9a4ff4e3fceed9e6c7252f4d8873))

### [1.12.1](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.12.0...v1.12.1) (2026-07-22)


### Bug Fixes

* **27:** 🐛 atualiza diagnósticos ao trocar de editor ([6a706df](https://github.com/eliangelap/uniface-syntax-extension/commit/6a706df4cc992f10387801a8d698add12c3bb957))
* **sintaxe:** 🐛 corrige aspas simples em strings ([8a1ff24](https://github.com/eliangelap/uniface-syntax-extension/commit/8a1ff24702e218065cd070426e64f3ad3355506e))

## [1.12.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.11.6...v1.12.0) (2026-07-22)


### Features

* **27:** ✨ detecta variáveis não declaradas ([8525186](https://github.com/eliangelap/uniface-syntax-extension/commit/8525186163b7765a0d32802f63c2af327d5356c1))

### [1.11.6](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.11.5...v1.11.6) (2026-07-22)

### Features

- **autocomplete:** ✨ aprimora análise e formatação Uniface ([5cd22d7](https://github.com/eliangelap/uniface-syntax-extension/commit/5cd22d7b75c6c7b9463f187c8eec748655af14c1))
- **editor:** ✨ aprimora assistência de código Uniface ([b5287d4](https://github.com/eliangelap/uniface-syntax-extension/commit/b5287d4814f6bae2d467ba696bbf7cc0b3b484a4))

### Bug Fixes

- **parser:** 🐛 corrigida identificação de blocos Uniface ([ca09705](https://github.com/eliangelap/uniface-syntax-extension/commit/ca09705e3e1eb1decc6789a22ac3ac62dd4fe508))

### [1.11.5](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.11.4...v1.11.5) (2025-07-10)

### Bug Fixes

- 🐛 fixed entries list ([e7ac412](https://github.com/eliangelap/uniface-syntax-extension/commit/e7ac41202a9ac45f94f731b43e77b77462e183b5)), closes [#46](https://github.com/eliangelap/uniface-syntax-extension/issues/46)

### [1.11.4](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.11.3...v1.11.4) (2025-07-10)

### Bug Fixes

- 🐛 fixed gold-asterisk ([00a8013](https://github.com/eliangelap/uniface-syntax-extension/commit/00a80131ee6bb080415317547bbe263c9310ca17)), closes [#41](https://github.com/eliangelap/uniface-syntax-extension/issues/41)

### [1.11.3](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.11.2...v1.11.3) (2025-07-10)

### Bug Fixes

- 🐛 fixed sidebar entries list ([484086e](https://github.com/eliangelap/uniface-syntax-extension/commit/484086e3c561714c34e6a1ae9e5a5cdefa1d08f9))

### [1.11.2](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.11.1...v1.11.2) (2025-05-16)

### Bug Fixes

- 🐛 Fixed unused variables ([1850f85](https://github.com/eliangelap/uniface-syntax-extension/commit/1850f856ea5c45e4ab0eebfc5171cc50fec5ae20))

### [1.11.1](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.11.0...v1.11.1) (2025-05-16)

### Bug Fixes

- 🐛 fixed entries list and params list ([eb19fe1](https://github.com/eliangelap/uniface-syntax-extension/commit/eb19fe13281830e86d051d5235cf2c52ee2d65fb))

## [1.11.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.10.2...v1.11.0) (2025-05-16)

### Features

- 🎸 Parameters helper and code refactoring ([439490e](https://github.com/eliangelap/uniface-syntax-extension/commit/439490e987b483713fe3ac8b70527ccfa40be217))

### [1.10.2](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.10.1...v1.10.2) (2025-05-09)

### Bug Fixes

- 🐛 single line IF ([fde91d0](https://github.com/eliangelap/uniface-syntax-extension/commit/fde91d01c1edd4396088695d7a7882dded40a59c))
- 🐛 single line IF fix ([377f67f](https://github.com/eliangelap/uniface-syntax-extension/commit/377f67fb53fde9f647da17206a72df9d2b08919d))

### [1.10.1](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.10.0...v1.10.1) (2025-05-06)

### Bug Fixes

- 🐛 Fix formatting ([571ab6b](https://github.com/eliangelap/uniface-syntax-extension/commit/571ab6bd170b424187df1789817e5967dd6599c0))
- 🐛 Fix formatting ([#30](https://github.com/eliangelap/uniface-syntax-extension/issues/30)) ([85e3588](https://github.com/eliangelap/uniface-syntax-extension/commit/85e35883e2d0f51ed7eaddf60f7413b71968ddcd))

## [1.10.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.9.4...v1.10.0) (2025-05-04)

### Features

- 🎸 add ununsed variable detector ([38b3e09](https://github.com/eliangelap/uniface-syntax-extension/commit/38b3e098724714b8d45376c51ce6f58bd251e3c6))
- 🎸 undeclared variable ([b9afcdc](https://github.com/eliangelap/uniface-syntax-extension/commit/b9afcdc6a9a2a71bcce43867fc698ed5716de4b7))

### [1.9.4](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.9.3...v1.9.4) (2025-04-28)

### [1.9.3](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.9.1...v1.9.3) (2025-04-28)

### Bug Fixes

- 🐛 Remove comments in autocomplete ([c3f3c6b](https://github.com/eliangelap/uniface-syntax-extension/commit/c3f3c6bb5424d00be14a6a8bd9c0165e4d2d274d))
- 🐛 Remove comments in autocomplete ([#23](https://github.com/eliangelap/uniface-syntax-extension/issues/23)) ([0db8200](https://github.com/eliangelap/uniface-syntax-extension/commit/0db82005a2b5f725658845c540316dab01e2a07c))

### [1.9.2](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.9.1...v1.9.2) (2025-04-28)

### Bug Fixes

- 🐛 Remove comments in autocomplete ([c3f3c6b](https://github.com/eliangelap/uniface-syntax-extension/commit/c3f3c6bb5424d00be14a6a8bd9c0165e4d2d274d))
- 🐛 Remove comments in autocomplete ([#23](https://github.com/eliangelap/uniface-syntax-extension/issues/23)) ([0db8200](https://github.com/eliangelap/uniface-syntax-extension/commit/0db82005a2b5f725658845c540316dab01e2a07c))

### [1.9.1](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.9.0...v1.9.1) (2025-04-18)

## [1.9.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.8.0...v1.9.0) (2025-04-18)

### Features

- 🎸 add function list sidebar ([8d74f6e](https://github.com/eliangelap/uniface-syntax-extension/commit/8d74f6ef79c1e2177e3f6c49ed9ed2af2211544a))
- 🎸 add function list sidebar ([#17](https://github.com/eliangelap/uniface-syntax-extension/issues/17)) ([b8a1d6c](https://github.com/eliangelap/uniface-syntax-extension/commit/b8a1d6c01b067b058d6a39d5dec0db03c835e85a))

## [1.8.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.6.0...v1.8.0) (2025-04-15)

### Features

- **feature/entry-definition:** :sparkles: criado funcionalidade de ir para definição da entry ([26f1b80](https://github.com/eliangelap/uniface-syntax-extension/commit/26f1b800b490f24f85bae2f9d4b422b9b07e07a9))

## [1.7.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.6.0...v1.7.0) (2025-04-15)

### Features

- **feature/entry-definition:** :sparkles: criado funcionalidade de ir para definição da entry ([26f1b80](https://github.com/eliangelap/uniface-syntax-extension/commit/26f1b800b490f24f85bae2f9d4b422b9b07e07a9))

## [1.6.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.5.2...v1.6.0) (2025-04-15)

### Features

- 🎸 Gold support ([2d461fb](https://github.com/eliangelap/uniface-syntax-extension/commit/2d461fb04f370df922505b48b17d2c306e824f75))

### [1.5.2](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.5.1...v1.5.2) (2025-04-04)

### Bug Fixes

- 🐛 fixed some levels ([810258c](https://github.com/eliangelap/uniface-syntax-extension/commit/810258c2953cb6ffa1f6fecfbeb8414cf916eb2a))

### [1.5.1](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.5.0...v1.5.1) (2025-04-03)

### Bug Fixes

- :bug: fix activation events ([5bb92de](https://github.com/eliangelap/uniface-syntax-extension/commit/5bb92defed8b50c2efcfebec7dee849698b64cb7))

## [1.5.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.4.0...v1.5.0) (2025-04-03)

### Features

- :sparkles: formatter creation ([e3ddf17](https://github.com/eliangelap/uniface-syntax-extension/commit/e3ddf177194e063acff1051ca1463ba22f1f4c8e))

## [1.4.0](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.3.3...v1.4.0) (2025-04-03)

### Features

- **feature/formatter:** :construction: iniciado formatador ([84c8e97](https://github.com/eliangelap/uniface-syntax-extension/commit/84c8e97763662ed0fbd2ad9fe73c0c294df281cc))
- **feature/formatter:** :sparkles: criado formatador ([abb9755](https://github.com/eliangelap/uniface-syntax-extension/commit/abb9755976db2768e1995096f9694078b0b68083))

### [1.3.3](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.3.2...v1.3.3) (2025-03-19)

### [1.3.1](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.3.0...v1.3.1) (2025-03-19)

## 1.3.0 (2025-03-18)

### Features

- 🎸 add autoclosing pairs ([b58c809](https://github.com/eliangelap/uniface-syntax-extension/commit/b58c809419b049b036494540ee82744adeb59583))
- 🎸 Initial Commit ([9bb80c7](https://github.com/eliangelap/uniface-syntax-extension/commit/9bb80c7eab753c55b7c863abfad07cb94ad71322))
- 🎸 new snippets ([333846f](https://github.com/eliangelap/uniface-syntax-extension/commit/333846f76224d29c7b2d38ec0f40a60221a89946))
- 🎸 patterns adjustment ([da4e315](https://github.com/eliangelap/uniface-syntax-extension/commit/da4e315505a55f6a821d6e2f737285479f3ad33a))
- 🎸 Publisher info ([2ec0365](https://github.com/eliangelap/uniface-syntax-extension/commit/2ec0365c2467546390a513565cd133b7711d63b4))
- **feature/intelisense-variables-params:** :construction: iniciado implementação do intelisense ([6de73a6](https://github.com/eliangelap/uniface-syntax-extension/commit/6de73a6f474aeb3ad0fccc9442276d96bacf3c72))
- **feature/intelisense-variables-params:** :sparkles: intellisense criado ([031f612](https://github.com/eliangelap/uniface-syntax-extension/commit/031f612a740f7b548f74b14c87b215a35f995d99))
- **intellisense-variables-params:** :sparkles: listar entries do código no intellisense quando digitar call ([195148e](https://github.com/eliangelap/uniface-syntax-extension/commit/195148ef9705a51ba03bb7b4a8248e1922ec6916))

### Bug Fixes

- 🐛 Fix variables search ([8b7d7ec](https://github.com/eliangelap/uniface-syntax-extension/commit/8b7d7ec31cb48360b8a5ef7c1eeb2c3b113c44ca))

### [1.2.1](https://github.com/eliangelap/uniface-syntax-extension/compare/v1.2.0...v1.2.1) (2025-03-07)

## 1.2.0 (2025-03-07)

### Features

- 🎸 add autoclosing pairs ([b58c809](https://github.com/eliangelap/uniface-syntax-extension/commit/b58c809419b049b036494540ee82744adeb59583))
- 🎸 Initial Commit ([9bb80c7](https://github.com/eliangelap/uniface-syntax-extension/commit/9bb80c7eab753c55b7c863abfad07cb94ad71322))
- 🎸 new snippets ([333846f](https://github.com/eliangelap/uniface-syntax-extension/commit/333846f76224d29c7b2d38ec0f40a60221a89946))
- 🎸 patterns adjustment ([da4e315](https://github.com/eliangelap/uniface-syntax-extension/commit/da4e315505a55f6a821d6e2f737285479f3ad33a))
- 🎸 Publisher info ([2ec0365](https://github.com/eliangelap/uniface-syntax-extension/commit/2ec0365c2467546390a513565cd133b7711d63b4))

## [1.1.0] - 2025-03-07

- Initial release
