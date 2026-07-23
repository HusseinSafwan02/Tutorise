import type { FastifyRequest } from 'fastify';
import { AppError } from './errors.js';

export type UploadedFile = { buffer: Buffer; filename: string; mimetype: string };

/**
 * Read a multipart/form-data request into its text fields and a single file.
 * The file is fully buffered (uploads are small PDFs). Throws 413 if the file
 * exceeds the configured limit, or 400 if no file was provided.
 */
export async function readMultipart(
  request: FastifyRequest,
): Promise<{ fields: Record<string, string>; file: UploadedFile }> {
  const fields: Record<string, string> = {};
  let file: UploadedFile | undefined;

  for await (const part of request.parts()) {
    if (part.type === 'file') {
      const buffer = await part.toBuffer();
      if (part.file.truncated) {
        throw new AppError(413, 'File exceeds the 5MB limit');
      }
      file = { buffer, filename: part.filename, mimetype: part.mimetype };
    } else {
      fields[part.fieldname] = String(part.value);
    }
  }

  if (!file) {
    throw new AppError(400, 'A PDF file is required');
  }
  return { fields, file };
}
