import { inflateSync } from 'node:zlib';

   
                                   
  
                                                                                        
                                                                                     
                                                                                     
                                                                 
  
                                                                                        
   

                       
export interface PageText {
                                              
  readonly number: number;
  readonly text: string;
  readonly runs: readonly PageRun[];
  readonly shapes: readonly PageShape[];
}

   
                                                   
  
                                                                                        
                      
   
export interface PageShape {
                                        
  readonly x: number;
                               
  readonly y: number;
                             
  readonly width: number;
                             
  readonly height: number;
}

   
                                                  
  
                                                                                        
                      
   
export interface PageRun {
  readonly text: string;
                                        
  readonly x: number;
                               
  readonly y: number;
}

export function pagesOf(bytes: Buffer): readonly PageText[] {
  const raw = bytes.toString('latin1');
  const streams = streamsOf(raw);

  return streams.map((stream, index) => {
    const runs = runsOf(stream);
    return {
      number: index + 1,
      text: runs
        .map((run) => run.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
      runs,
      shapes: shapesOf(stream),
    };
  });
}

   
                                 
  
                                                                                       
                                                                                    
                                                                 
   
function shapesOf(stream: string): readonly PageShape[] {
  const shapes: PageShape[] = [];
  const pattern = /([0-9.]+) ([0-9.]+) ([0-9.]+) ([0-9.]+) re/g;
  let match = pattern.exec(stream);

  while (match !== null) {
    shapes.push({
      x: Number(match[1]),
      y: Number(match[2]),
      width: Number(match[3]),
      height: Number(match[4]),
    });
    match = pattern.exec(stream);
  }

  return shapes;
}

   
                                                            
  
                                                                                      
                                                                  
   
function runsOf(stream: string): readonly PageRun[] {
  const runs: PageRun[] = [];
  const pattern = /1 0 0 1 ([0-9.]+) ([0-9.]+) Tm\s*\/F\d+ [0-9.]+ Tf\s*(\[[^\]]*\])\s*TJ/g;
  let match = pattern.exec(stream);

  while (match !== null) {
    runs.push({
      text: wordsOf(match[3] ?? ''),
      x: Number(match[1]),
      y: Number(match[2]),
    });
    match = pattern.exec(stream);
  }

  return runs;
}

   
                                                                     
  
                                                                                   
                                                
   
function streamsOf(raw: string): readonly string[] {
  const found: string[] = [];
  const pattern = /stream\r?\n/g;
  let match = pattern.exec(raw);

  while (match !== null) {
    const start = match.index + match[0].length;
    const end = raw.indexOf('endstream', start);
    if (end === -1) {
      break;
    }

    const body = Buffer.from(raw.slice(start, end), 'latin1');
    found.push(inflated(body));
    pattern.exec(raw);
    match = pattern.exec(raw);
  }

  return found;
}

                                                              
function inflated(body: Buffer): string {
  try {
    return inflateSync(body).toString('latin1');
  } catch {
    return body.toString('latin1');
  }
}

   
                                  
  
                                                                                        
                                                                                       
                    
   
function wordsOf(array: string): string {
  const words: string[] = [];
  const pattern = /<([0-9a-fA-F]*)>|\(((?:[^()\\]|\\.)*)\)/g;
  let match = pattern.exec(array);

  while (match !== null) {
    if (match[1] !== undefined) {
      words.push(Buffer.from(match[1], 'hex').toString('latin1'));
    } else if (match[2] !== undefined) {
      words.push(unescaped(match[2]));
    }
    match = pattern.exec(array);
  }

  return words.join('');
}

function unescaped(value: string): string {
  return value
    .replace(/\\([nrtbf()\\])/g, (_, character: string) => {
      switch (character) {
        case 'n':
          return '\n';
        case 'r':
          return '\r';
        case 't':
          return '\t';
        case 'b':
          return '\b';
        case 'f':
          return '\f';
        default:
          return character;
      }
    })
    .replace(/\\([0-7]{1,3})/g, (_, octal: string) => String.fromCharCode(parseInt(octal, 8)));
}
