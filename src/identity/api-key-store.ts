import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseClient } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn, ReadValues } from '../database/row-mapper';
import type { ReadLayer } from '../database/read-layer';

   
                                                 
  
                                                                                      
                                                                                       
                                                                                          
                       
  
                                                                                      
                                                                                
   

const KEY_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'tenant_id', kind: 'uuid' },
  { name: 'name', kind: 'text' },
  { name: 'prefix', kind: 'text' },
  { name: 'key_hash', kind: 'text' },
  { name: 'scopes', kind: 'text_array' },
  { name: 'last_used_at', kind: 'optional_timestamp' },
  { name: 'created_at', kind: 'timestamp' },
  { name: 'revoked_at', kind: 'optional_timestamp' },
] as const satisfies readonly ReadColumn[];

export interface ApiKeyRow {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly prefix: string;
  readonly keyHash: string;
  readonly scopes: readonly string[];
  readonly lastUsedAt: Date | null;
  readonly createdAt: Date;
  readonly revokedAt: Date | null;
}

                                                  
export interface IssuedApiKey {
  readonly key: string;
                                               
  readonly prefix: string;
  readonly name: string;
  readonly scopes: readonly string[];
  readonly createdAt: Date;
}

export const API_KEY_PREFIX = 'ml_live';

export class ApiKeyStore {
  constructor(
    private readonly database: DatabaseClient,
    private readonly reads: ReadLayer,
  ) {}

     
                              
    
                                                                                        
                                                                            
     
  async create(tenantId: string, name: string, scopes: readonly string[]): Promise<IssuedApiKey> {
    const prefix = `${API_KEY_PREFIX}_${randomBytes(4).toString('hex')}`;
    const secret = randomBytes(32).toString('base64url');
    const key = `${prefix}_${secret}`;

    const answer = await this.database.query(
      `INSERT INTO api_keys (tenant_id, name, prefix, key_hash, scopes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING created_at`,
      [tenantId, name, prefix, digestOf(key), [...scopes]],
    );

    const row = answer.rows[0];
    const createdAt = row === undefined ? new Date() : (row['created_at'] as Date);

    return { key, prefix, name, scopes: [...scopes], createdAt };
  }

                                         
  async list(tenantId: string): Promise<readonly ApiKeyRow[]> {
    return this.reads.listScoped(tenantId, 'api_keys', KEY_COLUMNS, {}, toKey);
  }

                                                                         
  async revoke(tenantId: string, id: string): Promise<boolean> {
    const answer = await this.database.query(
      `UPDATE api_keys SET revoked_at = now()
        WHERE id = $1 AND tenant_id = $2 AND revoked_at IS NULL`,
      [id, tenantId],
    );
    return answer.rowCount > 0;
  }

     
                                               
    
                                                                                        
                                     
     
  async findByDigest(digest: string): Promise<ApiKeyRow | undefined> {
    const answer = await this.database.query(
      `SELECT ${KEY_COLUMNS.map((column) => column.name).join(', ')}
         FROM api_keys WHERE key_hash = $1 LIMIT 1`,
      [digest],
    );

    const row = answer.rows[0];
    return row === undefined ? undefined : mapRow(row, KEY_COLUMNS, toKey);
  }

                                                                                   
  async touch(id: string): Promise<void> {
    await this.database.query(
      "UPDATE api_keys SET last_used_at = now() WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < now() - interval '1 minute')",
      [id],
    );
  }
}

export function digestOf(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

   
                                                          
  
                                                                                        
                             
   
export function isApiKey(credential: string): boolean {
  return credential.startsWith(`${API_KEY_PREFIX}_`);
}

function toKey(values: ReadValues<typeof KEY_COLUMNS>): ApiKeyRow {
  return {
    id: values.id,
    tenantId: values.tenant_id,
    name: values.name,
    prefix: values.prefix,
    keyHash: values.key_hash,
    scopes: values.scopes,
    lastUsedAt: values.last_used_at,
    createdAt: values.created_at,
    revokedAt: values.revoked_at,
  };
}
