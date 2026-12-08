# Parâmetros únicos na consulta de pipelines

Cada parâmetro documentado de uma consulta é escalar. A API não deve aplicar
silenciosamente só o primeiro valor de um filtro ou parâmetro de página repetido.

- Em `/api/pipelines`, repetir `repository`, `status`, `limit` ou `offset`
  retorna 400 em JSON, com o nome do parâmetro e sem repetir os valores.
- Em `/api/summary`, a mesma regra vale para `repository`.
- Valores iguais também são duplicatas; a regra não muda os parâmetros
  aceitos nem as respostas de consultas válidas.
- Parâmetros não documentados continuam ignorados por compatibilidade.
