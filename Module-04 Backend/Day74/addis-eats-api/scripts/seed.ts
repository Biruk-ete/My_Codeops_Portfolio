
import * as argon2 from 'argon2';

import { InMemoryUserRepository } from '../src/users/user.repository';
import { createSeedUsers } from '../src/users/seed-users';
import { USER_ROLES } from '../src/users/user.types';

import { InMemoryRestaurantRepository } from '../src/restaurants/restaurant.repository';
import { SEED } from '../src/restaurants/seed-restaurants';

import { InMemoryDishRepository } from '../src/dishes/dish.repository';
import { SEED_DISHES } from '../src/dishes/seed-dishes';

import { InMemoryOrderRepository } from '../src/orders/order.repository';
import { seedOrders } from '../src/orders/seed-orders';
import { ORDER_STATUSES } from '../src/orders/order.types';

function assertUniqueIds<T>(
  records: T[],
  getId: (record: T) => string | number,
  label: string,
): void {
  const ids = records.map(getId);

  if (new Set(ids).size !== ids.length) {
    throw new Error(`${label} contains duplicate IDs.`);
  }
}

async function seed(): Promise<void> {
  console.log('Starting Addis Eats seed process...');

  const users = await createSeedUsers();

  const userRepository = new InMemoryUserRepository();

  for (const user of users) {
    userRepository.create(user);
  }

  const restaurantRepository = new InMemoryRestaurantRepository();

  for (const restaurant of SEED) {
    restaurantRepository.save(restaurant);
  }

  const dishRepository = new InMemoryDishRepository();

  for (const dish of SEED_DISHES) {
    dishRepository.save(dish);
  }

  const orderRepository = new InMemoryOrderRepository();

  for (const order of seedOrders) {
    orderRepository.create(order);
  }

  const seededUsers = users;
  const seededRestaurants = restaurantRepository.all();
  const seededDishes = dishRepository.all();
  const seededOrders = orderRepository.all();

  assertUniqueIds(seededUsers, (user) => user.id, 'Users');
  assertUniqueIds(seededRestaurants, (restaurant) => restaurant.id, 'Restaurants');
  assertUniqueIds(seededDishes, (dish) => dish.id, 'Dishes');
  assertUniqueIds(seededOrders, (order) => order.id, 'Orders');

  const customerCount = seededUsers.filter((user) =>
    user.roles.includes('customer'),
  ).length;

  if (customerCount < 2) {
    throw new Error('At least two customer accounts are required.');
  }

  for (const role of USER_ROLES) {
    if (!seededUsers.some((user) => user.roles.includes(role))) {
      throw new Error(`Missing required user role: ${role}`);
    }
  }

  for (const status of ORDER_STATUSES) {
    if (!seededOrders.some((order) => order.status === status)) {
      throw new Error(`Missing required order status: ${status}`);
    }
  }

  for (const order of seededOrders) {
    if (!userRepository.findById(order.customerId)) {
      throw new Error(
        `Order ${order.id} references an unknown customer: ${order.customerId}`,
      );
    }

    if (!restaurantRepository.byId(order.restaurantId)) {
      throw new Error(
        `Order ${order.id} references an unknown restaurant: ${order.restaurantId}`,
      );
    }
  }

  for (const dish of seededDishes) {
    if (!restaurantRepository.byId(dish.restaurantId)) {
      throw new Error(
        `Dish ${dish.id} references an unknown restaurant: ${dish.restaurantId}`,
      );
    }
  }

  for (const user of seededUsers) {
    if (!(await argon2.verify(user.passwordHash, getSeedPassword(user.email)))) {
      throw new Error(`Password hash verification failed for ${user.email}`);
    }
  }

  console.log('Seed process completed successfully.');
  console.log(`Users: ${seededUsers.length}`);
  console.log(`Restaurants: ${seededRestaurants.length}`);
  console.log(`Dishes: ${seededDishes.length}`);
  console.log(`Orders: ${seededOrders.length}`);
  console.log(`Customer accounts: ${customerCount}`);
  console.log(`User roles verified: ${USER_ROLES.join(', ')}`);
  console.log(`Order statuses verified: ${ORDER_STATUSES.join(', ')}`);
}

function getSeedPassword(email: string): string {
  const passwords: Record<string, string> = {
    'customer1@addiseats.com': 'Customer@1',
    'customer2@addiseats.com': 'Customer@2',
    'courier@addiseats.com': 'Courier@123',
    'admin@addiseats.com': 'Admin@123',
    'restaurant@addiseats.com': 'Restaurant@123',
  };

  const password = passwords[email];

  if (!password) {
    throw new Error(`No seed password defined for ${email}`);
  }

  return password;
}

seed().catch((error: unknown) => {
  console.error('Seed process failed:', error);
  process.exitCode = 1;
});
