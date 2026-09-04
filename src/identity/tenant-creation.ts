import { ServiceError } from '../errors/service-error';
import type { Transaction } from '../database/database-client';
import { mapRow } from '../database/row-mapper';
import type { ReadColumn } from '../database/row-mapper';
import { checkTenantName, requireTenantIdentifier, tenantNameRefusal } from './tenant-identifier';

   
                            
  
                                                                                           
                                                                                               
                                
  
                                                                                             
                                                                                             
                                                                                 
   

export interface Tenant {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly status: string;
}

   
                                                                    
  
                                                                                            
                                                                                             
                                                               
   
export type StatementRunner = Pick<Transaction, 'query'>;

   
                                                                
  
                                                                                            
                                                                       
   
const MAX_ATTEMPTS = 1000;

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

     
                                
    
                                                                                          
                                                                                          
                                                                                        
    
                                                                                             
                                                                 
     
  async create(displayName: string, runner: StatementRunner = this.database): Promise<Tenant> {
    const problem = checkTenantName(displayName);
    if (problem !== undefined) {
      throw tenantNameRefusal(problem);
    }

    const name = displayName.trim();
    const base = requireTenantIdentifier(name);

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const candidate = attempt === 1 ? base : `${base}-${attempt}`;

      if (await this.holds(runner, candidate)) {
        continue;
      }

      const tenant = await this.insert(runner, name, candidate);
      if (tenant !== undefined) {
        return tenant;
      }

                                                                                            
                         
    }

    throw new ServiceError('INTERNAL_ERROR', 'The tenant could not be created.');
  }

     
                                                             
    
                                                                                            
                                                                                             
                                                                                          
                                                                  
     
  private async insert(
    runner: StatementRunner,
    name: string,
    slug: string,
  ): Promise<Tenant | undefined> {
    const answer = await runner.query(
      `INSERT INTO tenants (name, slug, status)
       VALUES ($1, $2, 'active')
       ON CONFLICT (slug) DO NOTHING
       RETURNING id, name, slug, status`,
      [name, slug],
    );

    const row = answer.rows[0];
    if (row === undefined) {
      return undefined;
    }

    return mapRow(row, TENANT_COLUMNS, (values) => ({
      id: values.id,
      name: values.name,
      slug: values.slug,
      status: values.status,
    }));
  }

  private async holds(runner: StatementRunner, candidate: string): Promise<boolean> {
    const answer = await runner.query('SELECT 1 FROM tenants WHERE slug = $1', [candidate]);
    return answer.rowCount > 0;
  }
}
