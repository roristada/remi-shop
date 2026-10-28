-- Admin-made product rows on the home page (e.g. Halloween picks). Additive only.

-- CreateTable
CREATE TABLE "home_sections" (
    "id" UUID NOT NULL,
    "title_th" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "subtitle_th" TEXT,
    "subtitle_en" TEXT,
    "start_at" TIMESTAMPTZ(6),
    "end_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "home_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "home_section_items" (
    "section_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "home_section_items_pkey" PRIMARY KEY ("section_id","product_id")
);

-- CreateIndex
CREATE INDEX "home_sections_is_active_sort_order_idx" ON "home_sections"("is_active", "sort_order");

-- CreateIndex
CREATE INDEX "home_section_items_product_id_idx" ON "home_section_items"("product_id");

-- AddForeignKey
ALTER TABLE "home_section_items" ADD CONSTRAINT "home_section_items_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "home_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "home_section_items" ADD CONSTRAINT "home_section_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "home_sections" ADD CONSTRAINT "home_sections_window_check" CHECK ("end_at" IS NULL OR "start_at" IS NULL OR "end_at" > "start_at");

-- Server-only tables (Prisma via the service connection); no client policies.
ALTER TABLE "home_sections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "home_section_items" ENABLE ROW LEVEL SECURITY;
