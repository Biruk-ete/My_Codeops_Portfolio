import {
  createOrderConfirmedEmail,
  formatEtb,
} from './order-confirmed.template';
import type { Order } from '../../orders/order.types';
import type { Restaurant } from '../../restaurants/restaurant.types';

describe('Order confirmed email template', () => {
  const order: Order = {
    id: 1001,
    customerId: 'user-1',
    restaurantId: 1,
    customerName: 'Abebe Kebede',
    area: 'Bole',
    status: 'pending',
    dishes: [
      { name: 'Doro Wat', priceSantim: 24000 },
      { name: 'Special Tibs', priceSantim: 18000 },
    ],
    totalSantim: 42000,
  };

  const restaurant: Restaurant = {
    id: 1,
    name: 'Yod Abyssinia',
    area: 'Bole',
    isOpen: true,
  };

  it('should format santim as Ethiopian birr', () => {
    expect(formatEtb(42000)).toBe('ETB 420.00');
  });

  it('should include order details in the email subject and HTML', () => {
    const email = createOrderConfirmedEmail(order, restaurant);

    expect(email.subject).toContain('Yod Abyssinia');
    expect(email.subject).toContain('ETB 420.00');
    expect(email.html).toContain('Abebe Kebede');
    expect(email.html).toContain('Doro Wat');
    expect(email.html).toContain('Special Tibs');
    expect(email.html).toContain('Bole');
    expect(email.html).toContain('Order ID: 1001');
    expect(email.html).toContain('ETB 420.00');
  });

  it('should include the same order details in the plain-text version', () => {
    const email = createOrderConfirmedEmail(order, restaurant);

    for (const detail of [
      'Abebe Kebede',
      'Yod Abyssinia',
      'Order ID: 1001',
      'Bole',
      'Doro Wat',
      'Special Tibs',
      'ETB 420.00',
    ]) {
      expect(email.text).toContain(detail);
    }
  });

  it('should escape HTML characters in customer and restaurant names', () => {
    const unsafeOrder = {
      ...order,
      customerName: '<script>alert("test")</script>',
    };

    const unsafeRestaurant = {
      ...restaurant,
      name: 'Restaurant & <Special>',
    };

    const email = createOrderConfirmedEmail(unsafeOrder, unsafeRestaurant);

    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.html).toContain('Restaurant &amp; &lt;Special&gt;');
  });

  it('should include one link back to the order', () => {
    const email = createOrderConfirmedEmail(order, restaurant);

    expect(email.html.match(/<a\s/g)).toHaveLength(1);
    expect(email.text).toContain('/orders/1001');
  });
});
