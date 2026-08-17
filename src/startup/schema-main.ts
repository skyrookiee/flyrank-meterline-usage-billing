import { Database } from './postgres';
import { applyPendingAssets, listAssets } from './schema';
import { readSettings } from './settings';

   
                                 
  
                                                                                         
                                                                                        
                                                                                     
                                                                                         
              
   
async function main(): Promise<number> {
  const directory = process.argv[2];
  if (directory === undefined) {
    process.stderr.write('The schema step was given no directory to apply.\n');
    return 1;
  }

  try {
    const settings = readSettings(process.env);
    const database = new Database(settings);

    if (!(await database.isOwner())) {
      process.stderr.write('The connection is not the owner of the database.\n');
      return 1;
    }

    await applyPendingAssets({ assets: listAssets(directory), database });
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

void main().then((code) => {
  process.exitCode = code;
});
