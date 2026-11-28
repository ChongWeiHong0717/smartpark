-- AlterTable
ALTER TABLE `Carpark` DROP COLUMN `overviewH`,
    DROP COLUMN `overviewW`,
    DROP COLUMN `overviewX`,
    DROP COLUMN `overviewY`;

-- DropTable
DROP TABLE `OverviewMap`;

-- DropTable
DROP TABLE `OverviewRoad`;
