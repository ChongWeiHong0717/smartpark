-- AlterTable
ALTER TABLE `reservation` ADD COLUMN `overstayFlaggedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `SimulatedClock` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `offsetSeconds` INTEGER NOT NULL DEFAULT 0,
    `updatedById` INTEGER NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
