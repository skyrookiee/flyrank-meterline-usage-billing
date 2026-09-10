         
                             
 
                                                                                     
                                                                                    
                                                              
 
                  
 
                                                                                      
                                                                  

set -eu

                                                                                
if [ -f .env ]; then
  set -a
  . ./.env
  set +a
fi

PROJECT="${METERLINE_PROJECT:-meterline}"
SERVICE="${METERLINE_SERVICE:-app}"
TARGET="${METERLINE_BACKUP_DIR:-./backups}"
KEEP="${METERLINE_BACKUP_RETENTION:-14}"

mkdir -p "$TARGET"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$TARGET/meterline-$STAMP.dump"

echo "the backup is being taken into $FILE"

docker compose -p "$PROJECT" exec -T -e PGPASSWORD="$POSTGRES_PASSWORD" "$SERVICE" \
  pg_dump --format=custom --no-owner --no-privileges --file=- "${POSTGRES_DB:-meterline}" \
  > "$FILE"

if [ ! -s "$FILE" ]; then
  echo "the backup is empty; nothing was written" >&2
  exit 1
fi

if command -v sha256sum > /dev/null 2>&1; then
  sha256sum "$FILE" > "$FILE.sha256"
else
  shasum -a 256 "$FILE" > "$FILE.sha256"
fi

echo "the backup is $FILE"
echo "its digest is in $FILE.sha256"

                                                     
find "$TARGET" -name 'meterline-*.dump' -mtime "+$KEEP" -print -delete 2>/dev/null || true
find "$TARGET" -name 'meterline-*.dump.sha256' -mtime "+$KEEP" -print -delete 2>/dev/null || true

echo "the backups older than $KEEP days have been removed"
