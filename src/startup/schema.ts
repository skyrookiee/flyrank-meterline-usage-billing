import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

   
                   
  
                                                                                         
                                                                                    
                   
   

export interface SchemaAsset {
                                                                              
  readonly version: string;
  readonly path: string;
                                                                                       
  readonly checksum: string;
}

                                                    
export interface SchemaDatabase {
                                                                              
  recordedAssets(): Promise<string[]>;
  applyAsset(version: string, path: string, checksum: string, ordinal: number): Promise<void>;
                                                                   
  isOwner(): Promise<boolean>;
}

export function listAssets(directory: string): SchemaAsset[] {
  return readdirSync(directory)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => {
      const path = join(directory, name);
      return {
        version: name.slice(0, -'.sql'.length),
        path,
        checksum: createHash('sha256').update(readFileSync(path)).digest('hex'),
      };
    });
}

                                                                                     
export async function applyPendingAssets(options: {
  readonly assets: readonly SchemaAsset[];
  readonly database: SchemaDatabase;
}): Promise<{ applied: string[]; skipped: string[] }> {
  const recorded = new Set(await options.database.recordedAssets());
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const [index, asset] of options.assets.entries()) {
    if (recorded.has(asset.version)) {
      skipped.push(asset.version);
      continue;
    }
    try {
      await options.database.applyAsset(asset.version, asset.path, asset.checksum, index + 1);
    } catch (error) {
      throw new Error(
        `${asset.version}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    applied.push(asset.version);
  }

  return { applied, skipped };
}
