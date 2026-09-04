import { documentIndex } from '../../src/release/release-gate';

   
                                                
  
                                                                                           
             
   

const INDEX = [
  '# Documentation',
  '',
  '| 1 | [The first document](01-first.md) | A description. |',
  '| 2 | [The second document](02-second.md) | A description. |',
].join('\n');

const DOCUMENTS = ['01-first.md', '02-second.md'];

describe('the documentation index', () => {
  it('E2E-REL-42 passes an index that names every document', () => {
    const index = documentIndex({ index: INDEX, documents: DOCUMENTS });

    console.log('the mismatches', index.mismatches);

    expect(index.mismatches).toEqual([]);
  });

  it('E2E-REL-42 reports a document the index does not name', () => {
    const index = documentIndex({ index: INDEX, documents: [...DOCUMENTS, '03-third.md'] });

    console.log('the mismatches', index.mismatches);

    expect(index.mismatches.join(' ')).toContain('03-third.md');
  });

  it('E2E-REL-42 reports a document the index names that does not exist', () => {
    const index = documentIndex({ index: INDEX, documents: ['01-first.md'] });

    console.log('the mismatches', index.mismatches);

    expect(index.mismatches.join(' ')).toContain('02-second.md');
  });
});
