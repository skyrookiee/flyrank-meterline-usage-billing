   
                                                                      
  
                                                                                      
                                                                                     
                                                                                      
   

                                    
export type GateOutcome = 'passed' | 'failed' | 'unobserved';

export interface Gate {
                         
  readonly name: string;
  readonly command: string;
  readonly expected: string;
}

export const GATES: readonly Gate[] = [
  {
    name: 'The build',
    command: 'npm run build',
    expected: 'The project builds with no error.',
  },
  {
    name: 'Static checks',
    command: 'npm run lint',
    expected: 'No warning and no error.',
  },
  {
    name: 'Formatting',
    command: 'npm run format:check',
    expected: 'Every file is formatted as the project formats them.',
  },
  {
    name: 'The unit suite',
    command: 'npm run test:unit',
    expected: 'Every unit test passes.',
  },
  {
    name: 'The integration suite',
                                                                                             
                                                                                            
                                                                
    command: 'npm run test:integration -- --runInBand',
    expected: 'Every integration test passes against a real PostgreSQL.',
  },
  {
    name: 'The end-to-end suite',
    command: 'npm run test:e2e',
    expected: 'Every end-to-end test passes against a real PostgreSQL.',
  },
  {
    name: 'Hermeticity',
    command: 'npm run ids:check',
    expected: 'The identifier inventory and the suite agree.',
  },
  {
    name: 'The evaluation pack',
    command: 'npm run pack:check',
    expected: 'The manifest names the published address and every route the service serves.',
  },
  {
    name: 'The container lifecycle',
    command: 'npm run test:integration -- --testPathPatterns "image"',
    expected: 'The image builds, the container starts, and it answers.',
  },
  {
    name: "The deployment's whole lifecycle",
    command: 'npm run lifecycle:check',
    expected:
      'The container starts in order, serves, stops cleanly, restarts with its data, and comes up on a fresh volume.',
  },
  {
    name: 'The security sweep',
    command: 'npm run test:e2e -- --testPathPatterns "security"',
    expected: 'The four security claims hold.',
  },
  {
    name: 'The behavioural probes',
    command: 'npm run test:e2e -- --testPathPatterns "acceptance-probes" --passWithNoTests=false',
    expected: 'Every named probe passes against the built system.',
  },
];

   
                           
  
                                                                                             
                                                                                               
      
   
export const LIVE_CHECK: Gate = {
  name: 'The live provider check',
  command: 'npm run live:check',
  expected: 'The configured provider answers and reports its usage.',
};

                                                                             
export interface RepositoryCheck {
                          
  readonly name: string;
  readonly command: string;
}

export interface GateSize {
                                                
  readonly commands: number;
                                                       
  readonly repositoryChecks: number;
                                                       
  readonly total: number;
}

                                     
export interface GateResult {
  readonly gate: Gate;
  readonly outcome: GateOutcome;
                                                
  readonly reason: string | undefined;
}
