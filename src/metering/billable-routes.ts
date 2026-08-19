   
                                         
  
                                                                                          
                                                                                              
                                                                                     
   

export interface BillableRoute {
  readonly method: string;
  readonly path: string;
}

export const BILLABLE_ROUTES: readonly BillableRoute[] = [
  { method: 'POST', path: '/v1/meter' },
  { method: 'POST', path: '/v1/generate' },
];

   
                                                                   
  
                                                                                              
                                                          
   
export function isBillableRequest(
  routes: readonly BillableRoute[],
  method: string,
  path: string,
): boolean {
  return routes.some((route) => route.method === method && route.path === path);
}
