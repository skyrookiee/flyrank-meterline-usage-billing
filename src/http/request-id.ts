import { randomBytes } from 'node:crypto';

   
                          
  
                                                                                          
                                                                                          
                                                                                      
                             
  
                                                                                        
                                                                                          
                                     
   

export const REQUEST_ID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const REQUEST_ID_LENGTH = 26;
export const MAX_REQUEST_ID_LENGTH = 64;

const MILLISECOND_BYTES = 6;
const RANDOM_BYTES = 10;
const SAFE_IDENTIFIER = /^[0-9A-HJKMNP-TV-Z]+$/i;

                                                                      
export function generateRequestId(): string {
  return encodeTime(Date.now()) + encodeRandomness();
}

export function isSafeRequestId(value: string): boolean {
  return value.length <= MAX_REQUEST_ID_LENGTH && SAFE_IDENTIFIER.test(value);
}

   
                                                                                  
  
                                                                                          
                                                                         
   
export function acceptRequestId(value: string | undefined): string | undefined {
  if (value === undefined || !isSafeRequestId(value)) {
    return undefined;
  }
  return value.toUpperCase();
}

function encodeTime(milliseconds: number): string {
  const buffer = Buffer.alloc(MILLISECOND_BYTES);
  buffer.writeUIntBE(milliseconds, 0, MILLISECOND_BYTES);
  return encodeBase32(buffer);
}

function encodeRandomness(): string {
  return encodeBase32(randomBytes(RANDOM_BYTES));
}

function encodeBase32(bytes: Buffer): string {
  let accumulator = 0;
  let bits = 0;
  let output = '';

  for (const byte of bytes) {
    accumulator = ((accumulator << 8) | byte) & 0xfff;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += REQUEST_ID_ALPHABET[(accumulator >>> bits) & 0x1f];
    }
  }

  if (bits > 0) {
    output += REQUEST_ID_ALPHABET[(accumulator << (5 - bits)) & 0x1f];
  }

  return output;
}
