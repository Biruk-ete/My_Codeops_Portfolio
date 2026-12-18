const fs = require('fs');
const yaml = require('js-yaml');
const { io } = require('socket.io-client');

const path = '../../../postman/environments/Addis Eats - Local.environment.yaml';
const environment = yaml.load(fs.readFileSync(path, 'utf8'));
const values = Object.fromEntries(
  environment.values.map(({ key, value }) => [key, value]),
);

const baseUrl = values.baseUrl.replace(/\/api\/v1\/?$/, '');
const token = values.restaurantAccessToken;
const dishId = Number(values.dishId);

if (!token || !Number.isSafeInteger(dishId) || dishId <= 0) {
  throw new Error('Missing restaurant token or valid dish ID.');
}

const socket = io(`${baseUrl}/orders`, {
  auth: { token },
  transports: ['websocket'],
  reconnection: false,
  timeout: 10000,
});

let finished = false;
let timer;

function finish(message, success) {
  if (finished) return;
  finished = true;
  clearTimeout(timer);
  console.log(message);
  socket.disconnect();
  process.exitCode = success ? 0 : 1;
}

socket.on('connect', () => {
  console.log('Connected to the orders WebSocket.');
  console.log(`Requesting description for dish ${dishId}.`);
  socket.emit('draftDishDescription', { dishId });
});

socket.on('dish.description.chunk', (data) => {
  if (data.dishId === dishId) {
    process.stdout.write(data.piece);
  }
});

socket.on('dish.description.done', (data) => {
  if (data.dishId === dishId) {
    finish('\nDescription generation completed.', true);
  }
});

socket.on('dish.description.error', (data) => {
  if (data.dishId === dishId) {
    finish('\nDescription generation failed: ' + data.message, false);
  }
});

socket.on('connect_error', (error) => {
  finish('WebSocket connection error: ' + error.message, false);
});

timer = setTimeout(() => {
  finish('Timed out waiting for the description.', false);
}, 15000);
