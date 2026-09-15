import { inflateSync } from 'node:zlib';

   
                                   
  
                                                                                        
                                                                                     
                                                                                     
                                                                 
  
                                                                                        
   

                       
export interface PageText {
                                              
  readonly number: number;
  readonly text: string;
}

export function pagesOf(bytes: Buffer): readonly PageText[] {
  const raw = bytes.toString('latin1');
  const streams = streamsOf(raw);

  return streams.map((stream, index) => ({
    number: index + 1,
    text: textOf(stream),
  }));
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

   
                           
  
                                                                                        
                                                                                         
                                                                                          
                                                                        
   
function textOf(stream: string): string {
  const runs: string[] = [];
  const pattern = /\[((?:[^\][\\]|\\.)*)\]\s*TJ|\(((?:[^()\\]|\\.)*)\)\s*Tj/g;
  let match = pattern.exec(stream);

  while (match !== null) {
    if (match[1] !== undefined) {
      runs.push(runsOf(match[1]));
    } else if (match[2] !== undefined) {
      runs.push(unescaped(match[2]));
    }
    match = pattern.exec(stream);
  }

  return runs.join(' ').replace(/\s+/g, ' ').trim();
}

function runsOf(array: string): string {
  const runs: string[] = [];
  const pattern = /<([0-9a-fA-F]*)>|\(((?:[^()\\]|\\.)*)\)/g;
  let match = pattern.exec(array);

  while (match !== null) {
    if (match[1] !== undefined) {
      runs.push(Buffer.from(match[1], 'hex').toString('latin1'));
    } else if (match[2] !== undefined) {
      runs.push(unescaped(match[2]));
    }
    match = pattern.exec(array);
  }

  return runs.join('');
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
