import { createClient } from "@/lib/supabase/client";
import type { SignedUpload } from "@/lib/storage/product-storage";

/**
 * Browser side of `createSignedUpload`: sends the file's bytes to the issued target. The server
 * still has to verify and record the object afterwards. Returns whether the upload succeeded;
 * `onError` receives a short reason (HTTP status or storage message) for diagnostics.
 * `onProgress` (0–1) is reported for presigned PUTs (R2) only.
 */
export async function putSignedUpload(
  upload: SignedUpload,
  file: Blob,
  contentType: string,
  onError?: (reason: string) => void,
  onProgress?: (fraction: number) => void,
): Promise<boolean> {
  if ("url" in upload && onProgress) {
    return putWithProgress(upload.url, { "content-type": contentType, ...upload.headers }, file, onError, onProgress);
  }
  if ("url" in upload) {
    // Presigned PUT (preview images on R2): send exactly the headers it was signed with.
    const res = await fetch(upload.url, {
      method: "PUT",
      // The server's headers (incl. the content type it chose) win over the browser's guess.
      headers: { "content-type": contentType, ...upload.headers },
      body: file,
    }).catch((e: unknown) => {
      onError?.(`network: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    });
    if (res && !res.ok) onError?.(`http ${res.status}`);
    return res?.ok ?? false;
  }
  const { error } = await createClient()
    .storage.from(upload.bucket)
    .uploadToSignedUrl(upload.path, upload.token, file, { contentType });
  if (error) onError?.(`storage: ${error.message}`);
  return !error;
}

/** Presigned PUT through XHR, which (unlike fetch) reports upload progress for large files. */
function putWithProgress(
  url: string,
  headers: Record<string, string>,
  file: Blob,
  onError: ((reason: string) => void) | undefined,
  onProgress: (fraction: number) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      const ok = xhr.status >= 200 && xhr.status < 300;
      if (!ok) onError?.(`http ${xhr.status}`);
      resolve(ok);
    };
    xhr.onerror = () => {
      onError?.("network: upload failed");
      resolve(false);
    };
    xhr.onabort = () => {
      onError?.("network: upload aborted");
      resolve(false);
    };
    xhr.send(file);
  });
}
