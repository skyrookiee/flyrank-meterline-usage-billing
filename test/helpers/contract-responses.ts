import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { answerFields, contractResponses } from '../../src/release/contract-responses';

   
                                       
  
                                                                                               
                                                                                             
                                         
   

const repositoryRoot = resolve(__dirname, '..', '..', '..');

export function theContract(): string {
  return readFileSync(join(repositoryRoot, 'docs', '09-api-contract.md'), 'utf8');
}

export { answerFields };

   
                                                                              
  
                                                                                           
                                                           
   
export function compareWithContract(
  answers: readonly { readonly route: string; readonly fields: readonly string[] }[],
): readonly string[] {
  return contractResponses({ contract: theContract(), answers }).mismatches;
}
