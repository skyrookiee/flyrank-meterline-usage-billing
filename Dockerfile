                                                                                       
                                 
 
                                                                                         
                                                                                        
                                         

FROM node:22-bookworm AS dependencies

WORKDIR /app

                                                                                           
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

                                                                                        
                                                                         
RUN npm prune --omit=dev

COPY db ./db

                                                                   
 
                                                                                  
                                                                                        
                                                                                  
FROM node:22-bookworm AS test

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

RUN npm run build \
    && npm run typecheck \
    && npm run lint \
    && npm run format:check \
    && npm run verify:pack \
    && npm run test:unit

                                                                                
 
                                                                                            
                                                                                          
                                                                                           
                                                                                          
                        
FROM node:22-bookworm AS runtime

                                                                                          
                                                                                           
                                                                                    
                                              
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && install -d /usr/share/postgresql-common/pgdg \
    && curl --fail --silent --show-error --location \
        https://www.postgresql.org/media/keys/ACCC4CF8.asc \
        --output /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
    && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" \
        > /etc/apt/sources.list.d/pgdg.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends postgresql-16 postgresql-client-16 \
    && rm -rf /var/lib/postgresql/16/main /etc/postgresql/16/main \
    && rm -rf /var/lib/apt/lists/*

                                                                                       
                                                                                            
RUN groupadd --system meterline \
    && useradd --system --gid meterline --home-dir /app --shell /usr/sbin/nologin meterline \
    && mkdir -p /var/lib/postgresql/data \
    && chown postgres:postgres /var/lib/postgresql/data

WORKDIR /app

COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=dependencies /app/dist ./dist
COPY --from=dependencies /app/package.json ./package.json
COPY --from=dependencies /app/db ./db

                                                      
 
                                                                                            
                                                                                     
                                                                                         
                                                                                            
                                                                             
COPY --from=dependencies /app/src ./src
COPY --from=dependencies /app/tsconfig.json ./tsconfig.json
COPY --from=dependencies /app/tsconfig.build.json ./tsconfig.build.json

                                                                                         
                                                                                   
ENV NODE_ENV=production \
    PORT=3200 \
    PGDATA=/var/lib/postgresql/data \
    PGBIN=/usr/lib/postgresql/16/bin \
    POSTGRES_DB=meterline \
    POSTGRES_USER=meterline

                                                                                          
                                                        
EXPOSE 3200

                                                                                          
                                                                                        
               
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3200)+'/health/ready').then((r)=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))"

                                                                                    
                                                                                     
ENTRYPOINT ["node", "/app/dist/startup/main.js"]
