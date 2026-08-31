import { contractRoutes } from '../../src/release/release-gate';

   
                            
  
                                                                                            
                                          
   

                                
const CONTRACT = [
  '## 2. The route map',
  '',
  '| Method | Path | What it does |',
  '|---|---|---|',
  '| `GET` | `/health` | The liveness probe. |',
  '| `GET` | `/health/ready` | The readiness probe. |',
  '| `POST` | `/v1/auth/register` | Registers a tenant. |',
  '| `GET` | `/v1/usage/events/{eventId}` | Reads one event. |',
].join('\n');

const SERVICE = [
  "import { Controller, Get, Post } from '@nestjs/common';",
  '',
  "@Controller('health')",
  'export class HealthController {',
  '  @Get()',
  '  liveness() {}',
  '',
  "  @Get('ready')",
  '  readiness() {}',
  '}',
  '',
  "@Controller('v1/auth')",
  'export class AuthController {',
  "  @Post('register')",
  '  register() {}',
  '}',
  '',
  "@Controller('v1/usage/events')",
  'export class UsageEventsController {',
  "  @Get(':eventId')",
  '  read() {}',
  '}',
].join('\n');

describe("the contract's route map", () => {
  it('E2E-REL-17 passes when the contract and the service name the same routes', () => {
    const routes = contractRoutes({ contract: CONTRACT, service: SERVICE });

    console.log('the mismatches', routes.mismatches);

    expect(routes.routes).toBe(4);
    expect(routes.mismatches).toEqual([]);
  });

  it('E2E-REL-17 reports a route the contract names and the service does not serve', () => {
    const routes = contractRoutes({
      contract: CONTRACT,
      service: SERVICE.replace("  @Get(':eventId')\n", ''),
    });

    console.log('the mismatches', routes.mismatches);

    expect(routes.mismatches.join(' ')).toContain('/v1/usage/events/{eventId}');
  });

  it('E2E-REL-17 reports a route the service serves and the contract does not name', () => {
    const routes = contractRoutes({
      contract: CONTRACT.replace('| `GET` | `/health/ready` | The readiness probe. |\n', ''),
      service: SERVICE,
    });

    console.log('the mismatches', routes.mismatches);

    expect(routes.mismatches.join(' ')).toContain('/health/ready');
  });
});
