import { Module } from '@nestjs/common';
import { ShipmentsModule } from '../shipments/shipments.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { BranchReportsController } from './reports/branch-reports.controller';
import { ReportsService } from './reports/reports.service';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';

@Module({
  imports: [ShipmentsModule],
  controllers: [AdminController, StaffController, BranchReportsController],
  providers: [AdminService, ReportsService, StaffService],
})
export class AdminModule {}
