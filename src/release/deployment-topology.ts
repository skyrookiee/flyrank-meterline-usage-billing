   
                               
  
                                                                                             
                                                                                            
                                                                                         
                                                                                         
              
  
                                                                                            
                    
   

export interface DeploymentTopology {
  readonly services: number;
  readonly serviceNames: readonly string[];
                                                                   
  readonly injectsEnvironment: boolean;
                                                              
  readonly publishesPort: boolean;
  readonly carriesDatabase: boolean;
                                                            
  readonly carriesSource: boolean;
                                             
  readonly mismatches: readonly string[];
}

   
                                                                                        
  
                                                   
                                                                             
   
export function deploymentTopology(facts: {
  readonly compose: string;
  readonly dockerfile: string;
}): DeploymentTopology {
  const mismatches: string[] = [];

  const serviceNames: string[] = [];
  const lines = facts.compose.split(/\r?\n/);
  const servicesAt = lines.findIndex((line) => line === 'services:');

  for (let index = servicesAt + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';

    if (/^[A-Za-z]/.test(line)) {
      break;
    }

    const service = /^ {2}([A-Za-z][A-Za-z0-9_-]*):\s*$/.exec(line);

    if (service !== null) {
      serviceNames.push(service[1] ?? '');
    }
  }

  const services = serviceNames.length;

  if (services !== 1) {
    mismatches.push(
      `the compose file declares ${services} services and the project claims that it declares one.`,
    );
  }

  const injectsEnvironment = /env_file:[\s\S]*?METERLINE_ENV_FILE/.test(facts.compose);
  const publishesPort = /ports:[\s\S]*?API_HOST_PORT/.test(facts.compose);

  if (!injectsEnvironment) {
    mismatches.push(
      "the compose file does not inject the operator's environment file into the service.",
    );
  }

  if (!publishesPort) {
    mismatches.push("the compose file does not publish the application's port.");
  }

                                                                        
  const carriesDatabase = /postgresql-\d+/.test(facts.dockerfile);
  const carriesSource = /COPY\s+--from=dependencies\s+\/app\/src\s+\.\/src/.test(facts.dockerfile);

  if (!carriesDatabase) {
    mismatches.push('the image does not carry the database server the application belongs with.');
  }

  if (!carriesSource) {
    mismatches.push("the image does not carry the project's own source.");
  }

  return {
    services,
    serviceNames,
    injectsEnvironment,
    publishesPort,
    carriesDatabase,
    carriesSource,
    mismatches,
  };
}
