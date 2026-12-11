import type { Order } from '../../orders/order.types';
import type { Restaurant } from '../../restaurants/restaurant.types';

export interface OrderConfirmationEmail {
  subject: string;
  html: string;
  text: string;
}

export function formatEtb(amountSantim: number): string {
  return `ETB ${(amountSantim / 100).toFixed(2)}`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };

    return entities[character];
  });
}

export function createOrderConfirmedEmail(
  order: Order,
  restaurant: Restaurant,
): OrderConfirmationEmail {
  const baseUrl = (process.env.APP_BASE_URL ?? 'http://localhost:3000').replace(
    /\/+$/,
    '',
  );

  const orderUrl = `${baseUrl}/orders/${order.id}`;
  const subject = `Order confirmed at ${restaurant.name} - ${formatEtb(order.totalSantim)}`;

  const dishLines = order.dishes.map(
    (dish) => `${dish.name} - ${formatEtb(dish.priceSantim)}`,
  );

  const htmlDishes = order.dishes
    .map(
      (dish) =>
        `<li>${escapeHtml(dish.name)} - ${formatEtb(dish.priceSantim)}</li>`,
    )
    .join('');

  const html = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${escapeHtml(subject)}</title>
      </head>
      <body style="font-family: Arial, sans-serif; color: #26332d; line-height: 1.6;">
        <main style="max-width: 600px; margin: 30px auto; padding: 24px;">
          <h1>Thank you for your order!</h1>
          <p>Hello ${escapeHtml(order.customerName)},</p>
          <p>Your order at <strong>${escapeHtml(restaurant.name)}</strong> has been received.</p>

          <h2>Order details</h2>
          <p>Order ID: ${order.id}</p>
          <p>Restaurant: ${escapeHtml(restaurant.name)}</p>
          <p>Delivery area: ${escapeHtml(order.area)}</p>

          <h3>Items</h3>
          <ul>${htmlDishes}</ul>

          <p><strong>Total: ${formatEtb(order.totalSantim)}</strong></p>

          <p>
            <a href="${escapeHtml(orderUrl)}">View your order</a>
          </p>

          <p>Thank you for choosing Addis Eats.</p>
        </main>
      </body>
    </html>
  `;

  const text = [
    'Thank you for your order!',
    `Hello ${order.customerName},`,
    `Your order at ${restaurant.name} has been received.`,
    '',
    'Order details',
    `Order ID: ${order.id}`,
    `Restaurant: ${restaurant.name}`,
    `Delivery area: ${order.area}`,
    '',
    'Items',
    ...dishLines,
    '',
    `Total: ${formatEtb(order.totalSantim)}`,
    '',
    `View your order: ${orderUrl}`,
    '',
    'Thank you for choosing Addis Eats.',
  ].join('\n');

  return { subject, html, text };
}
