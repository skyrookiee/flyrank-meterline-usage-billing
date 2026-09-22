import PDFDocument from 'pdfkit';
import {
  BOTTOM_MARGIN,
  CONTENT,
  FOOTER_Y,
  MARGIN,
  MONEY_BLOCK,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  TABLE_ROW_HEIGHT,
  TOP_MARGIN,
} from './geometry';

   
                                                         
  
                                                                                       
                                                                                          
                                                                                       
                                                                              
  
                                                                                         
                                                                
   

                                                         
const HEADER_HEIGHT = 17;

   
                                       
  
                                                                                          
                                                                            
   
const CARD_HEIGHT = 72;

export const COLOURS = {
  ink: '#111827',
  muted: '#6b7280',
  rule: '#e5e7eb',
  panel: '#f9fafb',
  accent: '#1d4ed8',
  danger: '#b91c1c',
  success: '#047857',
} as const;

export interface PdfFact {
  readonly label: string;
  readonly value: string;
}

export interface PdfCard {
  readonly label: string;
  readonly value: string;
  readonly sub?: string | undefined;
  readonly amount?: string | undefined;
  readonly percent?: number | undefined;
  readonly grand?: boolean | undefined;
}

export interface PdfRow {
  readonly cells: readonly string[];
  readonly right?: boolean;
}

   
                
  
                                                                                        
            
   
export function newDocument(options: {
  readonly title: string;
  readonly author: string;
  readonly subject: string;
  readonly keywords: string;
  readonly createdAt: string;
}): PDFKit.PDFDocument {
  return new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    bufferPages: true,
    info: {
      Title: options.title,
      Author: options.author,
      Subject: options.subject,
      Keywords: options.keywords,
      CreationDate: new Date(options.createdAt),
      ModDate: new Date(options.createdAt),
    },
  });
}

   
                        
  
                                                                  
   
export function pageHead(
  document: PDFKit.PDFDocument,
  options: {
    readonly seller: string;
    readonly kind: string;
    readonly number: string;
    readonly state?: string | undefined;
  },
): void {
  document
    .font('Helvetica-Bold')
    .fontSize(18)
    .fillColor(COLOURS.ink)
    .text(options.seller, MARGIN, TOP_MARGIN, { width: CONTENT / 2 });

  document
    .font('Helvetica-Bold')
    .fontSize(14)
    .fillColor(COLOURS.ink)
    .text(options.kind, MARGIN + CONTENT / 2, TOP_MARGIN, { width: CONTENT / 2, align: 'right' });

  document
    .font('Courier')
    .fontSize(9)
    .fillColor(COLOURS.muted)
    .text(options.number, MARGIN + CONTENT / 2, TOP_MARGIN + 18, {
      width: CONTENT / 2,
      align: 'right',
    });

  if (options.state !== undefined) {
    document
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(COLOURS.ink)
      .text(options.state, MARGIN + CONTENT / 2, TOP_MARGIN + 31, {
        width: CONTENT / 2,
        align: 'right',
      });
  }

  rule(document, TOP_MARGIN + 46);
  document.y = TOP_MARGIN + 54;
}

export function factsStrip(document: PDFKit.PDFDocument, facts: readonly PdfFact[]): void {
  const top = document.y;
  const width = CONTENT / 4;

  document.rect(MARGIN, top, CONTENT, 34).fill(COLOURS.panel);
  document.rect(MARGIN, top, CONTENT, 34).lineWidth(0.5).strokeColor(COLOURS.rule).stroke();

  facts.forEach((fact, index) => {
    const left = MARGIN + 12 + index * width;
    document
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor(COLOURS.muted)
      .text(fact.label, left, top + 8);
    document
      .font('Helvetica')
      .fontSize(9)
      .fillColor(COLOURS.ink)
      .text(fact.value, left, top + 18, { width: width - 16 });
  });

  document.y = top + 44;
}

