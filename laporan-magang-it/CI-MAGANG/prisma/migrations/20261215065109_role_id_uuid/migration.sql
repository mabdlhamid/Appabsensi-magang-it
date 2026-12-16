/*
  Warnings:

  - The primary key for the `roles` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `kode` on the `roles` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[nama]` on the table `roles` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE `users` DROP FOREIGN KEY `users_role_id_fkey`;

-- DropIndex
DROP INDEX `roles_kode_key` ON `roles`;

-- AlterTable
ALTER TABLE `roles` DROP PRIMARY KEY,
    DROP COLUMN `kode`,
    MODIFY `id` CHAR(36) NOT NULL,
    ADD PRIMARY KEY (`id`);

-- AlterTable
ALTER TABLE `users` MODIFY `role_id` CHAR(36) NOT NULL;

-- CreateTable
CREATE TABLE `monitoring` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `peserta_id` INTEGER NOT NULL,
    `ci_user_id` INTEGER NULL,
    `periode_mulai` DATE NOT NULL,
    `periode_selesai` DATE NULL,
    `catatan` TEXT NOT NULL,
    `status` ENUM('BERJALAN', 'PERLU_PERHATIAN', 'SELESAI') NOT NULL DEFAULT 'BERJALAN',
    `dibuat_pada` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `diperbarui_pada` DATETIME(3) NOT NULL,

    INDEX `monitoring_peserta_id_periode_mulai_idx`(`peserta_id`, `periode_mulai`),
    INDEX `monitoring_ci_user_id_idx`(`ci_user_id`),
    INDEX `monitoring_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `roles_nama_key` ON `roles`(`nama`);

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `monitoring` ADD CONSTRAINT `monitoring_peserta_id_fkey` FOREIGN KEY (`peserta_id`) REFERENCES `peserta`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `monitoring` ADD CONSTRAINT `monitoring_ci_user_id_fkey` FOREIGN KEY (`ci_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
