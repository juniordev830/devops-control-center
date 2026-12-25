# Identificadores únicos na amostra demonstrativa

- A criação do servidor deve recusar uma amostra com um identificador inteiro
  positivo seguro repetido antes de abrir uma porta. Isso evita listar duas execuções
  que só podem ser consultadas como uma.
- Amostras com IDs distintos conservam a listagem e os detalhes. Linhas sem
  identificador ou com identificador nulo continuam somadas no resumo.
- Um ID fornecido precisa estar entre 1 e `Number.MAX_SAFE_INTEGER`. A rota
  rejeita valores fora desse intervalo com HTTP 400; nunca arredonda um ID
  fora do intervalo para consultar outro registro.
- Na criação da instância, reconhecer um array de registros com repositório
  não vazio, estado conhecido e duração não negativa e finita quando
  informada. Recusar dados cuja cópia ou serialização JSON falhe, antes de
  abrir porta. Preservar campos JSON extras e os contratos das respostas
  válidas. A fonte permanece demonstrativa, sem integração externa.
