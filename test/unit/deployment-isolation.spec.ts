import { readFileSync } from 'node:fs';
import { join } from 'node:path';

   
                                                  
  
                                                                                             
                                                                                         
                                                                                           
                                                                                
   

const projectRoot = join(__dirname, '..', '..');

const COMPOSE_FILE = join(projectRoot, 'docker-compose.yml');
const ENVIRONMENT_FILE = join(projectRoot, '.env.example');

const COMMON_PORTS = [3000, 3200, 4000, 5000, 8000, 8080, 9000, 9100, 4566];

describe("the deployment's isolation from another project", () => {
  const compose = readFileSync(COMPOSE_FILE, 'utf8');
  const environment = readFileSync(ENVIRONMENT_FILE, 'utf8');

  const servicesSection = compose.split(/^services:$/m)[1]?.split(/^[a-z]/m)[0] ?? '';

  describe('UT-CNT-06 the names this project creates', () => {
    it('names the compose project, the image and the volume after itself', () => {
      expect(compose).toMatch(/^name: meterline$/m);
      expect(compose).toMatch(/^\s+image: meterline$/m);
      expect(compose).toMatch(/^\s+- pgdata:\/var\/lib\/postgresql\/data$/m);
    });

    it('declares exactly one service and exactly one published port', () => {
      const services = servicesSection.match(/^ {2}[a-z][a-z-]*:$/gm) ?? [];
      const ports = compose.match(/^ {6}- '127\.0\.0\.1:/gm) ?? [];

      expect(services).toHaveLength(1);
      expect(ports).toHaveLength(1);
    });

    it('counts the services and not the named volumes', () => {
      const names = servicesSection.match(/^ {2}[a-z][a-z-]*:$/gm) ?? [];

      expect(names).toEqual(['  app:']);
    });

    it('keeps the database inside the container and publishes nothing else', () => {
      const published = compose.match(/^ {6}- '127\.0\.0\.1:.*$/gm) ?? [];

      expect(published).toHaveLength(1);
      expect(published[0]).not.toContain('5432');
    });
  });

  describe('UT-CNT-06 the port this project publishes', () => {
    it('publishes the service on this project’s own port', () => {
      expect(compose).toContain('${API_HOST_PORT:-32180}');
      expect(environment).toMatch(/^API_HOST_PORT=32180$/m);
    });

    it('publishes a port that no framework or product defaults to', () => {
      const published = Number(/API_HOST_PORT=(\d+)/.exec(environment)?.[1] ?? '0');

      expect(published).toBeGreaterThan(0);
      expect(COMMON_PORTS).not.toContain(published);
    });

    it('reaches the payment provider on this project’s own port', () => {
      expect(environment).toMatch(/^STRIPE_PORT=39100$/m);
      expect(COMMON_PORTS).not.toContain(39100);
    });

    it('keeps the port a configuration value rather than a constant', () => {
      expect(compose).toContain('${API_HOST_PORT:-');
      expect(compose).toContain('${PORT:-3200}');
    });
  });
});
