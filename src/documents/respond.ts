import { createHash } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';

   
                                              
  
                                                                                          
                                                                                         
                                                                      
  
                                                                                       
                                                                                         
   
export interface DocumentAnswer {
                              
  readonly body: string | Buffer;
  readonly contentType: string;
                                                                       
  readonly fileName?: string | undefined;
}

   
                             
  
                                                                                      
                                                                                      
                                                  
   
export function answerWithDocument(
  request: Request,
  response: Response,
  answer: DocumentAnswer,
): void {
  const bytes = typeof answer.body === 'string' ? Buffer.from(answer.body, 'utf8') : answer.body;
  const digest = createHash('sha256').update(bytes).digest('hex');

  if (request.headers['if-none-match'] === `"${digest}"`) {
    response.status(HttpStatus.NOT_MODIFIED).end();
    return;
  }

  response
    .status(HttpStatus.OK)
    .type(answer.contentType)
    .setHeader('ETag', `"${digest}"`)
    .setHeader('Cache-Control', 'private, no-store');

  if (answer.fileName !== undefined) {
    response.setHeader('Content-Disposition', `attachment; filename="${answer.fileName}"`);
  }

  response.send(bytes);
}
