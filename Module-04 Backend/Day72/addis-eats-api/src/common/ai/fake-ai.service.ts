import { Injectable } from '@nestjs/common';

import type {
  AiService,
  CompletionInput,
  CompletionResult,
  DishDescriptionInput,
  DishDescriptionMetadata,
} from './ai.types';

const PROMPT_VERSION = 'dish-description-v1';

@Injectable()
export class FakeAiService implements AiService {
  async complete(input: CompletionInput): Promise<CompletionResult> {
    const message = input.user.toLowerCase().trim();

    let category = 'OTHER';
    let urgency = 'LOW';

    const deliveryKeywords = [
      'late',
      'delayed',
      'not delivered',
      'never arrived',
      'did not arrive',
      'missing order',
      'missing delivery',
      'delivery failed',
      'where is my order',
      'where is my food',
      'ዘግይቷል',
      'አልደረሰም',
      'አልመጣም',
    ];

    const foodQualityKeywords = [
      'cold food',
      'food is cold',
      'was cold',
      'spoiled',
      'bad food',
      'food quality',
      'tastes bad',
      'undercooked',
      'overcooked',
      'ቀዝቃዛ',
      'ተበላሽቷል',
    ];

    const paymentKeywords = [
      'payment',
      'charged',
      'charged twice',
      'double charge',
      'refund',
      'money was taken',
      'money deducted',
      'money was deducted',
      'telebirr',
      'የከፈልኩት',
      'ተቆረጠ',
      'ገንዘብ',
    ];

    const accountKeywords = [
      'login',
      'log in',
      'sign in',
      'password',
      'account',
      'phone number',
      'change my phone',
      'reset password',
      'መለያ',
      'መግባት',
      'የይለፍ ቃል',
    ];

    if (deliveryKeywords.some((keyword) => message.includes(keyword))) {
      category = 'DELIVERY_FAILURE';
      urgency = 'HIGH';
    } else if (
      foodQualityKeywords.some((keyword) => message.includes(keyword))
    ) {
      category = 'FOOD_QUALITY';
    } else if (paymentKeywords.some((keyword) => message.includes(keyword))) {
      category = 'PAYMENT';
    } else if (accountKeywords.some((keyword) => message.includes(keyword))) {
      category = 'ACCOUNT';
    }

    return {
      text: JSON.stringify({ category, urgency }),
      promptTokens: 0,
      completionTokens: 0,
    };
  }

  async *streamDescription(dish: DishDescriptionInput): AsyncGenerator<string> {
    const description = `${dish.name} is a delicious dish prepared to bring satisfying flavors to your meal.`;

    const words = description.split(' ');

    for (let index = 0; index < words.length; index++) {
      const piece = index === 0 ? words[index] : ` ${words[index]}`;

      yield piece;
    }
  }

  getDishDescriptionMetadata(): DishDescriptionMetadata {
    return {
      model: 'fake',
      promptVersion: PROMPT_VERSION,
    };
  }
}
