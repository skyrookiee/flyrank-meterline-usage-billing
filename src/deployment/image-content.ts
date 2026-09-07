   
                                                                    
  
                                                                                         
                                                                                         
                                                                                         
                                                        
  
                                                                                             
                                                                                        
                                                                                          
                                             
   

export const REQUIRED_IMAGE_ENTRIES: readonly string[] = [
  'dist',
  'src',
  'node_modules',
  'package.json',
  'db',
];

                                                             
export const FORBIDDEN_IMAGE_ENTRIES: readonly string[] = [
  'test',
  'coverage',
  '.env',
  '.env.example',
];

export interface ImageContent {
                                                                     
  readonly applicationEntries: readonly string[];
                                                                           
  readonly installedPackages: readonly string[];
}

   
                                                                  
  
                                                                                       
   
export function policyViolations(
  content: ImageContent,
  developmentDependencies: readonly string[],
): string[] {
  const violations: string[] = [];

  for (const required of REQUIRED_IMAGE_ENTRIES) {
    if (!content.applicationEntries.includes(required)) {
      violations.push(`the image is missing ${required}`);
    }
  }

  for (const forbidden of FORBIDDEN_IMAGE_ENTRIES) {
    if (content.applicationEntries.includes(forbidden)) {
      violations.push(`the image carries ${forbidden}`);
    }
  }

  for (const dependency of developmentDependencies) {
    if (content.installedPackages.includes(dependency)) {
      violations.push(`the image carries the development dependency ${dependency}`);
    }
  }

  return violations;
}
