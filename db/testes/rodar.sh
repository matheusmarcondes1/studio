#!/usr/bin/env bash
# Os testes de banco do Studio, num PostgreSQL 16 local, sobre a base do
# SOMA (o mesmo banco): o esqueleto e as migrações de membro/db, os
# testes da 2.18.0 e da 2.24.0 a 2.26.0 (a equipe, os papéis, o banco
# de imagens) e o Vault de mentira. Depois, as migrações do Studio, em
# ordem de versão, cada teste aplicando a sua, num banco só.
#   PGHOST/PGPORT/PGUSER apontam para o servidor (ex.: PGHOST=/tmp/pg PGPORT=5544 PGUSER=postgres)
#   SOMA aponta para o repositório do SOMA (padrão: ../membro, ao lado deste)
# Uso, da raiz do Studio: bash db/testes/rodar.sh
set -euo pipefail
cd "$(dirname "$0")/.."
SOMA=${SOMA:-../../membro}
P="psql -X -q -v ON_ERROR_STOP=1"
if ! psql -X -lqt | cut -d'|' -f1 | grep -qw tbase; then (cd "$SOMA/db" && bash testes/preparar-base.sh); fi
if ! psql -X -lqt | cut -d'|' -f1 | grep -qw tstudio_base; then
  (cd "$SOMA/db" && bash testes/preparar-base.sh teste tstudio_base 2.18.0_soma.sql 2.24.0_fotos.sql 2.25.0_fotos.sql 2.26.0_fotos.sql >/dev/null)
  $P -d tstudio_base -f "$SOMA/db/testes/esqueleto_vault.sql" 2>/dev/null
fi
dropdb --if-exists tstudio; createdb -T tstudio_base tstudio
falhas=0
for t in $(ls testes/studio-*.sql | sort -V); do
  if $P -d tstudio -f "$t" > /tmp/studio-db-teste.log 2>&1; then
    echo "  ✓ $(basename "$t"): $(grep -c '  ok  ' /tmp/studio-db-teste.log) verificações"
  else
    falhas=1; echo "  ✗ $(basename "$t")"; grep -E "FALHOU|ERROR|erro" /tmp/studio-db-teste.log | head -5
  fi
done
exit $falhas
