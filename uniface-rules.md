# Boas práticas de programação Uniface em ProcScript

Use este guia ao escrever ou revisar arquivos `.proc` e `.uniface`. A referência da linguagem é a **Rocket Uniface Library 10.4**, versão indicada pelo plugin. Confirme a versão do ambiente antes de aplicar regras específicas de versão.

- [Módulos e parâmetros](#módulos-e-parâmetros)
- [Exemplos e documentação](#exemplos-e-documentação)
- [Comandos e fluxo de dados](#comandos-e-fluxo-de-dados)
- [Diagnósticos e ferramentas](#diagnósticos-e-ferramentas)
  - [Diagnósticos de variáveis](#diagnósticos-de-variáveis)
- [Catálogo de instruções](#catálogo-de-instruções)
- [Catálogo de ProcFunctions](#catálogo-de-procfunctions)

As seções sobre a linguagem apontam para o manual. As recomendações de revisão explicam como conferir o código. Os modelos, atalhos e diagnósticos descrevem o comportamento desta extensão. Quando faltar uma regra de negócio, consulte o contrato da rotina e seus chamadores. Se a dúvida persistir, peça confirmação antes de mudar o comportamento.

## Módulos e parâmetros

| Módulo | Quando usar e como chamar |
| --- | --- |
| [`function`](https://docs.rocketsoftware.com/r/uniface2_104/en-us/tdk1676354384534?contentId=_o~tp9owroKOn1PO4oHVHg) | Encapsula uma rotina. Para usar o resultado em uma expressão, declare o tipo com `returns` e invoque a função diretamente. |
| [`entry`](https://docs.rocketsoftware.com/r/uniface2_104/en-us/aqg1665702579072?contentId=2BQVcU0oU15JSfHRx6xRVw) | Rotina local ao componente. Verifique o nível da declaração quando houver nomes iguais. A Rocket recomenda preferir `function` para evitar que uma declaração de outro nível oculte a rotina. |
| `operation` | Expõe uma operação de uma instância. Confira a assinatura ao usar `activate`, por exemplo `activate "INSTANCIA".CONSULTAR(vId, vNome)`. Os nomes são ilustrativos. |
| `trigger` | Contém o código associado a um evento. Verifique no manual do evento quando ele dispara e o efeito de cada código de retorno. |

**Retorno e saída são canais distintos.** Com `call`, o retorno de uma `entry` ou `function` chega como inteiro em `$status`. A declaração `returns` não muda essa restrição. Na chamada em expressão, use o valor diretamente. Um argumento `out` recebe a saída correspondente, independentemente do uso de `$status`.

### Contrato de entrada e saída

Segundo [params…endparams](https://docs.rocketsoftware.com/r/uniface2_104/en-us/tpe1665702530336?contentId=MAf1QxrdQEBWWTp~yUZkkg), confira quantidade, posição e tipo dos argumentos de `call` e `activate`. Declare os parâmetros em `params` … `endparams`. Se houver variáveis locais, coloque `variables` … `endvariables` logo depois. A direção é vista por quem recebe a chamada.

| Direção | Chamador | Rotina chamada | O que documentar |
| --- | --- | --- | --- |
| `in` | Fornece o valor de entrada. | Usa o valor recebido. | Significado, formato, unidade e valores aceitos. |
| `out` | Fornece um destino gravável. | Define a saída sem depender do valor anterior. | Valor entregue em cada caminho e quando pode ser lido. |
| `inout` | Fornece um destino com valor inicial válido. | Lê o estado recebido e devolve o estado atualizado. | Estado inicial, transformação e efeito de uma falha. |

- Para nomes de parâmetros, use uma letra inicial e depois letras de A a Z, dígitos ou sublinhado, até 32 bytes.
- Em ativações assíncronas, siga a orientação da Rocket de evitar operações com `out` ou `inout`. Não dependa de uma resposta síncrona.
- Para `struct`, confira também a passagem por valor ou referência. Por padrão, operações públicas usam valor e operações `partner` e funções usam referência. Revise possíveis alterações nos membros compartilhados.
- Ao alterar uma assinatura, revise também chamadas posicionais. Dois argumentos do mesmo tipo podem ser trocados sem que o tipo revele o erro.

## Exemplos e documentação

O modelo do plugin contém autor, data e descrição. Como prática de revisão, acrescente o contrato que o chamador precisa conhecer. Os nomes, prefixos e o retorno zero abaixo pertencem ao exemplo. Os valores entre colchetes no cabeçalho são campos a preencher.

```uniface
;|
; Author: [responsável]
; Date: [data]
; Description: Conta os caracteres do texto e acumula o comprimento.
; in     pTexto       Texto a medir.
; out    pTamanho     Comprimento do texto nesta chamada.
; inout  pTotal       Total anterior acrescido de pTamanho.
; Retorno: 0 após atualizar as duas saídas.
entry medirTexto
    params
        string  pTexto   : in
        numeric pTamanho : out
        numeric pTotal   : inout
    endparams
    variables
        numeric vComprimento
    endvariables

    vComprimento = $length(pTexto)
    pTamanho = vComprimento
    pTotal = pTotal + vComprimento
    return 0
end ; medirTexto
```

No mesmo componente, o chamador pode receber o tamanho e o total separadamente.

```uniface
operation exemploMedicao
    variables
        numeric vTamanho, vTotal, vStatus
    endvariables

    vTotal = 10
    call medirTexto("ABC", vTamanho, vTotal)
    vStatus = $status
    ; Esperado neste exemplo: vTamanho = 3, vTotal = 13, vStatus = 0.
    return vStatus
end ; exemploMedicao
```

Quando o único resultado é um valor, uma função com retorno tipado permite usá-lo em uma expressão, por exemplo `vNome = nomeMaiusculo("Ana")`.

```uniface
function nomeMaiusculo
    returns string
    params
        string pNome : in
    endparams

    return ($uppercase(pNome))
end ; nomeMaiusculo
```

Aqui, `nomeMaiusculo` é uma função definida pelo programador. `$uppercase` é uma ProcFunction nativa. O resultado esperado é `"ANA"`. Para rotinas com falhas previstas, documente também os códigos, as saídas válidas em cada falha e os efeitos sobre dados e transações.

## Comandos e fluxo de dados

### Onde o resultado é gravado

O [analisador de direções](src/code/statementDirections.ts) identifica leituras e escritas para determinadas formas de comando. Use a tabela para revisar a ordem dos operandos. Consulte a variante exata no manual antes de acrescentar modificadores ou argumentos opcionais.

| Forma ou família | Entrada | Saída ou alteração |
| --- | --- | --- |
| `jsonToStruct vDados, vJson` | Texto JSON em `vJson` | `vDados` recebe a estrutura. |
| `structToJson vJson, vDados` | Estrutura em `vDados` | `vJson` recebe o texto JSON. |
| `componentToStruct`, `xmlToStruct`, `structToXml`, `xmlsave` | Origem e opções conforme a variante | Primeiro operando é o destino nas formas mapeadas. |
| `fileload`, `lfileload` | Caminho no primeiro operando | O segundo recebe o conteúdo. |
| `stripattributes` | Origem no primeiro operando | O segundo recebe o texto tratado. |
| `getitem vItem, vLista, 3` | Lista e posição | `vItem` recebe o item. Na variante `/id`, confira o identificador. |
| `putitem`, `delitem`, `sort/list` | Lista já preenchida e argumentos da operação | A própria lista é lida e alterada. |
| `putlistitems/id` | Depende da forma | O plugin trata a lista como `inout` com um argumento e como `out` nas formas mapeadas com mais argumentos. |
| `getlistitems` | Lista | Confira os campos de destino. O analisador distingue campos de variáveis locais. |
| `forlist`, `forlist/id` | Lista percorrida | Os destinos da iteração recebem os valores de cada item. |
| `selectdb` | Seleção e cálculo | Verifique o destino indicado por `to`. |

### Controle, dados e erros

1. Feche cada estrutura com o delimitador correspondente, como `if` … `endif`, `while` … `endwhile`, `forlist` … `endfor`, `repeat` … `until` e `selectcase` … `endselectcase`. Em `try` … `endtry`, revise quais exceções são tratadas por `catch`, quais são propagadas e o que deve ocorrer em `finally`.
2. Consulte a tabela de retornos do comando antes de testar `$status`. Se precisar preservar o código, copie-o antes de outra instrução que possa alterá-lo. `$result` contém o resultado de comandos específicos, como `addmonths`. Para investigar uma falha, consulte `$procerror` e `$procerrorcontext` enquanto ainda descrevem aquela execução.
3. Em `retrieve`, distinga os resultados previstos pela consulta das falhas. Em `store`, revise validações e gravações. Identifique quem controla a transação antes de incluir `commit` ou `rollback`. Confira também se `clear/e` pode descartar dados necessários ao chamador.
4. Nas listas, preserve os caracteres GOLD. Dentro de strings, o plugin converte `+;`, `+=`, `+!`, `+<`, `+>`, `+&`, `+|`, `+?` e `+*`. Use a decoração e o código ASCII exibido pelo editor para conferir o caractere armazenado.

### Modelos configuráveis do projeto

Os padrões de [package.json](package.json) podem ser substituídos nas configurações do VS Code.

- `wlent` começa com `setocc` na ocorrência 1, testa `$status >= 0` e avança com `$curocc` mais um. Revise o avanço em todos os caminhos do laço.
- `retv` executa `retrieve/e` e distingue `-2` dos demais códigos negativos. O ramo de `-2` já inclui `<DEF_CONTEXTO>` e o trecho comum volta a acrescentá-lo. Confira a mensagem para evitar duplicação.
- `stor` executa `store/e` e inclui `rollback` e `clear/e` no tratamento de falha. Confirme se esses efeitos pertencem à rotina.
- Verifique a existência de `pl_erro_cmdmsg`, `$t_ds_erro$`, `<DEF_CONTEXTO>` e `<g_erroexec>` no ambiente da aplicação. São referências dos modelos. O catálogo não estabelece um código de erro universal para a aplicação.

## Diagnósticos e ferramentas

### Revisão no VS Code

1. Use **Uniface: Create new Entry** ou **Uniface: Create new Operation** e ajuste o cabeçalho, parâmetros e variáveis. Remova campos sem uso. Os modelos aceitam `{{author}}`, `{{date}}` e `{{entryName}}` ou `{{operationName}}`.
2. Corrija primeiro um `end` ausente em `entry` ou `operation`. Enquanto o bloco estiver incompleto, o plugin suspende a formatação e parte dos diagnósticos. Depois, use **Format Document**. O formatador preserva o conteúdo de `blockdata`.
3. Revise duplicidades, inclusive diferenças apenas de caixa, e nomes ausentes como em `string texto,, outro`. Confira também os [diagnósticos de variáveis](#diagnósticos-de-variáveis).
4. No painel Uniface, use **Uniface: Go to function** para navegar entre módulos. Em `call`, use **Go to Definition** e confira a assinatura da `entry`. Digite `$` para consultar ProcFunctions, parâmetros e indicações de obsolescência.
5. Para um [label sem uso](src/unusedLabels/unusedLabelsAnalyzer.ts), procure o `goto` no mesmo bloco. O plugin compara nomes sem distinguir caixa. Uma referência em outro bloco não justifica manter o label.
6. Valide no ambiente Uniface os caminhos de sucesso, falha e ausência de dados que o contrato prevê. Confira o valor de retorno, cada saída, o estado anterior e posterior de `inout` e os efeitos persistentes.

### Diagnósticos de variáveis

O plugin distingue **declarar** uma variável, **escrever** um valor nela e **ler** esse valor. Uma atribuição como `vTotal = 10` inicializa a variável, mas só conta como escrita. Em `vTotal = vTotal + 1`, a expressão à direita lê o valor anterior antes de gravar o novo.

| Severidade no VS Code | Quando o plugin sinaliza | Código |
| --- | --- | --- |
| **Warning** | Variável local declarada e nunca lida, mesmo que receba valores. | `uniface.unusedVariable` |
| **Warning** | Variável lida antes da inicialização, com atribuição identificada posteriormente. | `uniface.uninitializedVariable` |
| **Warning** | Variável lida sem que o plugin identifique qualquer inicialização no bloco. | `uniface.uninitializedVariable` |
| **Error** | Uso de variável sem declaração reconhecida no escopo. | `uniface.undeclaredVariable` |

#### Exemplos e correções

Os casos são independentes. Nos três primeiros, considere `numeric vTotal` declarado em `variables` e `numeric pTotal : out` em `params`. O valor `10` serve apenas para ilustrar a ordem das instruções.

| Caso | Exemplo incorreto | Correção |
| --- | --- | --- |
| Nunca lida | `vTotal = 10` é o único uso da variável. | Se o cálculo é dispensável, remova a declaração e a atribuição. Se o valor deve ser devolvido, use `pTotal = vTotal` após o cálculo. |
| Lida antes da inicialização | `pTotal = vTotal` aparece antes de `vTotal = 10`. | Inverta a ordem para que `vTotal = 10` preceda `pTotal = vTotal`. |
| Nunca inicializada | `pTotal = vTotal` sem nenhuma atribuição a `vTotal`. | Obtenha o valor da fonte prevista pelo contrato antes da leitura. Se o total vem do chamador, declare uma entrada como `numeric pValor : in`, use `pTotal = pValor` e retire a variável local dispensável. |
| Sem declaração | `pTotal = vTotla` quando a variável declarada e inicializada é `vTotal`. | Corrija para `pTotal = vTotal`. Se o identificador for realmente novo, use a correção rápida para declará-lo como variável local ou parâmetro, conforme o contrato. |

Nos avisos de inicialização, confira todos os caminhos que chegam à leitura, inclusive quando uma condição é falsa ou um laço não executa. Só inicialize com zero ou texto vazio se esse valor fizer sentido para a rotina. Se a correção alterar a lista de parâmetros, atualize os chamadores.

Consulte a [análise de leituras e inicializações](src/unusedVariables/unusedVariablesAnalyzer.ts), os [avisos de variáveis](src/unusedVariables/unusedVariablesDiagnosticPublisher.ts) e os [erros de declaração](src/undeclaredVariables/undeclaredVariablesDiagnosticPublisher.ts).

### Estruturas documentadas com `;@type`

A [tipagem da extensão](README.md#struct-typing) usa comentários locais ao arquivo. O compilador ignora as anotações. Exemplo de definição e de uso em um bloco de parâmetros de uma rotina:

```uniface
;@type TContato {
;    string nome
;    string? email
;    string[] telefones
;}

params
    struct pContato : in ;@type TContato
endparams
```

Use `pContato->nome` e, para um elemento repetido, `pContato->telefones{2}`. Respeite a caixa dos membros. O plugin aceita tipos aninhados, interpreta `?` como opcional e `[]` como repetição. Feche o tipo com `;}` e use `;;` para notas dentro dele. Evite nomes de tipos nativos e o alias `number` ao nomear uma estrutura.

O diagnóstico compara atribuições simples. Aceita `numeric` com `float` e permite `any`. Expressões, literais, chamadas e tipos desconhecidos ficam fora dessa verificação. Confira esses casos ao revisar a rotina.

## Catálogo de instruções

As 182 entradas de [GetStatementList](src/code/getStatementList.use.case.ts) incluem comandos, delimitadores e variantes. Para consultar exemplos e a posição dos modificadores, veja [statementSyntax](src/code/statementSyntax.ts). Os links nos nomes reproduzem os destinos do plugin. Onde o nome aparece sem link, o catálogo não fornece a página específica.

**Como ler os dois catálogos** — Os parâmetros são os rótulos de ajuda do editor, não uma assinatura para copiar. Podem reunir alternativas, como posição ou identificador de item, e omitir argumentos opcionais. Em `entitycopy`, estão listados os três campos iniciais, sem a descrição interna das opções. O traço indica ausência de informação naquele campo. Confira no manual a direção, a obrigatoriedade, os retornos e as restrições da variante usada. Os resumos técnicos mantêm o texto em inglês do plugin. A marca **obsoleto** corresponde a `deprecated` no código da extensão.

### Instruções A

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`activate`](https://docs.rocketsoftware.com/bundle/uniface_104/page/activate_fxx1665702529732.html) | `String InstName`, `Literal LitOperationName`, `String ArgumentList` | Calls an operation on a component instance. |
| [`addmonths`](https://docs.rocketsoftware.com/bundle/uniface_104/page/addmonths_exh1665702554603.html) | `String Months`, `String Date`, `String ReferenceDate` | Adds the specified number of months to the date, storing the result of the calculation in $result. |
| [`apexit`](https://docs.rocketsoftware.com/bundle/uniface_104/page/apexit_gyd1665702578128.html) | — | Ends the application session immediately. |
| [`apstart`](https://docs.rocketsoftware.com/bundle/uniface_104/page/apstart_kww1665703003587.html) | — | Pass control of the application to the component manager. |
| [`askmess`](https://docs.rocketsoftware.com/bundle/uniface_104/page/askmess_flv1665703003661.html) | `String MessageText`, `String MessageTitle`, `String Replies` | Display a message and wait for the user's response. |

### Instruções B

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`blockdata`](https://docs.rocketsoftware.com/bundle/uniface_104/page/blockdata_ttw1665702607229.html) | `String BlockName`, `String Delimiter`, `String text` | Defines a constant block of text. |
| [`break`](https://docs.rocketsoftware.com/bundle/uniface_104/page/break_wrg1665702578278.html) | — | Unconditionally exit a loop initiated by for, forentity, forlist, repeat, or while. |

### Instruções C

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`call`](https://docs.rocketsoftware.com/bundle/uniface_104/page/call_bka1665702579213.html) | `Literal Library`, `Literal LitFunctionName`, `String ArgumentList` | Execute the specified function or global ProcScript. |
| `callfieldtrigger` | — | — |
| [`case`](https://docs.rocketsoftware.com/bundle/uniface_104/page/case_ajr1665703003743.html) | — | Defines a case in a selectcase block. |
| [`catch`](https://docs.rocketsoftware.com/bundle/uniface_104/page/catch_lhc1665702761265.html) | `Numeric ErrorNumbers` | In a try...endtry block, introduces the code to catch and handle exceptions. |
| [`clear`](https://docs.rocketsoftware.com/bundle/uniface_104/page/clear_fas1665702598144.html) | `String Entity` | Clear data from the component or entity. |
| [`close`](https://docs.rocketsoftware.com/bundle/uniface_104/page/close_ifn1665702634315.html) | `String PathName` | Log off from the specified path or from all paths. |
| [`clrmess`](https://docs.rocketsoftware.com/bundle/uniface_104/page/clrmess_ylq1665702607548.html) | — | Clear all text from the message frame and message line. |
| [`colorbox`](https://docs.rocketsoftware.com/bundle/uniface_104/page/colorbox_gix1665702628957.html) | `String Color` | Start the Microsoft Windows Color dialog box. |
| [`commit`](https://docs.rocketsoftware.com/bundle/uniface_104/page/commit_lpl1665702560927.html) | `String PathString` | Commit a transaction to a DBMS or path. |
| [`compare`](https://docs.rocketsoftware.com/bundle/uniface_104/page/compare_pbt1665702752111.html) | `String FieldList`, `Literal LitFieldName`, `String Entity` | Compare fields of two adjacent occurrences. |
| [`componentToStruct`](https://docs.rocketsoftware.com/bundle/uniface_104/page/componenttostruct_lgx1665702565961.html) | `struct or any StructTarget`, `String EntityName` | Writes component data to a Struct. |
| [`creocc`](https://docs.rocketsoftware.com/bundle/uniface_104/page/creocc_yrm1665702560304.html) | `String Entity`, `Number OccurrenceNumber` | Creates an empty occurrence of the specified entity. |
| [`curoccvideo`](https://docs.rocketsoftware.com/bundle/uniface_104/page/curoccvideo_ogj1665702645130.html) | `String Entity`, `String AttributeList` | Set the video properties for fields of the current occurrence. |

### Instruções D

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`debug`](https://docs.rocketsoftware.com/bundle/uniface_104/page/debug_tby1665703003886.html) | — | Start the Uniface Debugger. |
| [`delete`](https://docs.rocketsoftware.com/bundle/uniface_104/page/delete_qcg1665702560609.html) | — | Deletes the current occurrence from the database. |
| [`deleteinstance`](https://docs.rocketsoftware.com/bundle/uniface_104/page/deleteinstance_hye1665702580163.html) | `String InstanceName` | Deletes an instance of a component. |
| [`deletesetting`](https://docs.rocketsoftware.com/bundle/uniface_104/page/deletesetting_amg1665702698150.html) | `String Source`, `String Setting`, `String Topic` | Delete initialization settings, environment variables, or runtime settings. |
| [`delitem`](https://docs.rocketsoftware.com/bundle/uniface_104/page/delitem_qcg1665702554103.html) | `String List`, `Number N`, `String Index` | Deletes an item from a list. |
| [`dircreate`](https://docs.rocketsoftware.com/bundle/uniface_104/page/dircreate_geg1665702569579_2.html) | `String NewDirPath` | Create the specified directory in the working directory. |
| [`dirdelete`](https://docs.rocketsoftware.com/bundle/uniface_104/page/dirdelete_btv1665702570243_2.html) | `String DirPath` | Delete the specified directory. |
| [`dirrename`](https://docs.rocketsoftware.com/bundle/uniface_104/page/dirrename_ocm1665702570475.html) | `String DirPath`, `String NewDirName` | Rename the specified directory. |
| [`discard`](https://docs.rocketsoftware.com/bundle/uniface_104/page/discard_lsx1665702598541.html) | `String Entity`, `Number FromOccurrence and ToOccurrence` | Remove one or more occurrences from the component and the hitlist. |
| [`display`](https://docs.rocketsoftware.com/bundle/uniface_104/page/display_ojk1665702596093.html) | `Literal LitFieldName` | Presents the form on the screen as display-only. |
| [`displaylength`](https://docs.rocketsoftware.com/bundle/uniface_104/page/displaylength_deprecated__smc1665702782435.html) **obsoleto** | — | — |
| [`done`](https://docs.rocketsoftware.com/bundle/uniface_104/page/done_lpo1665702578918.html) | — | Exit from the ProcScript module without changing $status. |

### Instruções E

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`edit`](https://docs.rocketsoftware.com/bundle/uniface_104/page/edit_gwk1665702595783.html) | `Literal LitFieldName` | Display the component in preparation for user input. |
| [`eject`](https://docs.rocketsoftware.com/bundle/uniface_104/page/eject_vud1665702751551.html) | — | Eject a page when printing. |
| [`else`](https://docs.rocketsoftware.com/bundle/uniface_104/page/else_gsf1665703004031.html) | — | Introduces a logical expression in an if/endif conditional block. |
| [`elsecase`](https://docs.rocketsoftware.com/bundle/uniface_104/page/elsecase_oek1665703004166.html) | — | Marks the ProcScript to be executed if none of the case expressions match in a selectcase block. |
| [`elseif`](https://docs.rocketsoftware.com/bundle/uniface_104/page/elseif_kyp1665703004235.html) | — | Defines a condition to be evaluated in an if/endif conditional block. |
| [`end`](https://docs.rocketsoftware.com/bundle/uniface_104/page/end_rjw1665702578992.html) | — | Marks the end of a ProcScript module, operation, or trigger. |
| [`endfor`](https://docs.rocketsoftware.com/bundle/uniface_104/page/endfor_riw1665703004306.html) | — | Ends a loop processing block started by for, forentity, or forlist. |
| [`endif`](https://docs.rocketsoftware.com/bundle/uniface_104/page/endif_jzj1665703004378.html) | — | Defines the end of an if conditional block. |
| [`endjavascript`](https://docs.rocketsoftware.com/bundle/uniface_104/page/endjavascript_jao1665703004447.html) | — | Defines the end of a JavaScript block. |
| [`endparams`](https://docs.rocketsoftware.com/bundle/uniface_104/page/endparams_qhv1665703004517.html) | — | Defines the end of a params block. |
| [`endscope`](https://docs.rocketsoftware.com/bundle/uniface_104/page/endscope_ldz1665703004586.html) | — | Declares the end of a scope block in a Dynamic Server Page. |
| [`endselectcase`](https://docs.rocketsoftware.com/bundle/uniface_104/page/endselectcase_npg1665703004658.html) | — | Defines the end of a selectcase conditional block. |
| [`endtry`](https://docs.rocketsoftware.com/bundle/uniface_104/page/endtry_mrq1665702761335.html) | — | Defines the end of a try...endtry block used to handle exceptions. |
| [`endvariables`](https://docs.rocketsoftware.com/bundle/uniface_104/page/endvariables_wlt1665703004731.html) | — | Defines the end of a variables block. |
| [`endwhile`](https://docs.rocketsoftware.com/bundle/uniface_104/page/endwhile_alf1665703004801.html) | — | Ends a while loop. |
| [`entitycopy`](https://docs.rocketsoftware.com/bundle/uniface_104/page/entitycopy_liq1665702696660.html) | `String Source`, `String Target`, `String OptionList` | Copy one or more entity occurrences from a source database or XML file to another. |
| [`entry`](https://docs.rocketsoftware.com/bundle/uniface_104/page/entry_aqg1665702579072.html) | — | Declare a ProcScript entry, a script module that can be invoked from within the same component. |
| [`erase`](https://docs.rocketsoftware.com/bundle/uniface_104/page/erase_ztw1665702560685.html) | `String Entity` | Activate the delete or deleteUp trigger for all occurrences in the component. |
| [`exit`](https://docs.rocketsoftware.com/bundle/uniface_104/page/exit_hyy1665702577902.html) | `Number Expression`, `String InstName` | Exits the current component instance and returns to the previous or specified instance. |

### Instruções F

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`fieldsyntax`](https://docs.rocketsoftware.com/bundle/uniface_104/page/fieldsyntax_deprecated__dau1665702630593.html) **obsoleto** | — | — |
| [`fieldvideo`](https://docs.rocketsoftware.com/bundle/uniface_104/page/fieldvideo_deprecated__gvt1665702645684.html) **obsoleto** | — | — |
| [`filebox`](https://docs.rocketsoftware.com/bundle/uniface_104/page/filebox_nov1665702568299.html) | `String Filter`, `String DefaultDirectory` | Displays a file selection box. |
| [`filecopy`](https://docs.rocketsoftware.com/bundle/uniface_104/page/filecopy_zzz1665702571008.html) | `String FilePath`, `String DirPath`, `String NewFilePath` | Copy a file to a target location. |
| [`filedelete`](https://docs.rocketsoftware.com/bundle/uniface_104/page/filedelete_ini1665702571454.html) | `String FilePath` | Delete the specified file. |
| [`filedump`](https://docs.rocketsoftware.com/bundle/uniface_104/page/filedump_mjx1665702567776.html) | `String Source`, `String FileName`, `String UnicodeFormat`, `String CharSet` | Copy the contents of the source object to the specified file. |
| [`fileload`](https://docs.rocketsoftware.com/bundle/uniface_104/page/fileload_rxb1665702568451.html) | `String FilePath`, `String Target`, `String UnicodeFormat`, `String CharSet` | Copy the contents of a file into a field or variable. |
| [`filemove`](https://docs.rocketsoftware.com/bundle/uniface_104/page/filemove_nye1665702572153.html) | `String FilePath`, `String DirPath`, `String NewFilePath` | Move the specified file to the target location. |
| [`filerename`](https://docs.rocketsoftware.com/bundle/uniface_104/page/filerename_ehj1665702570774.html) | `String FilePath`, `String NewFileName` | Rename a file in the same directory. |
| [`finally`](https://docs.rocketsoftware.com/bundle/uniface_104/page/finally_nab1665702580017.html) | — | Declares ProcScript inside a try-endtry block that must be executed, regardless of whether an exception occurs or not. |
| [`findkey`](https://docs.rocketsoftware.com/bundle/uniface_104/page/findkey_dey1665702662999.html) | `String Entity`, `Number KeyNumber` | Check if the key value of an entity exists. |
| [`flush`](https://docs.rocketsoftware.com/bundle/uniface_104/page/flush_zyq1665702572315.html) | `String ZipArchive`, `String XmlFile` | Complete a file management transaction for the specified open zip archive or XML file, then close the file. |
| `for` | — | — |
| `forentity` | — | — |
| `forlist` | — | — |
| `forlist/id` | — | — |
| `from` | — | — |

### Instruções G

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`getitem`](https://docs.rocketsoftware.com/bundle/uniface_104/page/getitem_tud1665702559677.html) | `String Target`, `String IndexList AssociativeList`, `Number Index`, `String ItemID` | Copy an item from a list to a field or variable. |
| [`getlistitems`](https://docs.rocketsoftware.com/bundle/uniface_104/page/getlistitems_xdu1665702560072.html) | `String IndexedList AssociativeList`, `String Field`, `String IdField`, `String ValueField`, `String Entity` | Copy multiple items from a list into a field or variable. |
| [`goto`](https://docs.rocketsoftware.com/bundle/uniface_104/page/goto_agv1665703005070.html) | `String Label` | Branch unconditionally to the specified label. |

### Instruções H

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`help`](https://docs.rocketsoftware.com/bundle/uniface_104/page/help_cfj1665702607852.html) | `String Topic`, `String LogicalName`, `String Keyword`, `String HelpMessage`, `String VertPos , HorizPos , VertSize , and HorizSize` | Display help information, either a Uniface help message or information from the native help system. |

### Instruções I

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`if`](https://docs.rocketsoftware.com/bundle/uniface_104/page/if_hoe1665702578676.html) | `Boolean Condition` | Define an if/endif conditional block. |

### Instruções J

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`javascript`](https://docs.rocketsoftware.com/bundle/uniface_104/page/javascript_gst1665703005142.html) | — | Declares a JavaScript block in a client-side trigger or operation. |
| [`jsonToStruct`](https://docs.rocketsoftware.com/bundle/uniface_104/page/jsontostruct_uob1665702567324.html) | `struct or any StructTarget`, `string JsonSource` | Convert a JSON text to a Struct. |

### Instruções L

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`ldircreate`](https://docs.rocketsoftware.com/bundle/uniface_104/page/ldircreate_cst1665702570102_2.html) | `String NewDirPath` | Create the specified directory in the working directory, ignoring redirections in the assignment file. |
| [`ldirdelete`](https://docs.rocketsoftware.com/bundle/uniface_104/page/ldirdelete_wpo1665702570394_2.html) | `String DirPath` | Delete the specified directory, ignoring any redirections in the assignment file. |
| [`ldirrename`](https://docs.rocketsoftware.com/bundle/uniface_104/page/ldirrename_evz1665702570697.html) | `String DirPath`, `String NewDirName` | Rename the specified directory, ignoring redirections in the assignment file. |
| [`length`](https://docs.rocketsoftware.com/bundle/uniface_104/page/length_deprecated__hxd1665702606673.html) **obsoleto** | — | — |
| [`lfilecopy`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lfilecopy_bis1665702571366.html) | `String FilePath`, `String DirPath`, `String NewFilePath` | Copy a local file to a local location. File locations specified in the assignment file are ignored. |
| [`lfiledelete`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lfiledelete_dja1665702571611.html) | `String FilePath` | Delete the specified file, ignoring file redirections in the assignment file. |
| [`lfiledump`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lfiledump_qot1665702571691.html) | `String Source`, `String FileName`, `String UnicodeFormat`, `String CharSet` | Copy the contents of the source object to the specified file on the local file system, ignoring file redirections that might occur in the assignment file. |
| [`lfileload`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lfileload_cnw1665702572057.html) | `String FilePath`, `String Target`, `String UnicodeFormat`, `String CharSet` | Copy the contents of a file into a field or variable, ignoring any file redirections in the assignment file. |
| [`lfilemove`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lfilemove_uow1665702572236.html) | `String FilePath`, `String DirPath`, `String NewFilePath` | Move a local file to a local directory, ignoring any file redirections in the assignment file. |
| [`lfilerename`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lfilerename_oyn1665702570922.html) | `String FilePath`, `String NewFileName` | Rename a file in the same directory, ignoring any file redirections in the assignment file. |
| [`lflush`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lflush_fvu1665702572458.html) | `String ZipArchive`, `String XmlFile` | Complete a file management transaction for the specified open zip archive or XML file, then close the file, ignoring any file redirections in the assignment file. |
| [`lock`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lock_mks1665703005217.html) | — | Lock the current occurrence in the database. |
| [`lookup`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lookup_ebm1665702598309.html) | — | Count the number of occurrences that match the current profile. |
| [`lowercase`](https://docs.rocketsoftware.com/bundle/uniface_104/page/lowercase_deprecated__rnc1665703005296.html) **obsoleto** | — | — |

### Instruções M

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`macro`](https://docs.rocketsoftware.com/bundle/uniface_104/page/macro_yas1665702606127.html) | `String RequestCodes` | Place the specified structure editor request in the event input queue of a form component. |
| [`message`](https://docs.rocketsoftware.com/bundle/uniface_104/page/message_ubi1665702607312.html) | `String MessageText` | Display the specified string in the message line (if it is available), or an interactive dialog box. |
| [`moveocc`](https://docs.rocketsoftware.com/bundle/uniface_104/page/moveocc_byy1665703005368.html) | `String Entity`, `Number OccurrenceNumber`, `String FieldList` | Move the field values of the current occurrence to another occurrence. |

### Instruções N

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`newinstance`](https://docs.rocketsoftware.com/bundle/uniface_104/page/newinstance_ryt1665702577808.html) | `String ComponentName`, `String Handle`, `String InstanceName`, `String InstanceProperties` | Creates a new instance of a component. |
| [`nodebug`](https://docs.rocketsoftware.com/bundle/uniface_104/page/nodebug_hzl1665703003956.html) | — | Return focus to the application. For the character mode Debugger, stop the Debugger. |
| [`numgen`](https://docs.rocketsoftware.com/bundle/uniface_104/page/numgen_nlv1665703005447.html) | `String CounterName`, `Number Increment`, `String LibName` | Increment the value of the specified counter. |
| [`numset`](https://docs.rocketsoftware.com/bundle/uniface_104/page/numset_mbq1665703005578.html) | `String CounterName`, `Number InitialValue`, `String LibraryName` | Initialize the value of the specified counter. |

### Instruções O

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`open`](https://docs.rocketsoftware.com/bundle/uniface_104/page/open_soa1665702524341.html) | `String LogonParameters`, `String Name`, `String UserName`, `String Password`, `String UST`, `String PathName`, `/net` | Open the specified DBMS or path, or connect to the Uniface Router. |
| [`operation`](https://docs.rocketsoftware.com/bundle/uniface_104/page/operation_kek1665703005651.html) | `Literal OperationName`, `Literal PredefinedOperationName`, `Literal ScopeBlock`, `Literal ParamsBlock`, `Literal VariablesBlock` | Declare an operation ProcScript module. |

### Instruções P

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| `params` | — | — |
| [`partner`](https://docs.rocketsoftware.com/bundle/uniface_104/page/partner_kbj1665702595703.html) | — | Modifies a declaration to indicate that the declared operation or handle cannot be called or used by another component. In combination with the web keyword, it prevents the operation or trigger of a Dynamic Server Page from being directly invoked |
| [`postmessage`](https://docs.rocketsoftware.com/bundle/uniface_104/page/postmessage_wtd1665702577667.html) | `String Destination`, `String MessageId`, `String MessageData`, `String InstancePath`, `String InstanceName`, `String NetworkMnemonic`, `String HostId`, `String PortNumber`, `String UserName`, `String SymbolicName` | Send a message from one component instance to another. |
| [`print`](https://docs.rocketsoftware.com/bundle/uniface_104/page/print_xtn1665702606752.html) | `String PrintJobModel`, `String PrintMode`, `String USE_SYSTEM_SETTINGS` | Activate printing. |
| [`printbreak`](https://docs.rocketsoftware.com/bundle/uniface_104/page/printbreak_mqg1665702688475.html) | `String BreakFrameName` | Print the specified break frame. |
| [`proccompile`](https://docs.rocketsoftware.com/bundle/uniface_104/page/proccompile_cbb1665703005736.html) | `String ProcScript`, `ContextList` | Compile a piece of ProcScript at runtime, as an expression or condition. |
| [`public`](https://docs.rocketsoftware.com/bundle/uniface_104/page/public_shx1665702583127.html) | — | Modifies a declaration to indicate that the declared operation or handle is available for external use and can be called or used by another component. |
| [`pulldown`](https://docs.rocketsoftware.com/bundle/uniface_104/page/pulldown_kyz1665702608722.html) | `String MenuBar` | Activate or load the specified menu bar. |
| [`putitem`](https://docs.rocketsoftware.com/bundle/uniface_104/page/putitem_ndm1665702662916.html) | `String IndexedList AssociativeList`, `Number Index`, `String ItemId`, `String ItemValue` | Add or replace an item in a list. |
| [`putlistitems`](https://docs.rocketsoftware.com/bundle/uniface_104/page/putlistitems_lpk1665702708140.html) | `String IndexedList AssociativeList`, `String Source`, `String Field IdField ValueField`, `String Entity` | Copy data from a group of fields or variables into a list. |
| [`putmess`](https://docs.rocketsoftware.com/bundle/uniface_104/page/putmess_ubo1665702607631.html) | `String MessageText` | Append text to the message frame. |

### Instruções R

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`read`](https://docs.rocketsoftware.com/bundle/uniface_104/page/read_hcs1665703005814.html) | `Number Index`, `Number n`, `String SelectionCriteria`, `String DMLSelectionCriteria`, `String Condition`, `String OrderBySpecs` | Fetch an occurrence from the hitlist. |
| [`reconnect`](https://docs.rocketsoftware.com/bundle/uniface_104/page/reconnect_qnx1665702574893.html) | `String EntityName` | Reconnect data loaded from a disconnected record set (XML, JSON, or Struct) with the occurrences in a component and database (if connected). |
| [`refresh`](https://docs.rocketsoftware.com/bundle/uniface_104/page/refresh_whl1665702772305.html) | — | Redraw the current Form component in character mode only. |
| [`release`](https://docs.rocketsoftware.com/bundle/uniface_104/page/release_oom1665702598230.html) | `String Entity` | Release database controls. |
| [`reload`](https://docs.rocketsoftware.com/bundle/uniface_104/page/reload_xpg1665702707055.html) | — | Reread and lock the current occurrence from the database. |
| [`remocc`](https://docs.rocketsoftware.com/bundle/uniface_104/page/remocc_fpg1665702560533.html) | `String Entity`, `Number OccurrenceNumber` | Mark an occurrence of the specified entity for deletion at the next store. |
| [`repeat`](https://docs.rocketsoftware.com/bundle/uniface_104/page/repeat_unf1665702578355.html) | `Boolean Condition` | Define a repeat/until loop. |
| [`reset`](https://docs.rocketsoftware.com/bundle/uniface_104/page/reset_ukk1665702596834.html) | `Literal ProcScriptFunction` | Reset the value of the specified ProcScript function to 0. |
| [`rethrow`](https://docs.rocketsoftware.com/bundle/uniface_104/page/rethrow_bzp1665702760995.html) | — | Rethrows an exception that was caught in a catch block. |
| [`retrieve`](https://docs.rocketsoftware.com/bundle/uniface_104/page/retrieve_cyd1665702599286.html) | `String Entity` | Activate the read trigger for the first outermost entity and all related entities, or for a specific entity. |
| [`retrieve/a`](https://docs.rocketsoftware.com/bundle/uniface_104/page/retrieve_a_qbv1665702599441.html) | `String Entity` | Retrieve multiple additional occurrences of the specified entity without discarding the hitlist. |
| [`retrieve/o`](https://docs.rocketsoftware.com/bundle/uniface_104/page/retrieve_o_kld1665702599590.html) | `String Entity` | Attempt to locate an occurrence of an entity using the current primary key value. |
| [`retrieve/reconnect`](https://docs.rocketsoftware.com/bundle/uniface_104/page/retrieve_reconnect_thr1665702690548.html) | `String EntityName` | Reconnect data loaded from a disconnected record set (XML, JSON, or Struct) with the occurrences in a database or component. |
| [`retrieve/x`](https://docs.rocketsoftware.com/bundle/uniface_104/page/retrieve_x_ltv1665702599361.html) | `String Entity` | Retrieve an additional occurrence of the specified entity without discarding the hitlist. |
| [`return`](https://docs.rocketsoftware.com/bundle/uniface_104/page/return_ckg1665702579864.html) | `Any Expression` | Exit from the ProcScript module, optionally returning a value to $status. |
| [`returns`](https://docs.rocketsoftware.com/bundle/uniface_104/page/returns_eva1665702625026.html) | `String DataType` | Define the returned data type of a function or entry. |
| [`rollback`](https://docs.rocketsoftware.com/bundle/uniface_104/page/rollback_csi1665702634389.html) | `String PathString` | Undo the transaction (if supported by DBMS). |
| [`run`](https://docs.rocketsoftware.com/bundle/uniface_104/page/run_deprecated__qiy1665703006046.html) **obsoleto** | `String FormDefinition`, `String VerticalPosition , HorizontalPosition , VerticalSize and HorizontalSize` | Starts the specified Form. |

### Instruções S

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`scan`](https://docs.rocketsoftware.com/bundle/uniface_104/page/scan_deprecated__hsn1665702783399.html) **obsoleto** | — | — |
| `scope` | — | — |
| [`selectcase`](https://docs.rocketsoftware.com/bundle/uniface_104/page/selectcase_bdw1665702578600.html) | `String MatchExpression , Expression` | Define a block of conditional case selections. |
| [`selectdb`](https://docs.rocketsoftware.com/bundle/uniface_104/page/selectdb_ubp1665702661359.html) | `Literal LitFieldName`, `String Function`, `String Entity`, `Number Index`, `String SelectionCriteria`, `String Condition`, `String Destination` | Calculate aggregate values for specified fields in the database. |
| [`set`](https://docs.rocketsoftware.com/bundle/uniface_104/page/set_qfg1665702596984.html) | `Literal ProcScriptFunction` | Set the value of the specified ProcScript function to 1 (TRUE). |
| [`setformfocus`](https://docs.rocketsoftware.com/bundle/uniface_104/page/setformfocus_tod1665702665614.html) | `String InstanceName` | Set the focus to the specified component instance. |
| [`setocc`](https://docs.rocketsoftware.com/bundle/uniface_104/page/setocc_vhw1665702560221.html) | `String Entity`, `Number OccurrenceNumber` | Make a specific occurrence the current occurrence. |
| [`show`](https://docs.rocketsoftware.com/bundle/uniface_104/page/show_qgc1665702595858.html) | — | Display or refresh a form component, synchronizing the display and updating field and property values. |
| [`skip`](https://docs.rocketsoftware.com/bundle/uniface_104/page/skip_zdt1665702751625.html) | `String Expression` | Skip the specified number of lines when printing. |
| [`sleep`](https://docs.rocketsoftware.com/bundle/uniface_104/page/sleep_zpr1665703006120.html) | `Number Ticks` | Set the current Uniface process in sleep mode for the specified amount of time. |
| [`soap`](https://docs.rocketsoftware.com/bundle/uniface_104/page/soap_znh1665702582685.html) | — | Declares that the operation can be activated by a SOAP request. |
| [`sort`](https://docs.rocketsoftware.com/bundle/uniface_104/page/sort_jei1665702553041.html) | `String Entity`, `String FieldName`, `String SortCriteria` | Sort the occurrences in the hitlist for the specified entity. |
| [`sort/list`](https://docs.rocketsoftware.com/bundle/uniface_104/page/sort_list_kes1665702553734.html) | `String List`, `String SortElement`, `String SortOptions` | Sort an associative list, an indexed list, or an indexed list of sub-lists. |
| [`spawn`](https://docs.rocketsoftware.com/bundle/uniface_104/page/spawn_rtx1665702772229.html) | `String OSCommand` | Pass the specified command to the operating system. |
| [`sql`](https://docs.rocketsoftware.com/bundle/uniface_104/page/sql_fvo1665702607150.html) | `String DMLStatement`, `String PathString` | Pass a DML statement to the specified DBMS path. |
| [`store`](https://docs.rocketsoftware.com/bundle/uniface_104/page/store_kgi1665702560769.html) | `String Entity` | Initiate validation and storage of all occurrences marked as modified. It activates the appropriate validation triggers as required, followed by the write and delete triggers. |
| [`stripattributes`](https://docs.rocketsoftware.com/bundle/uniface_104/page/stripattributes_fgf1665702617809.html) | — | Remove character attributes, frames, and rulers from Source and put the result in Target. |
| [`structToComponent`](https://docs.rocketsoftware.com/bundle/uniface_104/page/structtocomponent_lln1665702574971.html) | `Struct StructSource` | Converts data from a Struct or collection of Structs into the entities and occurrences in the component. |
| [`structToJson`](https://docs.rocketsoftware.com/bundle/uniface_104/page/structtojson_xwl1665702567400.html) | `string JsonTarget`, `struct or any StructSource` | Convert a Struct to a JSON text, as an object or an array. |
| [`structToXml`](https://docs.rocketsoftware.com/bundle/uniface_104/page/structtoxml_kwk1665702698713.html) | `xmlstream XmlTarget`, `struct StructSource` | Convert a Struct to XML, without a schema. |
| [`structToXml/schema`](https://docs.rocketsoftware.com/bundle/uniface_104/page/structtoxml_schema_yyu1665702700014.html) | `xmlstream , string , or any XmlTarget`, `struct or any StructSource`, `String Schema`, `String StartingPoint` | Convert a Struct to XML using a schema. |

### Instruções T

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`throw`](https://docs.rocketsoftware.com/bundle/uniface_104/page/throw_ccf1665702761572.html) | `Numeric ErrorNumber`, `String Description`, `String AdditionalInformation` | Throw an exception. |
| [`throw/list`](https://docs.rocketsoftware.com/bundle/uniface_104/page/throw_list_sly1665702761643.html) | `String ExceptionInfo` | Throw an exception with exception information provided as a Uniface list. |
| [`throws`](https://docs.rocketsoftware.com/bundle/uniface_104/page/throws_wnu1665702760924.html) | — | Declares that any runtime error ($procerror) that occurs in the module will be regarded as an exception. |
| `to` | — | — |
| `trigger` | — | — |
| [`try`](https://docs.rocketsoftware.com/bundle/uniface_104/page/try_sal1665702761072.html) | — | A try block specifies a ProcScript instruction, or set of instructions, that could raise an exception. |

### Instruções U

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`u_condition`](https://docs.rocketsoftware.com/bundle/uniface_104/page/u_condition_gmx1665702661506.html) | `String SelectionExpression` | Provide a DBMS-independent profile for selection in read and selectdb statements. |
| [`u_where`](https://docs.rocketsoftware.com/bundle/uniface_104/page/u_where_ffb1665702661430.html) | — | Provide a DBMS-independent profile for selection with read and selectdb. |
| [`undeclare`](https://docs.rocketsoftware.com/bundle/uniface_104/page/undeclare_dik1665702666914.html) | `String ModuleType`, `String ModuleName` | Force the specified ProcScript module to be ignored during compilation. |
| [`until`](https://docs.rocketsoftware.com/bundle/uniface_104/page/until_axb1665703006200.html) | — | Clause in a repeat statement that must evaluate to TRUE before the repeat loop can complete. |
| [`uppercase`](https://docs.rocketsoftware.com/bundle/uniface_104/page/uppercase_deprecated__zbh1665703006270.html) **obsoleto** | — | — |

### Instruções V

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`validate`](https://docs.rocketsoftware.com/bundle/uniface_104/page/validate_tvk1665703006345.html) | — | Validate all data marked as modified. |
| [`validatefield`](https://docs.rocketsoftware.com/bundle/uniface_104/page/validatefield_jwi1665702576586.html) | `String Field` | Validate a field of the current occurrence. |
| [`validatekey`](https://docs.rocketsoftware.com/bundle/uniface_104/page/validatekey_fdp1665702576817.html) | `Entity`, `KeyNumber` | Validate a key of the current occurrence. |
| [`validateocc`](https://docs.rocketsoftware.com/bundle/uniface_104/page/validateocc_bwv1665702576896.html) | `Entity` | Validate an occurrence. |
| `variables` | — | — |

### Instruções W

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`web`](https://docs.rocketsoftware.com/bundle/uniface_104/page/web_zbc1665702583540.html) | — | Declares that the trigger or operation can be called from a web client, or that its data can be included in the DSP request-response exchange of other triggers or operations. |
| [`webactivate`](https://docs.rocketsoftware.com/bundle/uniface_104/page/webactivate_ocl1665702595428.html) | `String InstanceName`, `String OperationName`, `String Parameters` | Sends an instruction to the browser to invoke an operation. |
| [`webdefinitions`](https://docs.rocketsoftware.com/bundle/uniface_104/page/webdefinitions_mez1665702540201.html) | — | Use the current component to load channels in $webinfo. |
| [`webgen`](https://docs.rocketsoftware.com/bundle/uniface_104/page/webgen_gna1665702540285.html) | `String LayoutFile`, `String OutputFile` | Generate an XHTML document from the layout definition and the component definition of a static server page. |
| [`webget`](https://docs.rocketsoftware.com/bundle/uniface_104/page/webget_jfa1665702540666.html) | — | Load data from a client request into a static server page (USP), reconnect to the database if applicable, set a current occurrence, and activate a detail or error trigger, if required. |
| [`weblayout`](https://docs.rocketsoftware.com/bundle/uniface_104/page/weblayout_fpa1665702539028.html) | `String FileName` | Copies the layout of the dynamic server page instance and prepares to send it to the browser. |
| [`webload`](https://docs.rocketsoftware.com/bundle/uniface_104/page/webload_wro1665702574572.html) | — | Loads data from a JSON stream in $webinfo("data") into a component. |
| [`webmessage`](https://docs.rocketsoftware.com/bundle/uniface_104/page/webmessage_llj1665702684093.html) | `String Message`, `String PropertyList` | Displays a message in a dialog box in the browser. |
| `weboperation` | — | — |
| [`websave`](https://docs.rocketsoftware.com/bundle/uniface_104/page/websave_idq1665702567079.html) | — | Writes a JSON stream from the data in a component to $webinfo("data"). |
| [`websetocc`](https://docs.rocketsoftware.com/bundle/uniface_104/page/websetocc_pfj1665702684183.html) | — | Sets the current occurrence according to the information received from the DSP client. |
| [`webtrigger`](https://docs.rocketsoftware.com/bundle/uniface_104/page/webtrigger_ldg1665702595527.html) | — | Define a trigger in a DSP that will be executed on the client browser. |
| [`while`](https://docs.rocketsoftware.com/bundle/uniface_104/page/while_kfr1665702578830.html) | `Boolean Condition` | Define a while/endwhile loop. |
| [`write`](https://docs.rocketsoftware.com/bundle/uniface_104/page/write_nht1665702561308.html) | — | Write the current occurrence to the database. |

### Instruções X

| Nome | Parâmetros do editor | Efeito |
| --- | --- | --- |
| [`xmlload`](https://docs.rocketsoftware.com/bundle/uniface_104/page/xmlload_vuu1665702574732.html) | `String XmlSource`, `String DTDName`, `String DTDMappaing` | Load data from an XML stream into occurrences drawn on the component. |
| [`xmlsave`](https://docs.rocketsoftware.com/bundle/uniface_104/page/xmlsave_ebq1665702566280.html) | `String XmlTarget`, `String DTDName`, `String DTDMapping` | Places component data in an XML stream. |
| [`xmlToStruct`](https://docs.rocketsoftware.com/bundle/uniface_104/page/xmltostruct_svz1665702699008.html) | `struct or any StructTarget`, `String XmlDocument`, `String SchemaList` | Convert an XML document to a Struct. |
| [`xmlvalidate`](https://docs.rocketsoftware.com/bundle/uniface_104/page/xmlvalidate_jgs1665702758516.html) | `String XMLStream`, `String ValidationData` | Validate an XML stream. |

## Catálogo de ProcFunctions

As 228 entradas de [GetUnifaceProcFunctionList](src/code/getUnifaceProcFunctionList.use.case.ts) usam os [links da extensão](src/code/unifaceProcFunctionLinks.ts). Consulte o efeito descrito antes de usar uma função em uma expressão ou como destino de atribuição. Por exemplo, `$length` calcula um comprimento e `$status` permite ler ou definir o código de condição.

### ProcFunctions $A

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$about`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/cau1665703006644.html) | — | Returns information about the current Uniface installation, version, and platform. |
| [`$abs`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/yql1719661049663.html) | `numeric X` | Return the absolute value of a numeric value. |
| [`$acos`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/vyi1719662027228.html) | `numeric X` | Return the arc cosine of X. |
| [`$applname`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/yga1665702577055.html) | — | Return the name of the Application Shell. |
| [`$applproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ifq1665702843454.html) | `string PropertyList` | Set the presentation properties of the application shell. |
| [`$appltitle`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/qfx1665702843526.html) | — | Return or set the window title bar text of a Uniface Windows application. |
| [`$asin`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ryl1665702781725.html) | `numeric X` | Return the arc sine of X. |
| [`$atan`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/qxl1719657689828.html) | `numeric X` | Return the arc tangent of X. |

### ProcFunctions $B

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$batch`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/dic1665702596168.html) | — | Return the batch mode indicator. |
| [`$bold`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/byz1665703006730.html) | `string Text` | Apply the bold character attribute to a string. |

### ProcFunctions $C

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$callup`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/nzn1665702608560.html) | — | For the trigger that is currently being executed, call that same trigger one level up in the hierarchy. If the trigger is not defined one level up, then the next available level up is called (if applicable). |
| [`$cellinfo`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/dzl1665703006803.html) | `string InstanceName (optional)` | Get an associative list with the dimensions of a character cell in pixels. |
| [`$char`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ryk1687247789740.html) | — | In a Unifield, return the Uniface character code for the key that activated a trigger. |
| [`$check`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/sqy1665702665979.html) | — | Return or set the checked status of a menu item. |
| [`$clearselection`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/nio1665703006876.html) | `string Entity (optional)` | Built-in entity operation that clears the $selected attribute of all occurrences of the entity. |
| [`$clock`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/kbw1665702554427.html) | `string Source (optional)` | Return the system time or convert the argument to the Time data type. |
| [`$collhandle`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jwf1665702562929.html) | `string Entity (optional)` | Returns the handle of the specified entity. |
| [`$columnsyntax`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/are1665702666827.html) | `string Field`, `string AttributeList (optional)` | Set or return the syntax attributes for the field displayed in a column of a grid or multi-occurrence list. |
| [`$componentinfo`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/xkk1665703006949.html) | `string InstanceName`, `string Topic` | Return information about a component instance. |
| [`$componentname`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ndl1665702597453.html) | `string InstanceName (optional)` | Return the name of the component from which the specified instance was created. |
| [`$componentproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mvn1752068459777.html) | `string InstanceName (optional)`, `string Properties (optional)` | Return or set the definition-time widget properties of the current component instance. |
| [`$componenttype`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/oqp1665702597552.html) | `string InstanceName (optional)` | Return the type of the specified component instance. |
| [`$concat`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/vqv1665702782076.html) | `string String1`, `string String2`, `...`, `string String5` | Concatenate up to 5 strings. |
| [`$condition`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/fzj1665702782147.html) | `string Condition`, `string DataList (optional)` | Return the result of evaluating a conditional expression. |
| [`$cos`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/lhq1719663764480.html) | `numeric X` | Return the cosine of X. |
| [`$CurEntProperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/giw1665702613626.html) | `string Entity`, `string Properties (optional)` | Set properties for an inner entity within the current occurrence of its parent entity. |
| [`$curhits`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/xmg1665702599090.html) | `string Entity (optional)` | Return the number of occurrences in the hitlist. |
| [`$curkey`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/sse1719818928383.html) | — | Return the number of the current key in a validateKey or leaveModifiedKey trigger. |
| [`$curline`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/wmy1719769435039.html) | — | Return the line on which the cursor is positioned in the current Unifield. |
| [`$curocc`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/exa1665702598712.html) | `string Entity (optional)` | Return the sequence number of the current occurrence in the hitlist. |
| [`$curoccvideo`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/osa1718948841924.html) | `string Entity`, `string Options (optional)`, `string AttributeList (optional)` | Set or return the video properties for fields of the current occurrence. |
| [`$curword`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/grv1719592389957.html) | — | Return the word on which the cursor is positioned in the current Unifield. |

### ProcFunctions $D

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$dataerrorcontext`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jqe1665702576424.html) | — | Return the context of the last validation error. |
| [`$date`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/qdt1718972098664.html) | `string Source (optional)` | Return the current date or convert the argument to the Date data type. |
| [`$datim`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/wvg1665702554514.html) | `string Source (optional)` | Return the system date and time, or convert the argument to the Datetime data type. |
| [`$dberror`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hms1665702684501.html) | — | Return the error code reported by the DBMS. |
| [`$dberrortext`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/xdy1665702684579.html) | — | Return the text of an error reported by the DBMS. |
| [`$dbocc`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/fio1665702598862.html) | `string Entity (optional)` | Return the sequence number of the current occurrence within the set of occurrences retrieved from the database. |
| [`$decode`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/djt1699862643714.html) | `string Algorithm`, `string Source`, `string Key`, `string Mode (optional)`, `string IV (optional)` | Decrypt or decode data, or verify a message by means of a digital signature. |
| [`$def_charset`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/fmh1665702657664.html) | `string CharacterSet (optional)` | Set or return the value of $DEF_CHARSET, which defines the character set used for storing data in String fields with C packing code. |
| [`$detachedinstances`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/dnh1719419352908.html) | — | Return a list of detached instances. |
| [`$direction`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/xgn1719588741019.html) | — | Return the structure editor mode (Next or Previous). |
| [`$dirlist`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/cif1719499383165_2.html) | `string DirPath`, `string Topic (optional)` | Return the contents of the specified directory. |
| [`$disable`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/air1665702666109.html) | — | Disables a menu item in a menu object. |
| [`$display`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/dcg1665703007237.html) | — | Return the name of the current display device translation table. |
| [`$displaylength`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mmv1665703007311.html) | `string String` | Return the display length of a String when displayed in the system character set. |

### ProcFunctions $E

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$e`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/cab1719662668520.html) | — | Return the value of e (Euler's number), the base of the natural logarithm |
| [`$editmode`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/iqk1665702595933.html) | — | Return or set a value that determines the degree to which a user can change data on the form component. |
| [`$empty`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/kdx1665702752335.html) | `string Frame (optional)` | Return the empty frame status for an entity or named area frame. |
| [`$encode`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/rkb1689666715569.html) | `string Algorithm`, `string Source`, `string Key`, `string Mode (optional)`, `string IV (optional)` | Encrypt data, sign messages with digital signatures, or convert data from one encoding scheme to another. |
| [`$entinfo`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/juq1665702783107.html) | `string Entity`, `string Topic` | Return information about an entity. |
| [`$entityproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/tlm1665702687704.html) | `string Entity`, `string Properties (optional)` | Return or set the current representation properties of an entity. |
| [`$entname`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jnc1665702576977.html) | `string Entity (optional)` | Return the name of the current entity or check for the existence of an entity in the component. |
| [`$equalStructRefs`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/owb1665702565740.html) | `struct Struct1`, `struct Struct2` | Checks whether two variables of type struct reference the same physical Struct. |
| [`$error`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/gst1665702684426.html) | — | Returns the Uniface message number for the error. |
| [`$exp`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/lot1719643272438.html) | `numeric X` | Return the exponential of X (e X ). |
| [`$exp10`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/boh1719653049340.html) | `numeric X` | Return the base 10 exponential of X (10X). |
| [`$expression`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/kmc1665702782290.html) | `string Expression`, `string DataList (optional)` | Return the result of evaluating a nonconditional expression. |

### ProcFunctions $F

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$fact`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/aep1665702782656.html) | `numeric X` | Calculate the factorial of X (X!). |
| [`$fieldcheck`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/swr1665702599962.html) | `string Field (optional)` | Return or set the requirement for field validation. |
| [`$fielddbmod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/aul1665702602685.html) | `string Field (optional)` | Return the modification status of a database field. |
| [`$fielddbvalue`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/qdk1665703007390.html) | `string Field (optional)` | Return the original value of a field as it was retrieved from the database. |
| [`$fieldendmod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ogw1665702600188.html) | `string Field (optional)` | Return the modification status of a field when the field is exited. |
| [`$fieldhandle`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/niu1719679478205.html) | `string Field (optional)` | Return a partner handle to the widget that is currently bound to the specified field of the current occurrence. |
| [`$fieldindb`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/haz1719555440417.html) | `string Field (optional)` | Check whether a field is a database field, or not. |
| [`$fieldinfo`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jxo1665703007536.html) | `string Field`, `string Topic` | Return information about a field. |
| [`$fieldmod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/rjy1665702601052.html) | `string Field (optional)` | Return the modification status of a field. |
| [`$fieldname`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jfn1665702577202.html) | `string Field (optional)` | Return the name of the current field or check for the presence of a specified field in the component. |
| [`$fieldprofile`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/zgd1665703007609.html) | `string Field (optional)` | Return a value that indicates whether the user has entered a profile character in a field. |
| [`$fieldproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/aud1705998763272.html) | `string Field`, `string PropertyList (optional)` | Return or set the current widget properties of an instance of a field. |
| [`$fieldsyntax`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/blp1718891086730.html) | `string Field`, `string AttributeList (optional)` | ProcScript function to change the Field Syntax property of a field. |
| [`$fieldvalidation`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/qdc1665702602510.html) | `string Field (optional)` | Identify whether a field requires validation. |
| [`$fieldvalrep`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hxn1665702558407.html) | `string Field` | Return or set the associative (ValRep) list for an instance of a field. |
| [`$fieldvideo`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/qdn1718900940684.html) | `string Field`, `string AttributeList` | Return or set the video attributes of the specified field. |
| [`$fileexists`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/kkr1719820031117.html) | `string FilePath` | Returns a value that indicates whether the specified file or directory exists. |
| [`$fileproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/wbs1665702573974.html) | `string FilePath`, `string Topic` | Return the properties of the specified file, directory, or zip archive, taking file redirections in the assignment file into account. |
| [`$foreign`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/nsv1665703005961.html) | `string Field` | Return a boolean value that indicates whether the entity is an Up entity in the component structure. |
| [`$format`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/spf1665703007836.html) | `string Source`, `string FormatString` | Return the field data, formatted according to the display format (DIS). |
| [`$formdb`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/anh1665702601480.html) **obsoleto** | — | Return a value that indicates whether data in the current Form has been retrieved from a database. |
| [`$formdbmod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/arl1665702601386.html) **obsoleto** | — | Return the modification status of database fields in the current Form. |
| [`$formfocus`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jnk1665702665688.html) | — | Return the name of the Form instance that has focus. |
| [`$formmod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/uni1718715029734.html) **obsoleto** | — | Return the modification status of data in the current Form component. |
| [`$formmodality`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/wky1665703007912.html) | — | Return an indication of the form modality for the requested form instance. |
| [`$formname`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jti1665702695275.html) **obsoleto** | — | Return the name of the current Form component. |
| [`$formtitle`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/eue1665702684659.html) | — | Return or set the title of the window title containing the Form instance. |
| [`$frac`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/bho1719645252693.html) | `numeric Value` | Return the fractional part of X. |
| [`$framedepth`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/aak1665702751702.html) | `string Frame` | Return the number of lines needed to print a frame as drawn on the component, without allowing for expansion |

### ProcFunctions $G

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$gui`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ttw1665703007985.html) | — | Return the mnemonic (CHR or MSW) for the user interface. |

### ProcFunctions $H

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$hide`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/sed1665702666179.html) | — | Return or set the display status of a menu item. |
| [`$hits`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/fgk1665702598390.html) | `string Entity (optional)` | Return the number of occurrences in the hitlist. |

### ProcFunctions $I

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$idpart`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/gan1665702559756.html) | `string IDString` | Return the ID part of an associative list item. |
| [`$inlinemenu`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/bym1718980125274.html) | `string Items`, `string Options` | Insert or retrieve one or more menu items at the location of a dynamic menu placeholder |
| [`$instancechildren`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/bgv1665702597635.html) | `string InstanceName (optional)` | Return a list of component instances attached to a specified component instance. |
| [`$instancedb`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/dmr1665702598068.html) | `string InstanceName` | Return an indication whether data in the current instance has been retrieved from a database. |
| [`$instancedbmod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/len1665702601301.html) | `string InstanceName` | Return the modification status of database fields in the current component instance. |
| [`$instancehandle`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ccz1665702701341.html) | `string InstanceName` | Return the handle of the requested component instance. |
| [`$instancelayout`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hvm1718877385179.html) | `string InstanceName` | Return or set the layout property of the current component instance. |
| [`$instancemod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/atw1665702600492.html) | `string InstanceName` | Return or set the modification status of data in the current component instance. |
| [`$instancename`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ksm1665702577277.html) | — | Return the name of the current component instance. |
| [`$instanceparent`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/itv1719677836442.html) | `string InstanceName (optional)` | Return the name of the parent instance of the specified component instance. |
| [`$instancepath`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/pvq1719930730570.html) | `string InstanceName` | Return the path with which the current component instance is registered. |
| [`$instanceproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/afr1752069080308.html) | `string InstanceName (optional)`, `string Properties (optional)` | Return or set the current runtime widget properties of current instance. |
| [`$instances`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/nrt1665703008062.html) | `string ComponentName (optional)` | Return a list of component instances that belong to a specified component. |
| [`$instancevalidation`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/biz1719502191613.html) | `string InstanceName` | Identify whether data in the component instance requires validation. |
| [`$int`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/vqx1719674891554.html) | `numeric Value` | Return the integer part of X. |
| [`$interactive`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/epe1665702596013.html) | — | Return a boolean value indicating whether the current Form component is in interactive state. |
| [`$ioprint`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/kyc1665702707205.html) | `string Text` | Return or set the message level in the message frame. |
| [`$italic`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/xsb1665703008136.html) | `string Text` | Apply the italic character attribute to a string in a Unifield. |
| [`$item`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/quu1665702559831.html) | `string ID`, `string list` | Return the value that corresponds to a given ID in an associative list. |
| [`$itemcount`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/sfv1665702708226.html) | `string List` | Return the number of items in a list. |
| [`$itemnr`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/bzk1665702559988.html) | `string List`, `string Value` | Return the list item that corresponds to a given index number in a list. |

### ProcFunctions $K

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$keyboard`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/zbn1665702665252.html) | — | Return or set the current keyboard translation table. |
| [`$keycheck`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/flp1665702599747.html) | `string KeyName` | Indicate whether a specified primary or candidate key should be validated. |
| [`$keyfields`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/dmp1665702603557.html) | `string Entity`, `numeric KeyNumber` | Return a list of the fields that make up a primary or candidate key or index. |
| [`$keymod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/nij1665702601782.html) | `string Entity`, `numeric KeyNumber` | Return a value indicating whether the specified key has been modified. |
| [`$keytype`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/upd1665702601935.html) | `string Entity`, `numeric KeyNumber` | Return the type of the specified key. |
| [`$keyvalidation`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/wcw1719485700746.html) | `string Entity`, `numeric KeyNumber` | Identify whether a primary or candidate key requires validation. |

### ProcFunctions $L

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$labelproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mev1718887187681.html) | `string Field` | Get and set the text of an associated label in a Form. |
| [`$language`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/sdn1665703008210.html) | — | Return or set the current language code used for language-related global objects and language setups. |
| [`$ldir`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/efh1665702572696.html) | `string DirPath` | Return the name of the working directory. |
| [`$ldirlist`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ywy1718948052063_2.html) | `string DirPath`, `string Topic` | Return the contents of the specified directory. |
| [`$length`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/toc1665703008287.html) | `string Text` | Return the length of the specified argument. |
| [`$lfileexists`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mmx1719646162412.html) | `string FilePath` | Returns a value that indicates whether the specified file or directory exists. |
| [`$lfileproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mbg1665702574443.html) | `string FilePath`, `string Topic` | Return the properties of the specified file, directory, or zip archive, ignoring any file redirections in the assignment file. |
| [`$lines`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hxj1665702751771.html) | `string Text` | Return the number of lines remaining on the current page. |
| [`$log`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/tsb1719651708881.html) | `numeric X` | Return the natural logarithm of X (log e X). |
| [`$log10`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/fdn1665702523449.html) | `numeric X` | Return the base 10 logarithm of X (log10X). |
| [`$logical`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/kyf1665702740049.html) | `any Value` | Return the value of an application logical. |
| [`$lowercase`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/lmt1718875974603.html) | `string Text` | Convert a string to lowercase. |
| [`$ltrim`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ahh1714477179574.html) | `string Text` | Trim the left side of a string from the left, following a pattern. |

### ProcFunctions $M

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$modelname`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/kiz1665703008492.html) | — | Return the value of the Model property (the suffix of the entity name) of the specified entity |
| [`$msgdata`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/msq1665702577585.html) | — | Return the message data received from postmessage. |
| [`$msgdst`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ait1719676813154.html) | — | Return the name of the component instance to which a message was addressed. |
| [`$msgid`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/zhv1719424135134.html) | — | Return the identifier for a message received from postmessage. |
| [`$msginfo`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jdo1665702577507.html) | `string Topic` | Return the requested information about the latest message. |
| [`$msgsrc`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mlt1665702695130.html) | — | Return the name of the component instance that sent the message. |

### ProcFunctions $N

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$newstruct`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ldy1665702565599.html) | — | Explicitly create a new Struct with no members. |
| [`$next`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/shj1665702752191.html) | — | Return the value of the next occurrence of a field. |
| [`$nlscase`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jci1665702756953.html) | `string Text`, `string Operation` | Return the current value of the NLS case setting, or set it to a new value to apply or ignore locale-based case conversion rules. |
| [`$nlsformat`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jnz1718890599641.html) | `string Value`, `string Format` | Set or return the current NLS format value, which determines how locale-sensitive data is displayed. |
| [`$nlsinternaltime`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/wxd1718952137616.html) | `string Time` | Specify whether to use Coordinated Universal Time (UTC+00:00) as the internal time zone. |
| [`$nlslocale`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jtk1718899191470.html) | `string Locale (optional)` | Set or return the current locale (language and country), or locale setting. |
| [`$nlslocalelist`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/sqe1665702756878.html) | — | Return a list of valid locales or the system locale. |
| [`$nlssortorder`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mfl1718885236878.html) | — | Set or return the current sequencing rules to apply when sorting strings in entities and lists, or reading occurrences from the hitlist. |
| [`$nlstimezone`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/iau1718889984177.html) | — | Return the current external time zone setting, or set it to a new value. |
| [`$nlstimezonelist`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ysd1718877960056.html) | — | Returns a list of time zones or the system time zone. |
| [`$nmforms`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/rha1719912186511.html) | — | Return a list of all non-modal form instances in the component pool. |
| [`$number`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mfg1718973151470.html) | `string Source` | Returns a numeric value derived from a numeric string. |

### ProcFunctions $O

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$occcheck`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hnz1719661363571.html) | `string Entity` | Return or set the requirement for checking an occurrence. |
| [`$occcrc`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/qis1665702699490.html) | `string Entity` | Set or return the CRC checksum of an occurrence. |
| [`$occdbmod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/uli1665702604314.html) | `string Entity` | Return the modification status of a database occurrence. |
| [`$occdel`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/owr1665702661127.html) | `string Entity` | Returns the removal status of an occurrence. |
| [`$occdepth`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/boi1719768842397.html) | `string Entity` | Return the depth of the occurrence in the layout. |
| [`$occhandle`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/fzs1718891991038.html) | `string Entity` | Returns the handle of the current occurrence of the specified entity. |
| [`$occmod`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/eai1665702600334.html) | `string Entity` | Return the modification status of an occurrence. |
| [`$occproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/aqg1665702684263.html) | `string Entity` | Returns or sets the properties of an occurrence. |
| [`$occstatus`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/vrt1665702699416.html) | `string Entity` | Returns the modification status for each disconnected occurrence in a component. |
| [`$occvalidation`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/fpz1719812992669.html) | `string Entity` | Check whether an occurrence requires validation. |
| [`$ocxhandle`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/zne1665702701420.html) | `string ControlName` | Return the handle of the requested OCX object. |
| [`$oprsys`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/uxn1665702763181.html) | — | Return a mnemonic for the operating system used by Uniface. |

### ProcFunctions $P

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$page`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jrg1665702752411.html) | — | Return the current page number in a Report or Form while printing. |
| [`$paintedfieldproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hqv1665702558806.html) | `string Field` | Return or set the position and size for a specific instance of a field widget in a Form. |
| [`$paintedocc`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/nix1719658677845.html) | `string Entity` | Return the number of occurrences the specified entity drawn (painted) on the foForm or Report. |
| [`$password`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/lfx1718886557390.html) | `string Prompt` | Return the encrypted password used to log on to a database path. |
| [`$pi`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/syx1719664251159.html) | — | Return the value of pi. |
| [`$power`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/xgz1719676396285.html) | `numeric X`, `numeric Y` | Calculate the value of X raised to the power of Y (XY). |
| [`$previous`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/tzo1719814154865.html) | — | Return the value of the field in the previous occurrence. |
| [`$printing`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mfh1719680957014.html) | — | Return a status indicating whether the current component is printing. |
| [`$proc_profiling`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/jxs1665702707498.html) | — | Activate Uniface profiling, or check whether it is already enabled. |
| [`$proc_tracing`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/zhe1719501605386.html) | — | Return the current status of ProcScript tracing, or activate or deactivate ProcScript tracing. |
| [`$proc_tracing_addition`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/yye1665702707907.html) | — | Return the current value of $proc_tracing_addition, or add a prefix, which can contain a string or expression, to each line of ProcScript tracing information. |
| [`$procerror`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ypd1665702576258.html) | — | Return the reason for an error in ProcScript execution. |
| [`$procerrorcontext`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/opq1665702649630.html) | — | Return the location of the error specified by $procerror. |
| [`$processinfo`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ijl1665702779320.html) | — | Returns information about a process. The returned information depends on the operating system. |
| [`$procReturnContext`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/eld1718898542305.html) | — | Get context information about the value returned by the ProcScript instruction that last set $procReturnContext. |
| [`$prompt`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/plb1718886888754.html) | `string Message` | Return or set the position for the cursor in the Form when the current ProcScript module ends. |
| [`$properties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/zie1665702558978.html) | `string Object` | Return or set the current widget properties of a field. |
| [`$putmess`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/blc1719554861507.html) | `string Message` | Send a message to the message frame, or return the contents of the message frame. |

### ProcFunctions $R

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$random`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hqx1699858286844.html) | — | Generate a random string, raw data of a specified length, or a number between 0 and 1. |
| [`$regex`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/tqa1714484099568.html) | — | Convert a string to a regex string. |
| [`$relation`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hxt1719926958296.html) | `string Entity1`, `string Entity2` | Return the related key field. |
| [`$replace`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ykw1714477719771.html) | `string Source`, `numeric StartPos`, `string SearchFor`, `string ReplaceWith`, `numeric Count` | Search and replace a substring of a string. The search and replace is case-sensitive. |
| [`$result`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ncx1686824523526.html) | — | Return the result of certain ProcScript commands and tree widget events. |
| [`$rettype`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ehv1665702690624.html) | — | Return the retrieval mode of the outermost entity. |
| [`$rscan`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/lul1714478408811.html) | `string Source`, `string Search` | Find a substring within a string, starting from the end of the string. |
| [`$rtrim`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ogn1714481964573.html) | `string Source` | Trim a string on the right-hand side, following a pattern. |
| [`$runmode`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/gvp1703059102805.html) **obsoleto** | — | Return an indication of how the form was started. |

### ProcFunctions $S

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$scan`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/mdy1714482565238.html) | `string Source`, `string Search` | Returns the position of a substring within a string. |
| [`$selblk`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/rlp1719641623151.html) | — | Return or set the contents of a Form's select buffer, which contains text that can be accessed using runtime structure editor functions. |
| [`$selected`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/xeq1665702701145.html) | `string Entity` | Built-in occurrence attribute that indicates whether the occurrence is selected. |
| [`$selectedoccs`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/dxw1718783811963.html) | `string Entity` | Built-in entity attribute that contains a Struct of handles to occurrences that have been selected. |
| [`$selectlist`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/zgm1665703009829.html) | `string List` | Return or set the list of fields that can be read and stored in the database for a specified component entity. |
| [`$setting`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/kig1665702697791.html) | `string SettingName` | Retrieve, add, or change configuration settings. Depending on the platform, settings may be stored in initialization files, assignment files, environment variables, logicals, data areas, or the Windows Registry. |
| [`$signatureproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hnn1718902688790.html) | `string Signature` | Dynamically set the signature properties (also known as connector options) for a Uniface URB connector, or retrieve those that have been dynamically set. Supported only by the SOAP U2.0 connector. |
| [`$sin`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/fri1719653551559.html) | `numeric X` | Return the sine of X. |
| [`$sortlist`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/raa1718953684079.html) | `string List` | Sort an associative list, an indexed list, or an indexed list of sublists. |
| [`$sortlistid`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/wqe1719856383580.html) | `string List` | Sort an associative list in which the value part of each list item is an indexed list. |
| [`$split`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/hpa1714482903383.html) | `string Source`, `numeric StartPos`, `string SearchFor`, `string LeftPart`, `string RightPart` | Split a string. |
| [`$sqrt`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/rlu1665702783545.html) | `numeric X` | Returns the square root of X. |
| [`$status`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/exw1665703011498.html) | — | Return or set the current condition code. |
| [`$storetype`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/znp1665702699570.html) | `string Entity` | Return the type of update for the current occurrence. |
| [`$string`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/gtt1718896226924.html) | `any Source` | Returns a string containing the character represented by each named XML entity in the input parameter. (XML entities are character mappings, not Uniface entities.) |
| [`$stripattributes`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/wbm1665703011575.html) | `string Text` | Return the result of removing character attributes, frames, and rulers from a string. |
| [`$subsetreturn`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ndv1719414830445.html) | `string Source`, `string Delimiter`, `numeric Position` | Return only the most recently retrieved occurrences of an entity to its operation entity parameter. |
| [`$syntax`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/bqr1665702555238.html) | `string Field` | Convert a string to a syntax string. |
| [`$sys_charset`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/iyr1665702568737.html) | — | Set or return the value of $SYS_CHARSET, which defines the character set used to communicate with components that are not Unicode-based, for example C components. |

### ProcFunctions $T

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$tan`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/qwm1665702782002.html) | `numeric X` | Return the tangent of X. |
| [`$text`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/xtf1665702608323.html) | `string MessageID` | Return the text of a message or help text. |
| [`$textexist`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/rja1665702608398.html) | `string MessageID` | Return an indication of whether the specified message or help text exists. |
| [`$totdbocc`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/beo1719857754417.html) | `string Entity` | Return the number of occurrences of the entity that have been retrieved from a database. |
| [`$totkeys`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/epv1719810593542.html) | `string Entity` | Return the total number of keys for an entity. |
| [`$totlines`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ewx1665702751975.html) | `string Field` | Return the total number of lines available on the page for printing. |
| [`$totocc`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/rmp1665702598941.html) | `string Entity` | Return the number of occurrences of an entity in the component. |
| [`$typed`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/iyj1665702557441.html) | `string Field` | Explicitly convert data to a specified data type. |

### ProcFunctions $U

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$ude`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/doq1718773276343.html) | `string Operation`, `string Parameters` | Perform actions on Repository data and resources, including compiling, exporting, importing, and converting. |
| [`$underline`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/wul1665702617735.html) | `string Text` | Return the result of applying the underline character attribute to a string. |
| [`$uppercase`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/xuh1718876337843.html) | `string Text` | Convert the specified string uppercase. |
| [`$user`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/vvt1665702674748.html) | — | Return the user name used to log on to a database path. |
| [`$uuid`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ucp1665703016910.html) | — | Generate a globally unique identifier. |

### ProcFunctions $V

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$valrep`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/akv1665702559054.html) | `string Field` | Return or set the ValRep used by a widget for a field. |
| [`$valuepart`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/ytj1665702559912.html) | `string Text` | Return the value part of an associative list item. |
| [`$variation`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/exe1665702665391.html) | — | Return or specify the name of the library containing objects needed by the application or component. |

### ProcFunctions $W

| Nome | Parâmetros do editor | Resultado ou efeito |
| --- | --- | --- |
| [`$web`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/msj1665703016984.html) | — | Return an indication of whether the current application was started by the Web Request Dispatcher (WRD) or Uniface Anywhere. |
| [`$webinfo`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/fyu1665702539304.html) | `string Topic` | Return or set information about the current HTTP request or response. |
| [`$webrequesttype`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/kdc1665702770019.html) | — | Returns a value indicating the type of request from the browser for the current DSP component instance. |
| [`$webresponsetype`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/bgx1665702770095.html) | — | Returns a value indicating the response expected by the browser for the current DSP component instance. |
| [`$widgetoperation`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/llc1719686681642.html) | `handle WidgetHandle`, `string Operation`, `any Parameters` | Activates a widget operation of the references widget. |
| [`$windowproperties`](https://docs.rocketsoftware.com/pt-BR/bundle/uniface_104/page/bch1665702773514.html) | `string PropertyList` | Set or return the current window properties of a Form instance. |
