-- CreateTable
CREATE TABLE `Setting` (
    `key` VARCHAR(40) NOT NULL,
    `value` INTEGER NOT NULL,
    `updatedById` INTEGER NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Reservation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `carparkId` INTEGER NOT NULL,
    `slotId` INTEGER NULL,
    `slotLabel` VARCHAR(10) NOT NULL,
    `vehicleId` INTEGER NULL,
    `plateNumber` VARCHAR(10) NOT NULL,
    `startAt` DATETIME(3) NOT NULL,
    `endAt` DATETIME(3) NOT NULL,
    `status` ENUM('booked', 'checked_in', 'completed', 'cancelled', 'no_show') NOT NULL,
    `hourlyRateSen` INTEGER NOT NULL,
    `feeSen` INTEGER NOT NULL,
    `checkedInAt` DATETIME(3) NULL,
    `checkedOutAt` DATETIME(3) NULL,
    `overstayFeeSen` INTEGER NOT NULL DEFAULT 0,
    `overstayFromCreditsSen` INTEGER NOT NULL DEFAULT 0,
    `outstandingSen` INTEGER NOT NULL DEFAULT 0,
    `outstandingSettledAt` DATETIME(3) NULL,
    `settledVia` ENUM('gate_card', 'office') NULL,
    `settledById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Reservation_slotId_status_startAt_idx`(`slotId`, `status`, `startAt`),
    INDEX `Reservation_userId_startAt_idx`(`userId`, `startAt`),
    INDEX `Reservation_status_endAt_idx`(`status`, `endAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReservationEvent` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reservationId` INTEGER NOT NULL,
    `fromStatus` ENUM('booked', 'checked_in', 'completed', 'cancelled', 'no_show') NULL,
    `toStatus` ENUM('booked', 'checked_in', 'completed', 'cancelled', 'no_show') NOT NULL,
    `actorId` INTEGER NULL,
    `note` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ReservationEvent_reservationId_idx`(`reservationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CreditEntry` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `amountSen` INTEGER NOT NULL,
    `kind` ENUM('topup', 'booking_charge', 'cancellation_refund', 'overstay_charge') NOT NULL,
    `reservationId` INTEGER NULL,
    `expiresAt` DATETIME(3) NULL,
    `createdById` INTEGER NULL,
    `note` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CreditEntry_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Reservation` ADD CONSTRAINT `Reservation_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Reservation` ADD CONSTRAINT `Reservation_carparkId_fkey` FOREIGN KEY (`carparkId`) REFERENCES `Carpark`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Reservation` ADD CONSTRAINT `Reservation_slotId_fkey` FOREIGN KEY (`slotId`) REFERENCES `Slot`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Reservation` ADD CONSTRAINT `Reservation_vehicleId_fkey` FOREIGN KEY (`vehicleId`) REFERENCES `Vehicle`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReservationEvent` ADD CONSTRAINT `ReservationEvent_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `Reservation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditEntry` ADD CONSTRAINT `CreditEntry_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditEntry` ADD CONSTRAINT `CreditEntry_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `Reservation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
