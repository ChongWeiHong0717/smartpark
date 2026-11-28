-- CreateTable
CREATE TABLE `OverviewMap` (
    `id` INTEGER NOT NULL,
    `width` INTEGER NOT NULL DEFAULT 24,
    `height` INTEGER NOT NULL DEFAULT 16,
    `version` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OverviewRoad` (
    `x` INTEGER NOT NULL,
    `y` INTEGER NOT NULL,

    PRIMARY KEY (`x`, `y`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Carpark` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(60) NOT NULL,
    `overviewX` INTEGER NOT NULL,
    `overviewY` INTEGER NOT NULL,
    `overviewW` INTEGER NOT NULL,
    `overviewH` INTEGER NOT NULL,
    `gridWidth` INTEGER NOT NULL DEFAULT 20,
    `gridHeight` INTEGER NOT NULL DEFAULT 12,
    `hourlyRateSen` INTEGER NOT NULL,
    `layoutVersion` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Carpark_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LayoutCell` (
    `carparkId` INTEGER NOT NULL,
    `x` INTEGER NOT NULL,
    `y` INTEGER NOT NULL,
    `kind` ENUM('road', 'oneway', 'obstacle', 'entrance', 'exit') NOT NULL,
    `direction` ENUM('N', 'E', 'S', 'W') NULL,

    PRIMARY KEY (`carparkId`, `x`, `y`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Slot` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `carparkId` INTEGER NOT NULL,
    `label` VARCHAR(10) NOT NULL,
    `x` INTEGER NOT NULL,
    `y` INTEGER NOT NULL,
    `facing` ENUM('N', 'E', 'S', 'W') NOT NULL,
    `isBuffer` BOOLEAN NOT NULL DEFAULT false,
    `isUnavailable` BOOLEAN NOT NULL DEFAULT false,
    `routeDistance` INTEGER NULL,

    UNIQUE INDEX `Slot_carparkId_x_y_key`(`carparkId`, `x`, `y`),
    UNIQUE INDEX `Slot_carparkId_label_key`(`carparkId`, `label`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NavNode` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `carparkId` INTEGER NOT NULL,
    `x` INTEGER NOT NULL,
    `y` INTEGER NOT NULL,
    `kind` ENUM('road', 'entrance', 'exit', 'slot') NOT NULL,
    `slotId` INTEGER NULL,

    UNIQUE INDEX `NavNode_carparkId_x_y_key`(`carparkId`, `x`, `y`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NavEdge` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `carparkId` INTEGER NOT NULL,
    `fromId` INTEGER NOT NULL,
    `toId` INTEGER NOT NULL,
    `weight` INTEGER NOT NULL,

    UNIQUE INDEX `NavEdge_fromId_toId_key`(`fromId`, `toId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `LayoutCell` ADD CONSTRAINT `LayoutCell_carparkId_fkey` FOREIGN KEY (`carparkId`) REFERENCES `Carpark`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Slot` ADD CONSTRAINT `Slot_carparkId_fkey` FOREIGN KEY (`carparkId`) REFERENCES `Carpark`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NavNode` ADD CONSTRAINT `NavNode_carparkId_fkey` FOREIGN KEY (`carparkId`) REFERENCES `Carpark`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NavNode` ADD CONSTRAINT `NavNode_slotId_fkey` FOREIGN KEY (`slotId`) REFERENCES `Slot`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NavEdge` ADD CONSTRAINT `NavEdge_carparkId_fkey` FOREIGN KEY (`carparkId`) REFERENCES `Carpark`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NavEdge` ADD CONSTRAINT `NavEdge_fromId_fkey` FOREIGN KEY (`fromId`) REFERENCES `NavNode`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NavEdge` ADD CONSTRAINT `NavEdge_toId_fkey` FOREIGN KEY (`toId`) REFERENCES `NavNode`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
