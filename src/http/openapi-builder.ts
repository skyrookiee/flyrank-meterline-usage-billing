import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { descriptionOf } from './describe';
import type { RouteDescription } from './describe';

   
                                                                
  
                                                                                          
                                                                                      
                                                                                 
               
  
                                                                                        
                                                                                   
   

const METHODS: Readonly<Record<number, string>> = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
  [RequestMethod.PUT]: 'put',
  [RequestMethod.DELETE]: 'delete',
  [RequestMethod.PATCH]: 'patch',
};

export interface ContractOptions {
  readonly controllers: readonly unknown[];
  readonly baseUrl: string;
  readonly errorCodes: Readonly<Record<string, number>>;
                                             
  readonly version: string;
}

   
                                                       
  
                                                                                          
                                                                                       
                                                              
   
export function contractDocument(options: ContractOptions): Record<string, unknown> {
  const paths: Record<string, unknown> = {};

  for (const path of pathsOf(options.controllers)) {
    const existing = (paths[path.address] ?? {}) as Record<string, unknown>;
    existing[path.method] = operationOf(path);
    paths[path.address] = existing;

                                                                                        
                                                   
    for (const format of path.description.formats ?? []) {
      const address = `${path.address}.${format.suffix}`;
      const variant = (paths[address] ?? {}) as Record<string, unknown>;
      variant[path.method] = {
        ...operationOf(path),
        summary: format.summary,
      };
      paths[address] = variant;
    }
  }

  return {
    openapi: '3.0.3',
    info: {
      title: 'Meterline',
      version: options.version,
      description:
        'The usage metering and billing engine: idempotent metering, quota enforcement, exact token pricing, and Stripe subscription management.',
    },
    servers: [{ url: options.baseUrl }],
    tags: TAGS,
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'A session token for a person, or an API key for a machine.',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message', 'requestId'],
              properties: {
                code: { type: 'string', enum: Object.keys(options.errorCodes) },
                message: { type: 'string' },
                requestId: { type: 'string' },
                details: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
      },
    },
  };
}

const TAGS = [
  { name: 'identity', description: 'Who is calling, and with what credential.' },
  { name: 'metering', description: 'Billing one action, exactly once.' },
  { name: 'reporting', description: 'What was used, what it cost, and what it says.' },
  { name: 'invoicing', description: 'The month, as a document.' },
  { name: 'billing', description: 'The subscription, and the provider that holds the truth.' },
  { name: 'catalogue', description: 'The published plans and the pinned prices.' },
  { name: 'operations', description: 'What the service did on its own.' },
];

function pathsOf(controllers: readonly unknown[]): readonly {
  readonly address: string;
  readonly method: string;
  readonly description: RouteDescription;
}[] {
  const found: {
    address: string;
    method: string;
    description: RouteDescription;
  }[] = [];

  for (const controller of controllers) {
    const prefix = readPath(controller as object);
    const prototype = (controller as { prototype?: Record<string, unknown> }).prototype;
    if (prototype === undefined) {
      continue;
    }

    for (const name of Object.getOwnPropertyNames(prototype)) {
      const handler = prototype[name];
      if (typeof handler !== 'function') {
        continue;
      }

      const method = METHODS[Reflect.getMetadata(METHOD_METADATA, handler) as number];
      const description = descriptionOf(handler);
      if (method === undefined || description === undefined) {
        continue;
      }

      found.push({
        address: named(addressOf(prefix, readPath(handler))),
        method,
        description,
      });
    }
  }

  return found;
}

function readPath(target: object): string {
  const found = Reflect.getMetadata(PATH_METADATA, target) as unknown;
  return typeof found === 'string' ? found : '';
}

   
                                                                
  
                                                                                       
                                  
   
function named(address: string): string {
  return address.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

                                                                                   
function addressOf(prefix: string, path: string): string {
  const parts = [prefix, path].flatMap((part) => part.split('/')).filter((part) => part !== '');
  return `/${parts.join('/')}`;
}

function operationOf(path: { readonly description: RouteDescription }): Record<string, unknown> {
  const description = path.description;

  return {
    summary: description.summary,
    description: description.description,
    tags: [...description.tags],
    ...(description.parameters === undefined ? {} : { parameters: description.parameters }),
    ...(description.body === undefined
      ? {}
      : {
          requestBody: {
            required: description.body.required,
            description: description.body.description,
          },
        }),
    responses: responsesOf(description.responses ?? {}),
    ...(description.security === false ? {} : { security: [{ bearerAuth: [] }] }),
  };
}

function responsesOf(responses: Readonly<Record<string, string>>): Record<string, unknown> {
  const written: Record<string, unknown> = {};

  for (const [status, description] of Object.entries(responses)) {
    written[status] = {
      description,
      ...(status.startsWith('4') || status.startsWith('5')
        ? { content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } }
        : {}),
    };
  }

  return written;
}
