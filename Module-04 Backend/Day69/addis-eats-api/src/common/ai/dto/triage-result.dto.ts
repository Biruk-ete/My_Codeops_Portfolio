import { IsIn } from 'class-validator';

export const TRIAGE_CATEGORIES = [
  'DELIVERY_FAILURE',
  'FOOD_QUALITY',
  'PAYMENT',
  'ACCOUNT',
  'OTHER',
] as const;

export class TriageResultDto {
  @IsIn(TRIAGE_CATEGORIES)
  category!: (typeof TRIAGE_CATEGORIES)[number];

  @IsIn(['LOW', 'HIGH'])
  urgency!: 'LOW' | 'HIGH';
}
