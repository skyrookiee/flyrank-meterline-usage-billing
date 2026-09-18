import { manifestProbes, readmeRoutes, serviceRoutes, shapeOf } from '../helpers/service-routes';

   
                                    
  
                                                                                          
                                                                                       
                                                                                       
                                                                        
   

describe.skip('the documentation and the routes', () => {
  it('IN-OP-02 names every route the readme names is a route the service serves', () => {
    const served = serviceRoutes();
    const named = readmeRoutes();

    console.log('the routes the service serves', served.length);
    console.log('the routes the readme names', named.length);

    const unknown = named.filter(
      (route) =>
        !served.some(
          (candidate) =>
            candidate.method === route.method && shapeOf(candidate.path) === shapeOf(route.path),
        ),
    );

    console.log('the routes the readme names and the service does not serve', unknown);

    expect(unknown).toEqual([]);
  });

  it('IN-OP-02 names every route the service serves in the readme', () => {
    const served = serviceRoutes();
    const named = readmeRoutes();

    const missing = served.filter(
      (route) =>
        !named.some(
          (candidate) =>
            candidate.method === route.method && shapeOf(candidate.path) === shapeOf(route.path),
        ),
    );

    console.log('the routes the readme does not name', missing);

    expect(missing).toEqual([]);
  });

  it('IN-OP-02 probes only paths the service serves', () => {
    const served = serviceRoutes();
    const probes = manifestProbes();

    console.log('the probes', probes.length);

    const unknown = probes.filter(
      (probe) =>
        !served.some(
          (route) => route.method === probe.method && shapeOf(route.path) === shapeOf(probe.path),
        ),
    );

    console.log('the probes that name a path the service does not serve', unknown);

    expect(unknown).toEqual([]);
  });
});
