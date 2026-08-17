         
                                
 
                                                                                       
                                                                                  
                                                                                         
                                                                         
set -eu

: "${PGDATA:=/var/lib/postgresql/data}"
: "${PGBIN:=/usr/lib/postgresql/16/bin}"
: "${POSTGRES_DB:=ledger}"
: "${POSTGRES_USER:=ledger}"

echo "phase=cluster status=starting"

                                                                                         
                                                                        
if [ ! -f "$PGDATA/PG_VERSION" ]; then
    mkdir -p "$PGDATA"
    chown postgres:postgres "$PGDATA"
    setpriv --reuid=postgres --regid=postgres --init-groups -- \
        "$PGBIN/initdb" -D "$PGDATA" -U "$POSTGRES_USER" --encoding=UTF8 --locale=C.UTF-8 \
        > /dev/null
    echo "phase=cluster status=created"
else
    echo "phase=cluster status=reused"
fi

echo "phase=database status=starting"

setpriv --reuid=postgres --regid=postgres --init-groups -- \
    "$PGBIN/pg_ctl" -D "$PGDATA" -l "$PGDATA/server.log" \
    -o "-c listen_addresses=127.0.0.1" -w start > /dev/null

                                                                                     
if ! setpriv --reuid=postgres --regid=postgres --init-groups -- \
    "$PGBIN/psql" -h 127.0.0.1 -U "$POSTGRES_USER" -d postgres -tAc \
    "SELECT 1 FROM pg_database WHERE datname = '$POSTGRES_DB'" | grep -q 1; then
    setpriv --reuid=postgres --regid=postgres --init-groups -- \
        "$PGBIN/createdb" -h 127.0.0.1 -U "$POSTGRES_USER" "$POSTGRES_DB"
fi

echo "phase=application status=starting"

                                                                                           
exec setpriv --reuid=meterline --regid=meterline --init-groups -- node /app/dist/main.js
