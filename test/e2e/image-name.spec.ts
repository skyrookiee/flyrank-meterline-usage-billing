import { imageNameAgreement } from '../../src/release/release-gate';

   
                  
  
                                                                                               
                                                                                              
        
   

                                                  
const COMPOSE = ['name: meterline', 'services:', '  app:', '    image: meterline'].join('\n');

describe('the image name', () => {
  it('E2E-REL-20 passes when every document states the same name', () => {
    const image = imageNameAgreement({
      compose: COMPOSE,
      documents: [
        { name: 'the deployment document', text: 'The image is named `meterline`.' },
        { name: 'the runbook', text: 'Build the image named `meterline`.' },
      ],
    });

    console.log('the mismatches', image.mismatches);

    expect(image.name).toBe('meterline');
    expect(image.mismatches).toEqual([]);
  });

  it('E2E-REL-20 reports a document that states a different name', () => {
    const image = imageNameAgreement({
      compose: COMPOSE,
      documents: [
        { name: 'the deployment document', text: 'The image is named `meterline`.' },
        { name: 'the runbook', text: 'Build the image named `meterline-v2`.' },
      ],
    });

    console.log('the mismatches', image.mismatches);

    expect(image.mismatches.join(' ')).toContain('the runbook');
    expect(image.mismatches.join(' ')).toContain('meterline-v2');
  });

  it('E2E-REL-20 reports a document that states no name', () => {
    const image = imageNameAgreement({
      compose: COMPOSE,
      documents: [{ name: 'the runbook', text: 'Build the image.' }],
    });

    console.log('the mismatches', image.mismatches);

    expect(image.mismatches.join(' ')).toContain('the runbook');
  });
});
