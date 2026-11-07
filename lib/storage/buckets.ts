export const BUCKETS = {
  productPreviews: "product-previews", // public
  digitalFiles: "digital-files", // private
  paymentSlips: "payment-slips", // private
  avatars: "avatars", // private
  licenseArtworks: "license-artworks", // private
} as const;

export type BucketName = (typeof BUCKETS)[keyof typeof BUCKETS];

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB: customer uploads (slips, artwork) and QR
export const MAX_PRODUCT_FILE_SIZE = 50 * 1024 * 1024; // 50 MB: admin product and option images
/**
 * 2 GB (decimal): admin digital files. Stays below the int4 `product_version_files.file_size`
 * maximum (2,147,483,647) and its CHECK constraint. Only reachable with digital files on R2
 * (single PUT up to 5 GB); the Supabase `digital-files` bucket still caps at 50 MB.
 */
export const MAX_DIGITAL_FILE_SIZE = 2_000_000_000;

/** Per-file size cap for uploads into `bucket`. Keep in sync with supabase/sql/001_storage_buckets.sql. */
export function maxUploadSize(bucket: BucketName): number {
  if (bucket === BUCKETS.digitalFiles) return MAX_DIGITAL_FILE_SIZE;
  return bucket === BUCKETS.productPreviews ? MAX_PRODUCT_FILE_SIZE : MAX_FILE_SIZE;
}
export const SIGNED_URL_TTL_SECONDS = 5 * 60;
