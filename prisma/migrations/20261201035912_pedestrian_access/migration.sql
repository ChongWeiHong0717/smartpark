-- AlterTable
ALTER TABLE `layoutcell` MODIFY `kind` ENUM('road', 'oneway', 'obstacle', 'entrance', 'exit', 'mall_entrance', 'lift', 'escalator') NOT NULL;
