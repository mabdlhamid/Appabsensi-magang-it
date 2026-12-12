-- AlterTable
ALTER TABLE `kehadiran` ADD COLUMN `catatan_penolakan` TEXT NULL,
    ADD COLUMN `disetujui_oleh` INTEGER NULL,
    ADD COLUMN `disetujui_pada` DATETIME(3) NULL,
    MODIFY `status_persetujuan` ENUM('MENUNGGU', 'DISETUJUI', 'DITOLAK') NULL;

-- AddForeignKey
ALTER TABLE `kehadiran` ADD CONSTRAINT `kehadiran_disetujui_oleh_fkey` FOREIGN KEY (`disetujui_oleh`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
