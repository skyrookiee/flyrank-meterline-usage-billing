import { publishedPortAgreement } from '../../src/release/release-gate';

   
                      
  
                                                                                              
                                                                                         
                          
   

                                                    
const COMPOSE = [
  'services:',
  '  app:',
  '    ports:',
  "      - '127.0.0.1:${API_HOST_PORT:-32180}:${PORT:-3200}'",
].join('\n');

const PLACEHOLDER = ['API_HOST_PORT=32180', 'PUBLIC_BASE_URL=http://localhost:32180'].join('\n');

describe('the published port', () => {
  it('E2E-REL-19 passes when every copy states the same port', () => {
    const ports = publishedPortAgreement({
      compose: COMPOSE,
      documents: [
        { name: 'the manifest', text: 'base_url: http://localhost:32180' },
        { name: 'the readme', text: 'The service answers on `http://localhost:32180`.' },
        { name: 'the placeholder contract', text: PLACEHOLDER },
      ],
    });

    console.log('the mismatches', ports.mismatches);

    expect(ports.port).toBe(32180);
    expect(ports.mismatches).toEqual([]);
  });

  it('E2E-REL-19 reports a document that states a different port', () => {
    const ports = publishedPortAgreement({
      compose: COMPOSE,
      documents: [
        { name: 'the manifest', text: 'base_url: http://localhost:32180' },
        { name: 'the runbook', text: 'curl -s localhost:30000/health' },
      ],
    });

    console.log('the mismatches', ports.mismatches);

    expect(ports.mismatches.join(' ')).toContain('the runbook');
    expect(ports.mismatches.join(' ')).toContain('30000');
  });

  it('E2E-REL-19 reports the placeholder contract when it names a different port', () => {
    const ports = publishedPortAgreement({
      compose: COMPOSE,
      documents: [{ name: 'the placeholder contract', text: 'API_HOST_PORT=30000' }],
    });

    console.log('the mismatches', ports.mismatches);

    expect(ports.mismatches.join(' ')).toContain('the placeholder contract');
  });
});
