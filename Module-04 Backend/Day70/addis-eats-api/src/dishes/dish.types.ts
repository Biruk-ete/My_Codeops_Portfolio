export interface Dish {
  readonly id: number;
  restaurantId: number;
  name: string;
  priceSantim: number;
  description?: string;
  imageKey?: string;
  thumbnailKey?: string;
}
