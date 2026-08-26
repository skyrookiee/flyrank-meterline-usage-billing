import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

   
                                           
  
                                                                                           
                                                                                             
                                                                                            
                                                   
  
                                                                                              
                                                                                            
                                                                                     
  
                                                                                               
                                                                                             
                     
   

                                      
export interface NetworkViolation {
  readonly destination: string;
                                             
  readonly transport: string;
}

                                           
const violations: NetworkViolation[] = [];

                                                                                   
const permitted = new Set<string>();

let armed = false;

   
                  
  
                                                                                             
                                
   
export function armNetworkGuard(): void {
  if (armed) {
    return;
  }
  armed = true;

  const originalFetch = globalThis.fetch;
  if (originalFetch !== undefined) {
    const scope = globalThis as unknown as { fetch: typeof globalThis.fetch };
    scope.fetch = (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
      const destination = destinationOfUrl(input);
      if (destination !== undefined) {
        refuse(destination, 'fetch');
      }
      return originalFetch(input, init);
    };
  }

  const originalRequest = http.request;
  http.request = (...args: unknown[]): http.ClientRequest => {
    const destination = destinationOfRequest(args[0]);
    if (destination !== undefined) {
      refuse(destination, 'http');
    }
    return Reflect.apply(originalRequest, http, args) as http.ClientRequest;
  };

  const originalHttpsRequest = https.request;
  https.request = (...args: unknown[]): http.ClientRequest => {
    const destination = destinationOfRequest(args[0]);
    if (destination !== undefined) {
      refuse(destination, 'https');
    }
    return Reflect.apply(originalHttpsRequest, https, args) as http.ClientRequest;
  };

  const originalConnect = net.connect;
  net.connect = (...args: unknown[]): net.Socket => {
    const destination = destinationOfConnect(args);
    if (destination !== undefined) {
      refuse(destination, 'socket');
    }
    return Reflect.apply(originalConnect, net, args) as net.Socket;
  };

  const originalCreateServer = http.createServer;
  http.createServer = (...args: unknown[]): http.Server => {
    const server = Reflect.apply(originalCreateServer, http, args) as http.Server;
    permitWhenListening(server);

    return server;
  };

  const originalHttpsCreateServer = https.createServer;
  https.createServer = (...args: unknown[]): https.Server => {
    const server = Reflect.apply(originalHttpsCreateServer, https, args) as https.Server;
    permitWhenListening(server);

    return server;
  };

  const originalNetCreateServer = net.createServer;
  net.createServer = (...args: unknown[]): net.Server => {
    const server = Reflect.apply(originalNetCreateServer, net, args) as net.Server;
    permitWhenListening(server);

    return server;
  };
}

   
                                                                 
  
                                                                                            
                                                                                               
                                                                                                
                       
   
function permitWhenListening(server: net.Server): void {
  server.once('listening', () => {
    const address = server.address();
    if (address !== null && typeof address === 'object') {
      permitListening(address);
    }
  });
}

   
                                                              
  
                                                                                            
                                                                                               
                                                                                                
                       
   
function permitListening(address: net.AddressInfo): void {
  permitDestination(address.address, address.port);

                                                                                   
  if (address.address === '::' || address.address === '0.0.0.0') {
    permitDestination('127.0.0.1', address.port);
    permitDestination('::1', address.port);
  }
}

   
                                             
  
                                                                                             
                                                                                           
                                                                                       
   
export function permitDestination(host: string, port: number): void {
  permitted.add(`${host}:${port}`);
}

                                                                
export function networkViolations(): readonly NetworkViolation[] {
  return [...violations];
}

                                                   
export function resetNetworkGuard(): void {
  violations.length = 0;
}

                                                           
function refuse(destination: string, transport: string): void {
  if (permitted.has(destination)) {
    return;
  }

  violations.push({ destination, transport });

  throw new Error(
    `The network guard refused a connection to ${destination} made by the ${transport} transport. ` +
      'The routine suite reaches no service but the database and the ones it starts for itself.',
  );
}

                                                  
function destinationOfUrl(input: unknown): string | undefined {
  if (typeof input !== 'string' && !(input instanceof URL)) {
    return undefined;
  }

  try {
    const url = new URL(input.toString());
    return `${url.hostname}:${url.port === '' ? defaultPort(url.protocol) : url.port}`;
  } catch {
    return undefined;
  }
}

                                                      
function destinationOfRequest(url: unknown): string | undefined {
  if (typeof url === 'string' || url instanceof URL) {
    return destinationOfUrl(url);
  }

  if (typeof url !== 'object' || url === null) {
    return undefined;
  }

  const options = url as {
    readonly host?: string;
    readonly hostname?: string;
    readonly port?: number;
    readonly protocol?: string;
  };
  const host = options.host ?? options.hostname;
  if (host === undefined) {
    return undefined;
  }
  const port =
    options.port ?? (options.protocol === undefined ? 80 : defaultPort(options.protocol));

  return `${host}:${port}`;
}

                                                           
function destinationOfConnect(args: readonly unknown[]): string | undefined {
  const first = args[0];

  if (typeof first === 'object' && first !== null) {
    const options = first as {
      readonly host?: string;
      readonly port?: number;
      readonly path?: string;
    };
    if (options.path !== undefined) {
      return undefined;
    }
    const port = options.port;
    if (port === undefined) {
      return undefined;
    }
    return `${options.host ?? '127.0.0.1'}:${port}`;
  }

  if (typeof first === 'number') {
    const host = typeof args[1] === 'string' ? args[1] : '127.0.0.1';
    return `${host}:${first}`;
  }

  return undefined;
}

                                                                   
function defaultPort(protocol: string): string {
  return protocol === 'https:' ? '443' : '80';
}

export function isPermitted(destination: string): boolean {
  return permitted.has(destination);
}
