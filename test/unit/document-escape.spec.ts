import { escapeCell, escapeHtml } from '../../src/documents/escape';

   
                                                                
  
                                                                                      
                                                                         
   

describe('the page rule', () => {
  it('makes the five characters that can change the markup safe', () => {
    expect(escapeHtml('&')).toBe('&amp;');
    expect(escapeHtml('<')).toBe('&lt;');
    expect(escapeHtml('>')).toBe('&gt;');
    expect(escapeHtml('"')).toBe('&quot;');
    expect(escapeHtml("'")).toBe('&#39;');
  });

  it('leaves the characters that cannot change the markup alone', () => {
    const value = 'Northwind Robotics Ltd · 41 Fenchurch Avenue';

    expect(escapeHtml(value)).toBe(value);
  });

  it('makes a name that carries markup into text', () => {
    console.log('the name', escapeHtml('<script>alert(1)</script>'));

    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escapeHtml('<script>alert(1)</script>')).not.toContain('<script>');
  });

  it('escapes the ampersand before anything else, so the entities are not escaped twice', () => {
    expect(escapeHtml('&lt;')).toBe('&amp;lt;');
  });
});

describe('the cell rule', () => {
  it('prefixes a cell that begins with a formula character with a quote', () => {
    for (const character of ['=', '+', '@']) {
      console.log('the cell', escapeCell(`${character}1+1`));

      expect(escapeCell(`${character}1+1`)).toBe(`'${character}1+1`);
    }
  });

  it('prefixes a cell that begins with a tab or a carriage return', () => {
    expect(escapeCell('\tvalue')).toBe("'\tvalue");
    expect(escapeCell('\rvalue')).toBe('"\'\rvalue"');
  });

  it('leaves a cell that is nothing but a number alone, so that a spreadsheet sums it', () => {
                                                                                     
                                                      
    console.log('the cell', escapeCell('-0.002000'));

    expect(escapeCell('-0.002000')).toBe('-0.002000');
    expect(escapeCell('12.50')).toBe('12.50');
    expect(escapeCell('-12')).toBe('-12');
  });

  it('prefixes a cell that begins with a dash and is not a number', () => {
    expect(escapeCell('-1+1')).toBe("'-1+1");
  });

  it('quotes a cell that carries a comma, a quote or a newline', () => {
    expect(escapeCell('a,b')).toBe('"a,b"');
    expect(escapeCell('a"b')).toBe('"a""b"');
    expect(escapeCell('a\nb')).toBe('"a\nb"');
    expect(escapeCell('a\rb')).toBe('"a\rb"');
  });

  it('leaves a cell that needs neither alone', () => {
    console.log('the cell', escapeCell('API call'));

    expect(escapeCell('API call')).toBe('API call');
    expect(escapeCell('0.002000')).toBe('0.002000');
  });

  it('guards a cell that begins with a formula before it is quoted', () => {
                                                                                     
                                               
    expect(escapeCell('=1,2')).toBe('"\'=1,2"');
  });
});
