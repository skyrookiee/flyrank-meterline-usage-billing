import { commitContract } from '../../src/release/release-gate';

   
                                 
  
                                                                                              
                                                                           
   

const TYPES = ['feat', 'fix', 'test', 'chore', 'docs', 'refactor', 'build', 'ci', 'perf', 'style'];

describe('the shape of a commit message', () => {
  it('E2E-REL-31 passes a message that carries the contract form', () => {
    const contract = commitContract({ subjects: ['feat(CAP-001): the thing the increment does'] });

    console.log('the mismatches', contract.mismatches);

    expect(contract.mismatches).toEqual([]);
  });

  it('E2E-REL-31 reports a message that does not carry the form', () => {
    const contract = commitContract({ subjects: ['the thing the increment does'] });

    console.log('the mismatches', contract.mismatches);

    expect(contract.mismatches.join(' ')).toContain('the thing the increment does');
  });

  it('E2E-REL-31 reports a type the contract does not list', () => {
    const contract = commitContract({
      subjects: ['wibble(CAP-001): the thing the increment does'],
    });

    console.log('the mismatches', contract.mismatches);

    expect(contract.mismatches.join(' ')).toContain('wibble');
  });

  it('E2E-REL-31 reports a message that names two increments', () => {
    const contract = commitContract({
      subjects: ['feat(CAP-001): the thing that also does CAP-002'],
    });

    console.log('the mismatches', contract.mismatches);

    expect(contract.mismatches.join(' ')).toContain('CAP-002');
  });

  it('E2E-REL-31 names the types the contract lists', () => {
    const contract = commitContract({ subjects: [] });

    console.log('the types', contract.types);

    expect(contract.types).toEqual(TYPES);
  });
});
