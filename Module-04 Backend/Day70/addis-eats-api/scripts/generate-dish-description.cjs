const { io } = require('socket.io-client');

const token = process.env.ACCESS_TOKEN;
const dishId = Number(process.env.DISH_ID);

if (!token) {
  console.error('Missing ACCESS_TOKEN environment variable.');
  process.exit(1);
}

if (!Number.isSafeInteger(dishId) || dishId <= 0) {
  console.error('DISH_ID must be a positive integer.');
  process.exit(1);
}

const socket = io('http://localhost:3000/orders', {
  auth: { token },
  transports: ['websocket'],
  reconnection: false,
  timeout: 10000,
});

let finished = false;
let timeout;

function finish(code) {
  if (finished) return;

  finished = true;
  clearTimeout(timeout);
  socket.disconnect();
  process.exitCode = code;
}

socket.on('connect', () => {
  console.log('Connected to Addis Eats Orders Gateway.');
  console.log(`Requesting an AI description for dish ${dishId}...`);

  socket.emit('draftDishDescription', { dishId });
});

socket.on('dish.description.chunk', (data) => {
  process.stdout.write(data?.piece ?? '');
});

socket.on('dish.description.done', (data) => {
  console.log('\n\nAI description generation completed.');
  console.log(JSON.stringify(data, null, 2));
  finish(0);
});

socket.on('dish.description.error', (data) => {
  console.error('\nAI description generation failed:');
  console.error(data);
  finish(1);
});

socket.on('connect_error', (error) => {
  console.error('Connection failed:', error.message);
  finish(1);
});

socket.on('disconnect', (reason) => {
  if (!finished) {
    console.error('Disconnected:', reason);
    finish(1);
  }
});

timeout = setTimeout(() => {
  console.error('\nTimed out waiting for AI description generation.');
  finish(1);
}, 120000);
