-- Product files may be up to 2 GB (2,000,000,000 bytes), below the int4 maximum of file_size.
-- Only widens the CHECK; existing rows (all <= 50 MB) still pass.
ALTER TABLE "product_version_files" DROP CONSTRAINT "product_version_files_size";
ALTER TABLE "product_version_files" ADD CONSTRAINT "product_version_files_size" CHECK ("file_size" > 0 AND "file_size" <= 2000000000);
