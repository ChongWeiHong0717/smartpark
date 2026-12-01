-- CreateTable
CREATE TABLE `Compensation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `userId` INTEGER NOT NULL,
    `hours` INTEGER NOT NULL,
    `hourlyRateSen` INTEGER NOT NULL,
    `amountSen` INTEGER NOT NULL,
    `status` ENUM('pending', 'approved', 'declined') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL,
    `decidedAt` DATETIME(3) NULL,
    `decidedById` INTEGER NULL,
    `declineReason` VARCHAR(255) NULL,
    `creditEntryId` INTEGER NULL,

    UNIQUE INDEX `Compensation_reportId_key`(`reportId`),
    UNIQUE INDEX `Compensation_creditEntryId_key`(`creditEntryId`),
    INDEX `Compensation_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Compensation` ADD CONSTRAINT `Compensation_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `ViolationReport`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Compensation` ADD CONSTRAINT `Compensation_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
