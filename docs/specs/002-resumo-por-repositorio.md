# Resumo por repositório
O painel precisa mostrar o resultado de um grupo de repositórios sem carregar todas as páginas de execuções.

- `GET /api/summary?repository=web` resume somente os nomes que contêm `web`.
- A normalização do filtro é a mesma da lista: trim, comparação sem diferenciar maiúsculas e limite de 100 caracteres.
- Sem filtro, a resposta mantém o contrato anterior. Sem correspondência, o total é zero e a taxa é nula.
- O resumo não aplica paginação nem filtro de status: a taxa deve considerar todas as execuções concluídas do grupo.
- A fonte continua demonstrativa. Não há integração ou implantação externa.
