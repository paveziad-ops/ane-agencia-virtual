# Esteira da Agência de Andradas (ava.versan.com.br) — configuração única

A partir disto, todo envio para a branch `main` do GitHub `paveziad-ops/andradas-agencia-virtual` publica o site no S3 e limpa o cache do CloudFront sozinho (arquivo `.github/workflows/publicar-ava.yml`). Sem chave de acesso guardada: o GitHub assume um papel da AWS por OIDC.

**O que a esteira NÃO toca:** `versan-config.js` do bucket (fica como está) e os arquivos antigos (não apaga nada, sem `--delete`).

## 1. Provedor OIDC do GitHub (uma vez por conta AWS; pule se já existir)
IAM › Provedores de identidade › Adicionar: tipo OpenID Connect, URL `https://token.actions.githubusercontent.com`, público `sts.amazonaws.com`.

## 2. Papel `github-ava-andradas`
Política de confiança (troque `CONTA`):
```json
{ "Version": "2012-10-17", "Statement": [{
  "Effect": "Allow",
  "Principal": { "Federated": "arn:aws:iam::CONTA:oidc-provider/token.actions.githubusercontent.com" },
  "Action": "sts:AssumeRoleWithWebIdentity",
  "Condition": {
    "StringEquals": { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
                      "token.actions.githubusercontent.com:sub": "repo:paveziad-ops/andradas-agencia-virtual:ref:refs/heads/main" } } }] }
```
Permissões (só o bucket e a distribuição da Agência; troque `BUCKET`, `CONTA`, `DISTRIBUICAO`):
```json
{ "Version": "2012-10-17", "Statement": [
  { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": "arn:aws:s3:::BUCKET" },
  { "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject"], "Resource": "arn:aws:s3:::BUCKET/*" },
  { "Effect": "Allow", "Action": ["cloudfront:CreateInvalidation"], "Resource": "arn:aws:cloudfront::CONTA:distribution/DISTRIBUICAO" } ] }
```
(Sem `s3:DeleteObject`: a esteira não consegue apagar nada.)

## 3. Variáveis no GitHub
Repositório › Settings › Secrets and variables › Actions › aba **Variables** (não são segredos):
| Nome | Valor |
|---|---|
| `AVA_AWS_ROLE_ARN` | ARN do papel do passo 2 |
| `AVA_BUCKET` | nome do bucket do ava.versan.com.br |
| `AVA_DISTRIBUTION_ID` | ID da distribuição do CloudFront do ava |
| `AVA_AWS_REGION` | região do bucket (se não for us-east-1) |

## 4. Testar
Actions › "Publicar Agência" › Run workflow. Deve terminar verde e mostrar o ID da invalidação.
