import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Clock } from '../clock';

   
                                     
  
                                                                                                 
                                                                                                 
                                                                                 
  
                                                                                           
                                                                                                
                                                                  
  
                                                                                                  
                                                                                           
                                                                            
   

                                 
export type SignatureFailureReason =
  'missing_header' | 'malformed_header' | 'out_of_tolerance' | 'signature_mismatch';

export type SignatureVerdict =
  | { readonly accepted: true }
  | { readonly accepted: false; readonly reason: SignatureFailureReason };

interface ParsedHeader {
  readonly timestamp: number;
  readonly signatures: readonly Buffer[];
}

                                                               
const TIMESTAMP = /^-?\d+$/;

                                                                   
const DIGEST = /^[0-9a-f]{64}$/i;

export class SignatureVerifier {
  constructor(
    private readonly secret: string,
    private readonly toleranceSeconds: number,
    private readonly clock: Clock,
  ) {}

     
                                                                     
    
                                                                                              
                                                                                         
     
  verify(header: string | undefined, rawBody: Buffer): SignatureVerdict {
    if (header === undefined) {
      return { accepted: false, reason: 'missing_header' };
    }

    const parsed = parseHeader(header);
    if (parsed === null) {
      return { accepted: false, reason: 'malformed_header' };
    }

    const distance = Math.abs(unixSeconds(this.clock.now()) - parsed.timestamp);
    if (distance > this.toleranceSeconds) {
      return { accepted: false, reason: 'out_of_tolerance' };
    }

    const expected = Buffer.from(
      createHmac('sha256', this.secret)
        .update(`${parsed.timestamp}.`)
        .update(rawBody)
        .digest('hex'),
      'hex',
    );

                                                                                              
                                                                                               
    let matched = false;
    for (const candidate of parsed.signatures) {
      const equal = timingSafeEqual(expected, candidate);
      matched = equal || matched;
    }

    return matched ? { accepted: true } : { accepted: false, reason: 'signature_mismatch' };
  }
}

   
                    
  
                                                                                               
                                                                                           
                                                           
   
function parseHeader(header: string): ParsedHeader | null {
  let timestamp: number | null = null;
  const signatures: Buffer[] = [];

  for (const pair of header.split(',')) {
    const separator = pair.indexOf('=');
    if (separator < 0) {
      return null;
    }

    const key = pair.slice(0, separator).trim();
    const value = pair.slice(separator + 1).trim();
    if (value === '') {
      return null;
    }

    if (key === 't') {
      if (timestamp !== null || !TIMESTAMP.test(value)) {
        return null;
      }
      timestamp = Number(value);
    } else if (key === 'v1') {
      if (!DIGEST.test(value)) {
        return null;
      }
      signatures.push(Buffer.from(value, 'hex'));
    } else {
      return null;
    }
  }

  if (timestamp === null || signatures.length === 0) {
    return null;
  }

  return { timestamp, signatures };
}

                                                    
function unixSeconds(moment: Date): number {
  return Math.floor(moment.getTime() / 1000);
}
