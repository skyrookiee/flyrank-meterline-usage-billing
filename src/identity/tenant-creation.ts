import { ServiceError } from '../errors/service-error';
import type { Transaction } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn } from '../database/row-mapper';
import { checkTenantName, deriveTenantIdentifier, tenantNameRefusal } from './tenant-identifier';

   
                            
  
                                                                                           
                                                                                               
                                
  
                                                                                             
                                                                                             
                                                                                 
   

export interface Tenant {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly status: string;
}

   
                                                                    
  
                                                                                            
                                                                                             
                                                               
   
export type StatementRunner = Pick<Transaction, 'query'>;

                                                                    
const MAX_ATTEMPTS = 10;

                                                                      
const SLUG_CONSTRAINT = 'tenants_slug_key';

const TENANT_COLUMNS = [
  { name: 'id', kind: 'uuid' },
  { name: 'name', kind: 'text' },
  { name: 'slug', kind: 'text' },
  { name: 'status', kind: 'text' },
] as const satisfies readonly ReadColumn[];

export class TenantCreator {
  constructor(private readonly database: StatementRunner) {}

  async isTaken(candidate: string): Promise<boolean> {
    const answer = await this.database.query('SELECT 1 FROM tenants WHERE slug = $1', [candidate]);
    return answer.rowCount > 0;
  }

     
                                
    
                                                                                          
                                                                                          
                                                                                        
     
  async create(displayName: string): Promise<Tenant> {
    const problem = checkTenantName(displayName);
    if (problem !== undefined) {
      throw tenantNameRefusal(problem);
    }

    const name = displayName.trim();
    const base = deriveTenantIdentifier(name);
    if (base === undefined) {
      throw tenantNameRefusal({
        field: 'tenantName',
        reason:
          'The tenant name must contain at least one letter or digit, so that it can be used as an identifier.',
      });
    }

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const candidate = attempt === 1 ? base : `${base}-${attempt}`;

      if (await this.isTaken(candidate)) {
        continue;
      }

      try {
        return await this.insert(name, candidate);
      } catch (error) {
                                                                                      
                                   
        if (!isSlugTaken(error)) {
          throw error;
        }
      }
    }

    throw new ServiceError('INTERNAL_ERROR', 'The tenant could not be created.');
  }

     
                                                             
    
                                                                                          
                                                                  
     
  private async insert(name: string, slug: string): Promise<Tenant> {
    const answer = await this.database.query(
      `INSERT INTO tenants (name, slug, status)
       VALUES ($1, $2, 'active')
       RETURNING id, name, slug, status`,
      [name, slug],
    );

    const row = answer.rows[0];
    if (row === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The tenant could not be created.');
    }

    return mapRow(row, TENANT_COLUMNS, (values) => ({
      id: values.id,
      name: values.name,
      slug: values.slug,
      status: values.status,
    }));
  }
}

                                                                                   
function isSlugTaken(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const failure = error as { code?: unknown; constraint?: unknown };
  return failure.code === '23505' && failure.constraint === SLUG_CONSTRAINT;
}
