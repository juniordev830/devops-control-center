# API — src/server.js monta o servidor com rotas de saúde e consulta de execuções. O conjunto demonstrativo permite exercitar os filtros sem acesso a uma integração externa.

Cada instância trabalha com uma cópia da amostra de execuções demonstrativas. Alterar o fixture após criar a instância não muda as respostas dela. O processo iniciado pelo arquivo escuta apenas em 127.0.0.1:3000. As respostas de negócio incluem o campo demo com valor true.
IDs inteiros positivos repetidos na amostra impedem a inicialização, pois dois registros não podem usar o mesmo endereço de detalhe. Linhas sem ID continuam válidas para o resumo.

| Recurso | Comportamento |
| --- | --- |
| `GET /health` | Retorna o estado básico do servidor. |
| `GET /api/pipelines` | Filtra por status e por parte do nome do repositório. Aceita limit de 1 a 100 e offset de 0 a 100.000. |
| `GET /api/pipelines/{id}` | Consulta um identificador inteiro positivo. A resposta é 404 quando o registro está ausente. |
| `GET /api/summary` | Conta execuções por estado. Calcula a taxa de sucesso entre as finalizadas e usa null quando não há execuções concluídas. Aceita o mesmo filtro `repository` da lista; não pagina nem filtra por status. |

```bash
curl 'http://127.0.0.1:3000/api/pipelines?status=success&limit=5'
curl 'http://127.0.0.1:3000/api/summary?repository=sample-web'
```

Cada parâmetro documentado pode aparecer apenas uma vez na consulta. Repetições,
mesmo com o mesmo valor, retornam 400 e identificam o parâmetro no campo `error`.
Os filtros e identificadores inválidos produzem 400. Se a URL da requisição não puder ser interpretada pelo parser, a resposta também é 400 com `{"error":"invalid request target"}`, sem incluir a URL original e sem interromper o servidor. Métodos diferentes de GET produzem 405.

Implementação em [src/server.js](../src/server.js). [Guia do código](ENGENHARIA_REVERSA.md).
