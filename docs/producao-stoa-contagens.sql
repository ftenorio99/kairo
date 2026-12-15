-- Linhas por tabela e migrações aplicadas, para comparar o banco antes e depois da troca para o
-- Postgres 19 (docs/producao-stoa.md, passos 4 e 6). Só lê. Saída ordenada, para o `diff`.
select 'tabela ' || table_schema || '.' || table_name || ' ' ||
  (xpath('/row/c/text()',
    query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')
  ))[1]::text
from information_schema.tables
where table_schema in ('public', 'drizzle') and table_type = 'BASE TABLE'
order by table_schema, table_name;

select 'migracao ' || id || ' ' || hash
from drizzle.__drizzle_migrations
order by id;
