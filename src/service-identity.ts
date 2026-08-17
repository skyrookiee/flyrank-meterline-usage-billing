import { readFileSync } from 'node:fs';
import { join } from 'node:path';

   
                                                        
  
                                                                                           
                                             
   
export const SERVICE_ID = 'meterline';

                                                   
export const SERVICE_VERSION = readVersion();

function readVersion(): string {
  const manifest: unknown = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8'));

  if (typeof manifest === 'object' && manifest !== null && 'version' in manifest) {
    const version: unknown = manifest.version;
    if (typeof version === 'string') {
      return version;
    }
  }

  throw new Error('The package manifest carries no version.');
}
