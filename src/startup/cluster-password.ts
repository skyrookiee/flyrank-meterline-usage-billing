import type { Database } from './postgres';
import { StartupRefused } from './startup-refused';

   
                                
  
                                                                                     
                                                                                        
                                                                                    
                                                                                         
                                                   
  
                                                                                        
                                                                                        
                                                                                          
                                       
   
export async function verifyClusterPassword(database: Database): Promise<void> {
  try {
    await database.query('SELECT 1', 'postgres');
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    if (/password authentication failed|28P01/i.test(text)) {
      throw new StartupRefused(
        'database',
        'The volume holds a database cluster that was initialised with a different password.',
        'Set POSTGRES_PASSWORD back to the value the volume was created with, or remove the volume with "docker compose down -v" and start again. The data in the volume is discarded by the second command.',
      );
    }
    throw error;
  }
}
