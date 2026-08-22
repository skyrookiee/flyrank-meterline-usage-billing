import { createHash } from 'node:crypto';
import type { DatabaseClient } from '../database/database-client';
import type { JobLock } from './job-runner';

   
                                                             
  
                                                                                          
                                                                                           
                                                                                      
                                        
   

   
                     
  
                                                                                            
                                                                                            
                   
   
function lockNumber(name: string): string {
  const digest = createHash('sha256').update(name).digest();
                                                                      
  const value = digest.readBigUInt64BE(0) & 0x7fff_ffff_ffff_ffffn;
  return value.toString();
}

export class PostgresJobLock implements JobLock {
  constructor(private readonly database: DatabaseClient) {}

     
                                                                  
    
                                                                                          
                                                                    
     
  async withLock<T>(name: string, work: () => Promise<T>): Promise<T | undefined> {
    const key = lockNumber(name);

    return this.database.withConnection(async (connection) => {
      const answer = await connection.query('SELECT pg_try_advisory_lock($1::bigint) AS taken', [
        key,
      ]);
      const taken = answer.rows[0]?.taken === true;
      if (!taken) {
        return undefined;
      }

      try {
        return await work();
      } finally {
        await connection
          .query('SELECT pg_advisory_unlock($1::bigint)', [key])
          .catch(() => undefined);
      }
    });
  }
}
