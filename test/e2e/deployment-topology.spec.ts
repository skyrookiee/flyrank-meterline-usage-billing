import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { deploymentTopology } from '../../src/release/release-gate';

   
                               
  
                                                                                             
                                                                                            
                                                                                     
                                                              
   

const applicationDirectory = resolve(__dirname, '..', '..');

                                                                                  
const FACTS = {
  compose: readFileSync(join(applicationDirectory, 'docker-compose.yml'), 'utf8'),
  dockerfile: readFileSync(join(applicationDirectory, 'Dockerfile'), 'utf8'),
};

describe('the shape of the deployment', () => {
  it('E2E-REL-61 keeps every claim the project makes about the deployment', () => {
    const topology = deploymentTopology(FACTS);

    console.log('the topology', topology);

    expect(topology.mismatches).toEqual([]);
  });

  it('E2E-REL-61 holds one service in the compose file', () => {
    const topology = deploymentTopology(FACTS);

    expect(topology.services).toBe(1);
    expect(topology.serviceNames).toEqual(['app']);
  });

  it("E2E-REL-61 injects the operator's environment file and publishes the port", () => {
    const topology = deploymentTopology(FACTS);

    expect(topology.injectsEnvironment).toBe(true);
    expect(topology.publishesPort).toBe(true);
  });

  it("E2E-REL-61 holds the database and the project's source in the one image", () => {
    const topology = deploymentTopology(FACTS);

    expect(topology.carriesDatabase).toBe(true);
    expect(topology.carriesSource).toBe(true);
  });

  it('E2E-REL-61 reports a compose file that declares a second service', () => {
    const withASecondService = FACTS.compose.replace(
      'services:\n',
      'services:\n  worker:\n    image: meterline\n',
    );

    const topology = deploymentTopology({
      ...FACTS,
      compose: withASecondService,
    });

    console.log('the mismatches', topology.mismatches);

    expect(topology.mismatches.join(' ')).toContain('declares 2 services');
  });

  it("E2E-REL-61 reports an image that does not carry the project's source", () => {
    const withoutSource = FACTS.dockerfile
      .split('\n')
      .filter((line) => !line.includes('/app/src ./src'))
      .join('\n');

    const topology = deploymentTopology({
      ...FACTS,
      dockerfile: withoutSource,
    });

    console.log('the mismatches', topology.mismatches);

    expect(topology.mismatches.join(' ')).toContain("does not carry the project's own source");
  });
});