export function cardsRow(document: PDFKit.PDFDocument, cards: readonly PdfCard[]): void {
  const top = document.y;
  const width = (CONTENT - 24) / 4;

  cards.forEach((card, index) => {
    const left = MARGIN + index * (width + 8);
    document
      .rect(left, top, width, CARD_HEIGHT)
      .lineWidth(card.grand === true ? 1.5 : 0.5)
      .strokeColor(card.grand === true ? COLOURS.accent : COLOURS.rule)
      .stroke();
    if (card.grand === true) {
      document.rect(left, top, width, CARD_HEIGHT).fill(COLOURS.panel);
    }

    document
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .fillColor(COLOURS.muted)
      .text(card.label, left + 8, top + 7);
    document
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(COLOURS.ink)
      .text(card.value, left + 8, top + 17);

    let offset = 34;
    if (card.sub !== undefined) {
      document
        .font('Helvetica')
        .fontSize(6.5)
        .fillColor(COLOURS.muted)
        .text(card.sub, left + 8, top + offset);
      offset += 9;
    }

    if (card.percent !== undefined) {
      const percent = Math.min(100, Math.max(0, card.percent));
      document.rect(left + 8, top + offset, width - 16, 3).fill(COLOURS.rule);
      document
        .rect(left + 8, top + offset, ((width - 16) * percent) / 100, 3)
        .fill(percent >= 100 ? COLOURS.danger : COLOURS.accent);
      offset += 8;
    }

    if (card.amount !== undefined) {
      document
        .font('Courier')
        .fontSize(9)
        .fillColor(COLOURS.ink)
        .text(card.amount, left + 8, top + offset);
    }
  });

  document.y = top + CARD_HEIGHT + 10;
}

   
                                      
  
                                                                                       
                       
   
export function dayBars(
  document: PDFKit.PDFDocument,
  days: readonly { readonly day: string; readonly height: number }[],
): void {
  const top = document.y;
  const height = 72;

  document
    .font('Helvetica-Bold')
    .fontSize(7)
    .fillColor(COLOURS.muted)
    .text('THE MONTH BY DAY', MARGIN, top);
  document.y = top + 12;

  const barsTop = document.y;
  const width = days.length === 0 ? 0 : CONTENT / days.length;

  days.forEach((day, index) => {
    const barHeight = Math.max(1, height * day.height);
    document
      .rect(
        MARGIN + index * width,
        barsTop + height - barHeight,
        Math.max(0.5, width - 1),
        barHeight,
      )
      .fill(COLOURS.accent);
  });

  document.y = barsTop + height + 4;
  document
    .font('Helvetica')
    .fontSize(6.5)
    .fillColor(COLOURS.muted)
    .text(days[0]?.day ?? '', MARGIN, document.y, { width: CONTENT / 2 });
  document.text(days[days.length - 1]?.day ?? '', MARGIN + CONTENT / 2, document.y, {
    width: CONTENT / 2,
    align: 'right',
  });
  document.y += 12;
}

   
                    
  
                                                                                       
                                                      
  
                                                                                      
                                                                                      
                                                                                        
         
   
export function linesTable(
  document: PDFKit.PDFDocument,
  columns: readonly { readonly label: string; readonly width: number; readonly right?: boolean }[],
  rows: readonly PdfRow[],
  bottom: number,
): void {
                                                                           
  if (document.y + HEADER_HEIGHT + TABLE_ROW_HEIGHT > bottom) {
    newPage(document);
  }

  drawHeader(document, columns, document.y);

  for (const row of rows) {
    if (document.y + TABLE_ROW_HEIGHT > bottom) {
      newPage(document);
      drawHeader(document, columns, document.y);
    }

    const top = document.y;
    row.cells.forEach((cell, index) => {
      const column = columns[index];
      if (column === undefined) {
        return;
      }
      document
        .font(row.right === true ? 'Courier' : 'Helvetica')
        .fontSize(7)
        .fillColor(COLOURS.ink)
        .text(cell, leftOf(columns, column), top, {
          width: column.width,
          align: column.right === true ? 'right' : 'left',
          ellipsis: true,
          lineBreak: false,
        });
    });

    document.y = top + TABLE_ROW_HEIGHT;
    rule(document, document.y - 3);
    document.y += 2;
  }
}

   
                         
  
                                                                                        
   
function drawHeader(
  document: PDFKit.PDFDocument,
  columns: readonly { readonly label: string; readonly width: number; readonly right?: boolean }[],
  top: number,
): void {
  columns.forEach((column) => {
    document
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .fillColor(COLOURS.muted)
      .text(column.label, leftOf(columns, column), top, {
        width: column.width,
        align: column.right === true ? 'right' : 'left',
        lineBreak: false,
      });
  });

  document.y = top + HEADER_HEIGHT;
  rule(document, document.y);
  document.y += 6;
}

   
                                       
  
                                                                                     
                                   
   
