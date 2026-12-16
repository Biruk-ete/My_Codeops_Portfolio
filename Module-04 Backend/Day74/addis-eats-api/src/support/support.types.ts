import type { TriageResultDto } from '../common/ai/dto/triage-result.dto';

export type SupportClassificationStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

export interface SupportMessage {
  id: string;
  customerId: string;
  message: string;
  status: SupportClassificationStatus;
  classification?: TriageResultDto;
  createdAt: Date;
  classifiedAt?: Date;
}
