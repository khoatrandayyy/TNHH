import { Controller, Get } from '@nestjs/common';
import { UserRole, type KnowledgeMap, type NextTermRecommendations } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { RecommendationsService } from './recommendations.service';

@Controller('recommendations')
@Roles(UserRole.SV)
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  /** TM-02: khối "Chuẩn bị cho kỳ tới" trên trang chủ SV (BR-15). */
  @Get('next-term')
  nextTerm(@CurrentUser() user: AuthUser): Promise<NextTermRecommendations> {
    return this.recommendations.nextTerm(user.id);
  }

  /** TM-03: bản đồ kiến thức – môn, quan hệ tiên quyết và học liệu từng môn (BR-16). */
  @Get('knowledge-map')
  knowledgeMap(@CurrentUser() user: AuthUser): Promise<KnowledgeMap> {
    return this.recommendations.knowledgeMap(user.id);
  }
}
