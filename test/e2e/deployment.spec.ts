import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

   
                                                                
  
                                                                                       
                                                                                      
                        
  
                                                                                   
                                                                                    
                                                                                 
   

const ROOT = resolve(__dirname, '..', '..');

const COMPOSE = readFileSync(join(ROOT, 'docker-compose.yml'), 'utf8');
const DOCKERFILE = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');

function listItemsOf(block: string): string[] {
  const items: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('- ')) {
      items.push(trimmed.slice(2).replace(/^['"]|['"]$/g, ''));
    }
  }
  return items;
}

function blockOf(key: string): string {
  const lines = COMPOSE.split(/\r?\n/);
  const start = lines.findIndex((line) => new RegExp(`^\\s{4}${key}:`).test(line));
  if (start === -1) {
    return '';
  }
  const collected: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\s{4}\S/.test(line)) {
      break;
    }
    collected.push(line);
  }
  return collected.join('\n');
}

describe('the deployment', () => {
  it('E2E-DEP-01 holds one service and one image', () => {
    const services = /services:\s*\n\s{2}([a-z0-9_-]+):/.exec(COMPOSE);

    console.log('the services the compose file declares', services?.[1]);

    expect(services?.[1]).toBe('app');
    expect(COMPOSE).toMatch(/^\s{4}image:\s*meterline$/m);
  });

  it('E2E-DEP-01 names the compose project so that it cannot take another name', () => {
    const name = /^name:\s*(\S+)$/m.exec(COMPOSE);

    console.log('the compose project name', name?.[1]);

    expect(name?.[1]).toBe('meterline');
  });

  it('E2E-DEP-01 publishes exactly one port, on the loopback interface only', () => {
    const ports = listItemsOf(blockOf('ports'));

    console.log('the published ports', ports);

    expect(ports).toHaveLength(1);
    const [mapping] = ports;
    expect(mapping).toBeDefined();
    expect(mapping).toMatch(/^127\.0\.0\.1:\$\{API_HOST_PORT:-32180\}:\$\{PORT:-3200\}$/);
  });

  it('E2E-DEP-01 publishes no database port', () => {
    const ports = listItemsOf(blockOf('ports'));

    console.log('the published ports', ports);

    for (const mapping of ports) {
      expect(mapping).not.toContain('5432');
    }
                                                                           
    expect(COMPOSE).toContain('127.0.0.1:5432');
  });

  it('E2E-DEP-01 judges the container by the readiness answer', () => {
    const healthcheck = /healthcheck:[\s\S]*?test:[\s\S]*?\/health\/ready/.test(COMPOSE);

    console.log('the health check asks for the readiness answer', healthcheck);

    expect(healthcheck).toBe(true);
    expect(DOCKERFILE).toContain('/health/ready');
  });

  it('E2E-DEP-01 keeps the environment file out of the image', () => {
    const copies = [...DOCKERFILE.matchAll(/^COPY\s+(.+)$/gm)].map((match) => match[1] ?? '');

    console.log('what the image copies', copies);

    for (const copied of copies) {
      expect(copied).not.toContain('.env');
    }
    expect(COMPOSE).toContain('env_file');
  });

  it('E2E-DEP-01 starts the container with the startup program', () => {
    expect(DOCKERFILE).toContain('ENTRYPOINT ["node", "/app/dist/startup/main.js"]');
  });
});
