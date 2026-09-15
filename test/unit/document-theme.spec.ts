import { STYLESHEET, SURFACES, TOKENS } from '../../src/documents/theme';

   
                                      
  
                                                                                         
                                                                                       
                                                                                         
                                                     
   

describe('the theme', () => {
  it('holds the seven colours a document chooses from', () => {
    console.log('the tokens', TOKENS);

    expect(Object.keys(TOKENS)).toHaveLength(7);
    for (const [name, value] of Object.entries(TOKENS)) {
      expect(value).toMatch(/^#[0-9a-f]{6}$/);
      expect(name).toMatch(/^[a-z]+$/);
    }
  });

  it('names no colour of its own in the stylesheet', () => {
    const declared = [...Object.values(TOKENS), ...Object.values(SURFACES)];
    const used = STYLESHEET.match(/#[0-9a-f]{6}/g) ?? [];

    console.log('the colours the stylesheet names', [...new Set(used)]);

    for (const colour of used) {
      expect(declared).toContain(colour);
    }
  });

  it('declares every colour it uses as a custom property', () => {
    const declared = [...Object.keys(TOKENS), ...Object.keys(SURFACES)];
    const used = [...STYLESHEET.matchAll(/var\(--([a-z]+)\)/g)].map((match) => match[1]);

    console.log('the custom properties the stylesheet uses', [...new Set(used)]);

    for (const name of used) {
      expect(declared).toContain(name);
    }
  });

  it('uses every colour it declares', () => {
    for (const name of Object.keys(TOKENS)) {
      expect(STYLESHEET).toContain(`var(--${name})`);
    }
  });

  it('carries the three rules that make a page printable', () => {
    console.log('the print rules', STYLESHEET.match(/@media print[^{]*/)?.[0]?.trim());

    expect(STYLESHEET).toContain('@media print');
    expect(STYLESHEET).toContain('thead { display: table-header-group; }');
    expect(STYLESHEET).toContain('page-break-inside: avoid');
  });

  it('has no script in it, because a document that needs one cannot be printed', () => {
    expect(STYLESHEET).not.toContain('<script');
  });
});
