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
| `GET /api/summary` | Conta execuções por estado. Calcula a taxa de sucesso entre as finalizadas e usa null quando não há execuções concluídas. Aceita o mesmo filtro `repository` da lista; não pagina nem filtra por status. |

```bash
curl 'http://127.0.0.1:3000/api/pipelines?status=success&limit=5'
curl 'http://127.0.0.1:3000/api/summary?repository=sample-web'
```

Cada parâmetro documentado pode aparecer apenas uma vez na consulta. Repetições,
mesmo com o mesmo valor, retornam 400 e identificam o parâmetro no campo `error`.
Os filtros e identificadores inválidos produzem 400. Para consultar todos os registros, omita `status` e `repository`; um valor explícito vazio ou composto apenas por espaços não é válido. O filtro `repository` recusa controles C0/C1, DEL e separadores Unicode U+2028/U+2029 antes de remover espaços das bordas; espaços comuns ao redor de um texto válido continuam aceitos. Se a URL da requisição não puder ser interpretada pelo parser, a resposta também é 400 com `{"error":"invalid request target"}`, sem incluir a URL original e sem interromper o servidor. Métodos diferentes de GET produzem 405.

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
