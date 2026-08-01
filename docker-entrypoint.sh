#!/bin/sh
set -e

# Aplica migrações pendentes antes de subir o servidor. `prisma migrate
# deploy` usa lock interno do Prisma, então é seguro mesmo se mais de uma
# réplica subir ao mesmo tempo (não é o caso de uma clínica pequena, mas
# não custa nada ser seguro por padrão).
npx prisma migrate deploy

exec "$@"
