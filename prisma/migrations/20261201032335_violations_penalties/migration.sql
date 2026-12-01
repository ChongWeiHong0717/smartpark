-- AlterTable
ALTER TABLE `creditentry` MODIFY `kind` ENUM('topup', 'booking_charge', 'cancellation_refund', 'overstay_charge', 'compensation', 'compensation_expiry') NOT NULL;

-- AlterTable
ALTER TABLE `reservation` MODIFY `settledVia` ENUM('gate_card', 'office', 'online_card') NULL;

-- CreateTable
CREATE TABLE `ViolationReport` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reservationId` INTEGER NOT NULL,
    `reporterId` INTEGER NOT NULL,
    `slotId` INTEGER NULL,
    `slotLabel` VARCHAR(10) NOT NULL,
    `slotBlockedUntil` DATETIME(3) NOT NULL,
    `outcome` ENUM('moved', 'cancelled') NOT NULL,
    `movedToSlotLabel` VARCHAR(10) NULL,
    `description` VARCHAR(500) NOT NULL,
    `status` ENUM('submitted', 'under_review', 'approved', 'rejected') NOT NULL,
    `submittedAt` DATETIME(3) NOT NULL,
    `reviewerId` INTEGER NULL,
    `reviewStartedAt` DATETIME(3) NULL,
    `decidedAt` DATETIME(3) NULL,
    `offenderPlate` VARCHAR(10) NULL,
    `vehicleOnSite` BOOLEAN NULL,
    `photosClear` BOOLEAN NULL,
    `decisionReason` VARCHAR(255) NULL,
    `investigationNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ViolationReport_reservationId_key`(`reservationId`),
    INDEX `ViolationReport_status_submittedAt_idx`(`status`, `submittedAt`),
    INDEX `ViolationReport_slotId_status_idx`(`slotId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ViolationPhoto` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `fileName` VARCHAR(80) NOT NULL,
    `mimeType` VARCHAR(20) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ViolationPhoto_fileName_key`(`fileName`),
    INDEX `ViolationPhoto_reportId_idx`(`reportId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Penalty` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `plateNumber` VARCHAR(10) NOT NULL,
    `userId` INTEGER NULL,
    `reason` ENUM('overstay', 'wrong_slot') NOT NULL,
    `amountSen` INTEGER NOT NULL,
    `reservationId` INTEGER NULL,
    `violationReportId` INTEGER NULL,
    `issuedAt` DATETIME(3) NOT NULL,
    `settledAt` DATETIME(3) NULL,
    `settledVia` ENUM('gate_card', 'office', 'online_card') NULL,
    `settledById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Penalty_violationReportId_key`(`violationReportId`),
    INDEX `Penalty_userId_settledAt_idx`(`userId`, `settledAt`),
    UNIQUE INDEX `Penalty_reservationId_reason_key`(`reservationId`, `reason`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ViolationReport` ADD CONSTRAINT `ViolationReport_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `Reservation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ViolationReport` ADD CONSTRAINT `ViolationReport_reporterId_fkey` FOREIGN KEY (`reporterId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ViolationReport` ADD CONSTRAINT `ViolationReport_slotId_fkey` FOREIGN KEY (`slotId`) REFERENCES `Slot`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ViolationReport` ADD CONSTRAINT `ViolationReport_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ViolationPhoto` ADD CONSTRAINT `ViolationPhoto_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `ViolationReport`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Penalty` ADD CONSTRAINT `Penalty_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Penalty` ADD CONSTRAINT `Penalty_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `Reservation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Penalty` ADD CONSTRAINT `Penalty_violationReportId_fkey` FOREIGN KEY (`violationReportId`) REFERENCES `ViolationReport`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
