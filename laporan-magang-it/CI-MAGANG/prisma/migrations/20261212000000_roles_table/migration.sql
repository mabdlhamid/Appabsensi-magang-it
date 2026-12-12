CREATE TABLE `roles` (
    `id` INTEGER NOT NULL,
    `kode` VARCHAR(30) NOT NULL,
    `nama` VARCHAR(100) NOT NULL,
    UNIQUE INDEX `roles_kode_key`(`kode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `roles` (`id`, `kode`, `nama`) VALUES
    (1, 'ADMIN', 'Admin'),
    (2, 'MENTOR_CI', 'Mentor CI'),
    (3, 'PESERTA', 'Peserta');

ALTER TABLE `users` ADD COLUMN `role_id` INTEGER NOT NULL DEFAULT 3;
UPDATE `users` SET `role_id` = CASE `role`
    WHEN 'ADMIN' THEN 1
    WHEN 'CI' THEN 2
    WHEN 'PESERTA' THEN 3
    ELSE 3
END;
ALTER TABLE `users` DROP COLUMN `role`;
ALTER TABLE `users` ADD INDEX `users_role_id_idx`(`role_id`);
ALTER TABLE `users` ADD CONSTRAINT `users_role_id_fkey`
    FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
