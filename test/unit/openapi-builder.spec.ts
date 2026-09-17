import { Get, Post } from '@nestjs/common';
import { contractDocument } from '../../src/http/openapi-builder';
import { Described } from '../../src/http/describe';

   
                               
  
                                                                                        
                                                                                      
                
   

class SampleController {
  @Described({
    summary: 'Bills one action',
    description: 'The same key sent twice records exactly one event.',
    tags: ['metering'],
    body: { required: false, description: 'The metadata of the action.' },
    responses: { 201: 'The event and the position of the tenant.' },
  })
  @Post('meter')
  post(): void {}

  @Described({
    summary: 'Reads the events',
    description: 'One bounded page at a time.',
    tags: ['metering'],
    security: false,
    responses: { 200: 'One page of events.' },
  })
  @Get('events')
  get(): void {}
}

describe('the contract of the service', () => {
  it('is built from the routes the controllers declare', () => {
    const document = contractDocument({
      controllers: [SampleController],
      baseUrl: 'http://127.0.0.1:32180',
      errorCodes: { VALIDATION_ERROR: 400 },
      version: '1.0.0',
    });

    console.log('the paths', Object.keys(document['paths'] ?? {}));

    expect(document['paths']).toBeDefined();
  });

  it('carries the summary and the description of the route', () => {
    const document = contractDocument({
      controllers: [SampleController],
      baseUrl: 'http://127.0.0.1:32180',
      errorCodes: {},
      version: '1.0.0',
    });

    const paths = document['paths'] as Record<string, Record<string, Record<string, unknown>>>;
    const operation = paths['/meter']?.['post'];

    expect(operation?.['summary']).toBe('Bills one action');
    expect(operation?.['description']).toBe('The same key sent twice records exactly one event.');
    expect(operation?.['tags']).toEqual(['metering']);
  });

  it('carries the body and the answers of the route', () => {
    const document = contractDocument({
      controllers: [SampleController],
      baseUrl: 'http://127.0.0.1:32180',
      errorCodes: {},
      version: '1.0.0',
    });

    const paths = document['paths'] as Record<string, Record<string, Record<string, unknown>>>;
    const operation = paths['/meter']?.['post'];

    expect(operation?.['requestBody']).toEqual({
      required: false,
      description: 'The metadata of the action.',
    });
    expect(operation?.['responses']).toHaveProperty('201');
  });

  it('leaves a public route without a credential', () => {
    const document = contractDocument({
      controllers: [SampleController],
      baseUrl: 'http://127.0.0.1:32180',
      errorCodes: {},
      version: '1.0.0',
    });

    const paths = document['paths'] as Record<string, Record<string, Record<string, unknown>>>;

    expect(paths['/events']?.['get']).not.toHaveProperty('security');
    expect(paths['/meter']?.['post']).toHaveProperty('security');
  });

  it('names the codes the service answers with', () => {
    const document = contractDocument({
      controllers: [SampleController],
      baseUrl: 'http://127.0.0.1:32180',
      errorCodes: { VALIDATION_ERROR: 400, NOT_FOUND: 404 },
      version: '1.0.0',
    });

    const components = document['components'] as {
      schemas: { Error: { properties: { error: { properties: { code: { enum: string[] } } } } } };
    };

    expect(components.schemas.Error.properties.error.properties.code.enum).toEqual([
      'VALIDATION_ERROR',
      'NOT_FOUND',
    ]);
  });

  it('names the address the service is published on', () => {
    const document = contractDocument({
      controllers: [SampleController],
      baseUrl: 'http://127.0.0.1:32180',
      errorCodes: {},
      version: '1.0.0',
    });

    expect(document['servers']).toEqual([{ url: 'http://127.0.0.1:32180' }]);
  });
});
