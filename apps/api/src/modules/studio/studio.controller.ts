import { Controller } from '@nestjs/common'

/** Phase 1 does not expose video production endpoints. */
@Controller('productions')
export class StudioController {}
