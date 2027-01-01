# API — src/server.js monta o servidor com rotas de saúde e consulta de execuções. O conjunto demonstrativo permite exercitar os filtros sem acesso a uma integração externa.

Cada instância trabalha com uma cópia da amostra de execuções demonstrativas. Alterar o fixture após criar a instância não muda as respostas dela, incluindo os campos derivados de memória compartilhada: cada linha é materializada em JSON durante a construção. Não altere a fonte em paralelo durante a construção, que não é uma operação de leitura atômica. O processo iniciado pelo arquivo escuta apenas em 127.0.0.1:3000. As respostas de negócio incluem o campo demo com valor true.
Antes de criar o servidor, a API valida o array e as linhas da amostra:
- `repository`: string não vazia; `status`: `success`, `failure` ou `running`.
- `durationSeconds`: número finito e não negativo, quando não ausente nem nulo.
- `id`: inteiro positivo seguro (1 a 9.007.199.254.740.991), único. Ausência ou valor nulo preserva registros sem rota de detalhe.
- Campos extras podem ser retornados conforme a serialização JSON. Valores que impedem a cópia ou serialização, como BigInt em um campo retornado e ciclos, impedem a inicialização.
Erros no formato da amostra ocorrem antes de abrir a porta; não reproduzem os valores malformados.

| Recurso | Comportamento |
| --- | --- |
| `GET /health` | Retorna o estado básico do servidor. |
| `GET /api/pipelines` | Filtra por status e por parte do nome do repositório. Aceita limit de 1 a 100 e offset de 0 a 100.000. |
| `GET /api/pipelines/{id}` | Consulta um inteiro positivo seguro até 9.007.199.254.740.991. Valores inválidos retornam 400; identificadores válidos ausentes retornam 404. |
| `GET /api/durations` | Agrega durações das execuções concluídas, filtradas por `repository` e/ou `status=success|failure`. Não inclui tempos parciais de execuções em andamento. |
| `GET /api/duration-bands` | Distribuição de durações concluídas em quatro faixas exclusivas, com contagens de medições ausentes. |
| `GET /api/duration-budget` | Conta execuções concluídas medidas dentro e acima de um limite inclusivo obrigatório em segundos. |
| `GET /api/repository-summary` | Agrupa totais, estados e taxa de sucesso por nome exato de repositório. |
| `GET /api/summary` | Conta execuções por estado. Calcula a taxa de sucesso entre as finalizadas e usa null quando não há execuções concluídas. Aceita o mesmo filtro `repository` da lista; não pagina nem filtra por status. |

```bash
curl 'http://127.0.0.1:3000/api/pipelines?status=success&limit=5'
curl 'http://127.0.0.1:3000/api/summary?repository=sample-web'
```

Cada parâmetro documentado pode aparecer apenas uma vez na consulta. Repetições,
mesmo com o mesmo valor, retornam 400 e identificam o parâmetro no campo `error`.
Os filtros e identificadores inválidos produzem 400. Para consultar todos os registros, omita `status` e `repository`; um valor explícito vazio ou composto apenas por espaços não é válido. O filtro `repository` recusa controles C0/C1, DEL e separadores Unicode U+2028/U+2029 antes de remover espaços das bordas; espaços comuns ao redor de um texto válido continuam aceitos. Se a URL da requisição não puder ser interpretada pelo parser, a resposta também é 400 com `{"error":"invalid request target"}`, sem incluir a URL original e sem interromper o servidor. Métodos diferentes de GET produzem 405 com `Allow: GET` quando a URL é válida. Todas as respostas geradas pela aplicação incluem `Cache-Control: no-store`; caches conformes não devem armazená-las. Isso não controla registros feitos pelo cliente, nem respostas rejeitadas pelo parser HTTP antes da aplicação. Em lista, resumo global/por repositório, durações, faixas e limite de tempo, chaves e valores com escapes percentuais incompletos, não hexadecimais ou UTF-8 inválido são rejeitados antes de analisar os filtros, com HTTP 400 e `{"error":"invalid query encoding"}`. O texto Unicode válido, inclusive U+FFFD explicitamente codificado, é preservado; a regra não modifica o tratamento dos parâmetros extras válidos.

Implementação em [src/server.js](../src/server.js). [Guia do código](ENGENHARIA_REVERSA.md).


## Duração concluída