function newPage(document: PDFKit.PDFDocument): void {
  document.addPage();
  document.y = TOP_MARGIN + 54;
}

   
                                                          
  
                                                                                          
                                                                        
   
export function moneyBlock(
  document: PDFKit.PDFDocument,
  items: readonly { readonly label: string; readonly value: string }[],
  grand: { readonly label: string; readonly value: string },
): void {
  if (document.y + MONEY_BLOCK > PAGE_HEIGHT - BOTTOM_MARGIN) {
    newPage(document);
  }

  const width = 220;
  const left = MARGIN + CONTENT - width;
  let y = document.y + 8;

  const row = (label: string, value: string, isGrand = false): void => {
    document
      .font(isGrand ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(isGrand ? 11 : 8.5)
      .fillColor(isGrand ? COLOURS.ink : COLOURS.muted);
    document.text(label, left, y, { width: width / 2 });
    document
      .font('Courier')
      .fontSize(isGrand ? 11 : 8.5)
      .fillColor(COLOURS.ink)
      .text(value, left + width / 2, y, { width: width / 2, align: 'right' });
    y += isGrand ? 18 : 13;
  };

  for (const item of items) {
    row(item.label, item.value);
  }
  rule(document, y - 3);
  y += 4;
  row(grand.label, grand.value, true);

  document.y = y + 6;
}

   
                          
  
                                                                                        
                                                                                    
                   
   
export function pageFooters(
  document: PDFKit.PDFDocument,
  page: (
    number: number,
    pages: number,
  ) => { readonly left: string; readonly right: string; readonly note?: string },
): void {
  const range = document.bufferedPageRange();

  for (let index = range.start; index < range.start + range.count; index += 1) {
    document.switchToPage(index);
    const written = page(index - range.start + 1, range.count);

    document
      .font('Helvetica')
      .fontSize(7)
      .fillColor(COLOURS.muted)
      .text(written.left, MARGIN, FOOTER_Y, { width: CONTENT / 2 });
    document.text(written.right, MARGIN + CONTENT / 2, FOOTER_Y, {
      width: CONTENT / 2,
      align: 'right',
    });
    if (written.note !== undefined) {
      document.text(written.note, MARGIN, FOOTER_Y + 10, { width: CONTENT });
    }
  }
}

export function rule(document: PDFKit.PDFDocument, y: number): void {
  document
    .moveTo(MARGIN, y)
    .lineTo(MARGIN + CONTENT, y)
    .lineWidth(0.5)
    .strokeColor(COLOURS.rule)
    .stroke();
}

function leftOf(
  columns: readonly { readonly label: string; readonly width: number; readonly right?: boolean }[],
  column: { readonly label: string; readonly width: number; readonly right?: boolean },
): number {
  let left = MARGIN;
  for (const candidate of columns) {
    if (candidate === column) {
      return left;
    }
    left += candidate.width;
  }
  return left;
}

                                                                      
export const PAGE = { width: PAGE_WIDTH, height: PAGE_HEIGHT } as const;
