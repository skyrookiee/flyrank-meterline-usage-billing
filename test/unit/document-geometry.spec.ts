import {
  BLOCK_AFTER_TABLE,
  BOTTOM_MARGIN,
  CONTENT,
  FOOTER_BAND,
  FOOTER_Y,
  MARGIN,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  TABLE_BOTTOM,
  TABLE_ROW_HEIGHT,
  TOP_MARGIN,
  TYPE_SCALE,
  linesThatFit,
} from '../../src/documents/geometry';
import type { TypeRole } from '../../src/documents/geometry';

   
                                           
  
                                                                                         
                                                                                    
                                                                                      
                               
   

describe('the page', () => {
  it('is A4', () => {
    console.log('the page', PAGE_WIDTH, 'by', PAGE_HEIGHT);

    expect(PAGE_WIDTH).toBe(595.28);
    expect(PAGE_HEIGHT).toBe(841.89);
  });

  it('has a column that is the page less the two margins', () => {
    expect(CONTENT).toBe(PAGE_WIDTH - MARGIN * 2);
    expect(CONTENT).toBeGreaterThan(0);
  });

  it('has a top margin above the bottom margin', () => {
    expect(TOP_MARGIN).toBeGreaterThan(0);
    expect(BOTTOM_MARGIN).toBeGreaterThan(0);
  });
});

describe("the footer's band", () => {
  it('is inside the printable area', () => {
    console.log(
      'the footer is drawn at',
      FOOTER_Y,
      'and the margin ends at',
      PAGE_HEIGHT - BOTTOM_MARGIN,
    );

    expect(FOOTER_Y).toBeLessThan(PAGE_HEIGHT - BOTTOM_MARGIN);
    expect(FOOTER_Y + FOOTER_BAND).toBeLessThanOrEqual(PAGE_HEIGHT - BOTTOM_MARGIN);
  });

  it('leaves the area of the table above it', () => {
    expect(TABLE_BOTTOM).toBeLessThan(FOOTER_Y);
  });
});

describe('the rows a table may carry', () => {
  it('is measured from where the table starts', () => {
    const high = linesThatFit(TOP_MARGIN);
    const low = linesThatFit(TOP_MARGIN + 100);

    console.log('the rows that fit', high, 'and', low);

    expect(high).toBeGreaterThan(low);
    expect(low).toBeGreaterThan(0);
  });

  it('never crosses the block that follows the table', () => {
    const from = TOP_MARGIN + 40;
    const rows = linesThatFit(from);

    expect(from + rows * TABLE_ROW_HEIGHT).toBeLessThanOrEqual(TABLE_BOTTOM);
  });

  it('is at least thirty rows for a table that starts at the top margin', () => {
    console.log('the rows that fit from the top', linesThatFit(TOP_MARGIN));

    expect(linesThatFit(TOP_MARGIN)).toBeGreaterThanOrEqual(30);
  });

  it('carries nothing for a table that starts below its own bottom', () => {
    expect(linesThatFit(TABLE_BOTTOM + 1)).toBe(0);
    expect(linesThatFit(TABLE_BOTTOM)).toBe(0);
  });

  it('leaves the block its own space', () => {
    expect(BLOCK_AFTER_TABLE).toBeGreaterThan(0);
    expect(TABLE_BOTTOM).toBe(PAGE_HEIGHT - BOTTOM_MARGIN - BLOCK_AFTER_TABLE);
  });
});

describe('the type scale', () => {
  it('has one entry per role, and every entry has both of its figures', () => {
    const roles = Object.entries(TYPE_SCALE);

    console.log(
      'the roles',
      roles.map(([role]) => role),
    );

    expect(roles.length).toBeGreaterThan(0);
    for (const [role, entry] of roles) {
      const figures = entry as TypeRole;
      console.log(role, figures.page, figures.file);

      expect(typeof figures.page).toBe('number');
      expect(typeof figures.file).toBe('number');
      expect(figures.page).toBeGreaterThan(0);
      expect(figures.file).toBeGreaterThan(0);
    }
  });

  it('gives the title of the document the largest figure', () => {
    const figures = Object.values(TYPE_SCALE).map((entry) => entry.page);

    expect(TYPE_SCALE.title.page).toBe(Math.max(...figures));
  });
});