`GET /api/durations?repository=sample` retorna, na amostra padrão:

```json
{"demo":true,"completed":2,"measured":2,"missing":0,"minSeconds":18,"maxSeconds":92,"averageSeconds":55}
```

O filtro por substring ignora capitalização e espaços nas bordas, seguindo a
mesma validação da lista e do resumo. O filtro opcional `status` restringe
a agregação a `success` ou `failure` (minúsculas exatas); sem ele, ambos
são considerados. `running`, valores vazios e repetidos são inválidos.
Qualquer outro parâmetro, inclusive `limit` ou `offset`, retorna HTTP 400.
Por exemplo, `GET /api/durations?repository=sample&status=failure`
retorna na amostra padrão uma execução concluída e medida, com mínimo,
máximo e média iguais a 18 segundos. `running` sempre fica fora. Uma medição igual a zero é válida; ausência ou valor nulo conta
como `missing`, jamais como zero. Sem medições, os três resultados em
segundos são `null`. A média incremental evita overflow da soma de
durações finitas, sujeita à precisão de números de ponto flutuante.
Não devolve nomes, IDs ou metadados individuais e não mede tempos reais.

## Avaliação de limite de duração

`GET /api/duration-budget?seconds=60&repository=sample` retorna na amostra padrão:

```json
{"demo":true,"budgetSeconds":60,"completed":2,"measured":2,"missing":0,"within":1,"exceeded":1,"withinRate":50}
```

`seconds` é obrigatório e deve ser um inteiro decimal canônico não negativo
(0 até 9.007.199.254.740.991). A comparação é inclusiva: duração igual ao limite
conta em `within`; uma duração fracionária acima dele conta em `exceeded`.
`withinRate` é a porcentagem de medições dentro do limite, arredondada a duas
casas, ou `null` se nenhuma foi medida. Ausência de duração é `missing`, não
sucesso nem violação; execuções em andamento não contam. São aceitos os mesmos
filtros opcionais `repository` e `status=success|failure` de durações. Repetições,
parâmetros desconhecidos e valores inválidos retornam 400. O relatório é
somente leitura, sem IDs ou dados individuais; não representa SLA real.


## Resumo por repositório

`GET /api/repository-summary?repository=sample` agrupa por nome exato, sem
normalizar os nomes armazenados (nomes com capitalização diferente ficam
separados). A ordenação é determinística por comparação de strings JavaScript.
O filtro opcional, como na lista, ignora capitalização e espaços nas bordas,
aceita até 100 caracteres depois da normalização e recusa valores vazios,
malformados ou repetidos. Qualquer outro parâmetro retorna HTTP 400.

```json
{"demo":true,"total":3,"repositories":[{"repository":"sample-api","total":1,"counts":{"success":1,"failure":0,"running":0},"successRate":100},{"repository":"sample-web","total":1,"counts":{"success":0,"failure":1,"running":0},"successRate":0},{"repository":"sample-worker","total":1,"counts":{"success":0,"failure":0,"running":1},"successRate":null}]}
```

A taxa de sucesso por grupo considera apenas execuções concluídas; retorna
`null` quando nenhuma foi concluída. Sem correspondências, retorna total zero
e array vazio. O resultado não inclui ID, duração ou metadados de execuções
individuais, mas nomes e contagens ainda podem revelar informações; não é
anonimização. O servidor trabalha apenas com amostra local e não mede pipelines reais.

## Distribuição das durações

`GET /api/duration-bands?repository=sample` retorna na amostra padrão:

```json
{"demo":true,"completed":2,"measured":2,"missing":0,"bands":{"upTo30":1,"over30To60":0,"over60To300":1,"over300":0}}
```

Cada medição entra em exatamente uma faixa: [0,30], (30,60], (60,300]
ou acima de 300 segundos. A soma das quatro contagens equivale a `measured`;
`completed = measured + missing`. Todas as contagens são zero quando não
há correspondências. Duração nula/ausente não integra as faixas; zero é
uma medição válida. Tempos de execuções em andamento são excluídos.
Aceita `repository` e `status=success|failure`, rejeitando filtros
inválidos, duplicados ou desconhecidos com HTTP 400. Faixas são ilustrativas
e fixas, não limites de SLA. Sem IDs, nomes ou detalhes de execuções;
contagens agregadas não garantem anonimização.
