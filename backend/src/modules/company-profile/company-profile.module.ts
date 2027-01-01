import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CompanyProfileController } from './company-profile.controller';
import { CompanyProfileService } from './company-profile.service';
import { CompanyProfile } from './entities/company-profile.entity';
import { CompanyProfileRevision } from './entities/company-profile-revision.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([CompanyProfile, CompanyProfileRevision]),
  ],
  controllers: [CompanyProfileController],
  providers: [CompanyProfileService],
})
export class CompanyProfileModule {}
