#!/usr/bin/env bash
# Separa a agência nas partes que vão para a AWS. Rodar na raiz do projeto, com Node 20+ e npm.
#
#   bash aws/montar-pacote.sh            → site + servidor (caminho atual)
#   bash aws/montar-pacote.sh site       → dist/site/            página para o S3 (sem código de servidor, sem senhas)
#   bash aws/montar-pacote.sh servidor   → dist/api-servidor/    APIs para rodar com Node no servidor (node aws/server.js)
#                                           dist/api-servidor.tar.gz  o mesmo, compactado para copiar
#   bash aws/montar-pacote.sh lambda     → dist/api-lambda.zip   APIs para o AWS Lambda (etapa futura)
set -euo pipefail
cd "$(dirname "$0")/.."
QUAIS="${*:-site servidor}"
mkdir -p dist

monta_site() {
  rm -rf dist/site && mkdir -p dist/site/brand
  for f in *.html *.js *.css *.jpg *.png *.svg *.ico *.webp; do [ -e "$f" ] && cp "$f" dist/site/; done
  cp -r brand/. dist/site/brand/
  rm -f dist/site/*.exemplo.js
  if [ -f versan-config.js ]; then
    echo "  versan-config.js incluído: a página vai chamar o VerSan direto (${VERSAN_BASE:-veja o arquivo})"
  else
    echo "  AVISO: sem versan-config.js — a página vai chamar /api/versan/* (precisa das APIs no servidor)."
    echo "         Para o modo VerSan direto: cp versan-config.exemplo.js versan-config.js e preencha."
  fi
  if find dist/site -name '*.md' -o -name 'package*.json' -o -path '*/api/*' | grep -q .; then
    echo "ERRO: arquivo de servidor dentro de dist/site" >&2; exit 1
  fi
  echo "  dist/site/               $(find dist/site -type f | wc -l) arquivos para o S3 (inclui a pasta brand/)"
}

monta_api() {   # $1 = pasta de destino
  rm -rf "$1" && mkdir -p "$1/aws"
  cp -r api "$1/"
  cp package.json "$1/"
  ( cd "$1" && npm install --omit=dev --no-audit --no-fund >/dev/null )
}

for q in $QUAIS; do
  case "$q" in
    site) monta_site ;;
    servidor)
      monta_api dist/api-servidor
      cp aws/server.js dist/api-servidor/aws/
      tar -czf dist/api-servidor.tar.gz -C dist api-servidor
      echo "  dist/api-servidor/       APIs para o servidor (iniciar com: node aws/server.js)"
      echo "  dist/api-servidor.tar.gz o mesmo, compactado" ;;
    lambda)
      monta_api dist/lambda
      cp aws/lambda.js dist/lambda/aws/
      rm -f dist/api-lambda.zip && ( cd dist/lambda && zip -qr ../api-lambda.zip . ) && rm -rf dist/lambda
      echo "  dist/api-lambda.zip      APIs para o Lambda (handler aws/lambda.handler)" ;;
    *) echo "Opção desconhecida: $q (use site, servidor ou lambda)" >&2; exit 1 ;;
  esac
done
echo "Pronto."
