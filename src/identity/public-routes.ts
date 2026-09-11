import { LIVENESS_PATH, READINESS_PATH } from '../health/health-routes';

   
                            
  
                                                                                             
                                                                                            
                                                                                              
                                                                                            
  
                                                                                              
                                             
   

                                                          
export interface PublicRoute {
  readonly method: string;
  readonly path: string;
  readonly reason: string;
}

                                                           
export const PUBLIC_ROUTES: readonly PublicRoute[] = [
  {
    method: 'GET',
    path: LIVENESS_PATH,
    reason: 'The liveness probe reports the health of the process and touches no dependency.',
  },
  {
    method: 'GET',
    path: READINESS_PATH,
    reason: 'The readiness probe reports whether the database is reachable.',
  },
  {
    method: 'POST',
    path: '/v1/auth/register',
    reason: 'No user exists yet, so there is nothing to authenticate against.',
  },
  {
    method: 'POST',
    path: '/v1/auth/login',
    reason: 'The caller has no token yet, so there is nothing to present.',
  },
  {
    method: 'GET',
    path: '/v1/plans',
    reason:
      'The catalogue is published constants: the same for every reader, and it carries no tenant and no usage.',
  },
  {
    method: 'GET',
    path: '/openapi.json',
    reason:
      'The contract describes the routes and their answers, and carries no tenant and no usage.',
  },
  {
    method: 'POST',
    path: '/v1/webhooks/stripe',
    reason:
      'The payment provider is not a tenant and holds no token; that route is guarded by signature verification instead.',
  },
];

export function isPublicRoute(method: string, path: string): boolean {
  const withoutTrailingSlash = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  return PUBLIC_ROUTES.some(
    (route) => route.method === method && route.path === withoutTrailingSlash,
  );
}
