import { crossedThresholds, QUOTA_THRESHOLDS } from '../../src/metering/quota-threshold';

   
                                               
  
                                                                                              
                                                                                                
                                                                                               
                                                  
   

describe('the quota thresholds', () => {
  it('UT-RPT-05 reaches a threshold at the threshold and not one short of it', () => {
    const crossed = (used: number, limit: number): readonly number[] =>
      crossedThresholds({ dimension: 'api_call', used, limit });

    console.log('the thresholds each position reaches', {
      below: crossed(799, 1000),
      atEighty: crossed(800, 1000),
      aboveEighty: crossed(801, 1000),
      atOneHundred: crossed(1000, 1000),
      beyondOneHundred: crossed(1200, 1000),
    });

    expect(crossed(799, 1000)).toEqual([]);
    expect(crossed(800, 1000)).toEqual([80]);
    expect(crossed(801, 1000)).toEqual([80]);
    expect(crossed(1000, 1000)).toEqual([80, 100]);
    expect(crossed(1200, 1000)).toEqual([80, 100]);
  });

  it('reaches no threshold in a dimension with no allowance', () => {
    const crossed = (used: number, limit: number): readonly number[] =>
      crossedThresholds({ dimension: 'ai_token', used, limit });

    console.log('the thresholds a dimension with no allowance reaches', crossed(5, 0));

    expect(crossed(0, 0)).toEqual([]);
    expect(crossed(5, 0)).toEqual([]);
  });

  it('names the two thresholds the service raises', () => {
    expect(QUOTA_THRESHOLDS).toEqual([80, 100]);
  });
});
