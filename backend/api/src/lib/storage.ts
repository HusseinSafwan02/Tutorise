import { createClient } from '@supabase/supabase-js';
import { env, MAX_PDF_BYTES } from '../config/env.js';
import { AppError } from './errors.js';

// Service-role client: full access, server-side only. The API is the sole
// gatekeeper — it authorizes every request before touching storage.
const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const bucket = () => supabase.storage.from(env.SUPABASE_BUCKET);

/**
 * Validate that a buffer is a PDF within the size limit. Checks the %PDF-
 * magic bytes rather than trusting the filename or client content-type.
 */
export function assertPdf(buffer: Buffer): void {
  if (buffer.length === 0) {
    throw new AppError(400, 'Uploaded file is empty');
  }
  if (buffer.length > MAX_PDF_BYTES) {
    throw new AppError(413, 'File exceeds the 5MB limit');
  }
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    throw new AppError(400, 'Only PDF files are allowed');
  }
}

/** Upload a PDF buffer to the given key. Fails if the object already exists. */
export async function uploadPdf(key: string, buffer: Buffer): Promise<void> {
  const { error } = await bucket().upload(key, buffer, {
    contentType: 'application/pdf',
    upsert: false,
  });
  if (error) {
    throw new AppError(502, `Failed to store file: ${error.message}`);
  }
}

/** Create a short-lived signed download URL for a stored object. */
export async function getSignedUrl(key: string, expiresInSeconds = 60): Promise<string> {
  const { data, error } = await bucket().createSignedUrl(key, expiresInSeconds);
  if (error || !data) {
    throw new AppError(502, `Failed to create download link: ${error?.message ?? 'unknown'}`);
  }
  return data.signedUrl;
}

/** Best-effort delete (used to roll back an upload when the DB write fails). */
export async function deleteObject(key: string): Promise<void> {
  await bucket().remove([key]);
}
