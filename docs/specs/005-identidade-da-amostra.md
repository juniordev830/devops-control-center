# Identificadores únicos na amostra demonstrativa

- A criação do servidor deve recusar uma amostra com um identificador inteiro
  positivo repetido antes de abrir uma porta. Isso evita listar duas execuções
  que só podem ser consultadas como uma.
- Amostras com IDs distintos conservam a listagem e os detalhes. Linhas sem
  identificador continuam somadas no resumo. Não muda a API HTTP nem o uso
  dos dados demonstrativos sem integração externa.
