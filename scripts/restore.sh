         
                              
 
                                                                                      
                                                                                    
                                                                          
 
                                                              
 
                                                                                      
                                                    

set -eu

                                                                                
if [ -f .env ]; then
  set -a
  . ./.env
  set +a
fi

PROJECT="${METERLINE_PROJECT:-meterline}"
SERVICE="${METERLINE_SERVICE:-app}"
FILE="${1:-}"

if [ -z "$FILE" ]; then
  echo "usage: npm run restore -- <the dump file>" >&2
  exit 1
fi

if [ ! -f "$FILE" ]; then
  echo "the file $FILE does not exist" >&2
  exit 1
fi

if [ -f "$FILE.sha256" ]; then
  if command -v sha256sum > /dev/null 2>&1; then
    sha256sum -c "$FILE.sha256"
  else
    shasum -a 256 -c "$FILE.sha256"
  fi
else
  echo "the file has no digest beside it; the restore continues" >&2
fi

echo "the service is being stopped"
docker compose -p "$PROJECT" stop "$SERVICE"

echo "the dump is being loaded"
docker compose -p "$PROJECT" exec -T -e PGPASSWORD="$POSTGRES_PASSWORD" "$SERVICE" \
  pg_restore --clean --if-exists --no-owner --no-privileges --dbname="${POSTGRES_DB:-meterline}" \
  < "$FILE"

echo "the service is being started again"
docker compose -p "$PROJECT" start "$SERVICE"

echo "the restore is done; check the readiness answer before you trust it"
docker compose -p "$PROJECT" exec -T "$SERVICE" \
  node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3200)+'/health/ready').then(r=>{console.log('readiness', r.status); process.exit(r.status===200?0:1)}).catch(()=>{console.log('readiness unreachable'); process.exit(1)})"
