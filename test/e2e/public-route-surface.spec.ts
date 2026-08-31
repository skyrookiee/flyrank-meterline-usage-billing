import { publicRouteSurface } from '../../src/release/release-gate';

   
                                       
  
                                                                                            
                                                                                                
                            
   

                                         
const CONTRACT = [
  '### 1.6 The public route surface',
  '',
  '| Method | Path | Why it is public |',
  '|---|---|---|',
  '| `GET` | `/health` | The liveness probe reports the health of the process. |',
  '| `GET` | `/health/ready` | The readiness probe reports whether the database is reachable. |',
  '| `POST` | `/v1/auth/register` | No user exists yet. |',
  '| `POST` | `/v1/auth/login` | The caller has no token yet. |',
  '| `GET` | `/v1/plans` | The catalogue is published constants. |',
  '| `POST` | `/v1/webhooks/stripe` | The provider holds no token. |',
].join('\n');

                                                       
const SERVICE = [
  'export const PUBLIC_ROUTES: readonly PublicRoute[] = [',
  "  { method: 'GET', path: LIVENESS_PATH, reason: 'The liveness probe.' },",
  "  { method: 'GET', path: READINESS_PATH, reason: 'The readiness probe.' },",
  "  { method: 'POST', path: '/v1/auth/register', reason: 'No user exists yet.' },",
  "  { method: 'POST', path: '/v1/auth/login', reason: 'The caller has no token yet.' },",
  "  { method: 'GET', path: '/v1/plans', reason: 'Published constants.' },",
  "  { method: 'POST', path: '/v1/webhooks/stripe', reason: 'The provider holds no token.' },",
  '];',
].join('\n');

const HEALTH = [
  "export const LIVENESS_PATH = '/health';",
  "export const READINESS_PATH = '/health/ready';",
].join('\n');

describe("the contract's public route surface", () => {
  it('E2E-REL-16 passes when the table and the service list the same routes', () => {
    const surface = publicRouteSurface({
      contract: CONTRACT,
      service: SERVICE,
      health: HEALTH,
    });

    console.log('the mismatches', surface.mismatches);

    expect(surface.routes).toBe(6);
    expect(surface.mismatches).toEqual([]);
  });

  it('E2E-REL-16 reports a route the table does not list', () => {
    const surface = publicRouteSurface({
      contract: CONTRACT.replace(
        '| `GET` | `/v1/plans` | The catalogue is published constants. |\n',
        '',
      ),
      service: SERVICE,
      health: HEALTH,
    });

    console.log('the mismatches', surface.mismatches);

    expect(surface.mismatches.join(' ')).toContain('/v1/plans');
  });

  it('E2E-REL-16 reports a route the service does not exempt', () => {
    const surface = publicRouteSurface({
      contract: CONTRACT,
      service: SERVICE.replace(
        "  { method: 'GET', path: '/v1/plans', reason: 'Published constants.' },\n",
        '',
      ),
      health: HEALTH,
    });

    console.log('the mismatches', surface.mismatches);

    expect(surface.mismatches.join(' ')).toContain('/v1/plans');
  });
});
