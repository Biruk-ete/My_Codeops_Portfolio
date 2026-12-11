
const tokenInput = document.getElementById('token');
const orderIdInput = document.getElementById('orderId');

const connectButton = document.getElementById('connectButton');
const disconnectButton = document.getElementById('disconnectButton');
const watchButton = document.getElementById('watchButton');
const clearButton = document.getElementById('clearButton');

const connectionStatus = document.getElementById('connectionStatus');
const eventLog = document.getElementById('eventLog');

let socket = null;
let watchedOrderId = null;

function logEvent(message, data) {
  const timestamp = new Date().toLocaleTimeString();

  const entry = data
    ? `[${timestamp}] ${message}\n${JSON.stringify(data, null, 2)}`
    : `[${timestamp}] ${message}`;

  eventLog.textContent += `\n\n${entry}`;
}

function updateConnectionStatus(status) {
  connectionStatus.textContent = status;
}

function updateButtons(connected) {
  connectButton.disabled = connected;
  disconnectButton.disabled = !connected;
  watchButton.disabled = !connected;
}

function watchSelectedOrder() {
  if (!socket?.connected || !watchedOrderId) {
    return;
  }

  logEvent(`Rejoining order ${watchedOrderId}...`);

  socket.emit('watchOrder', {
    orderId: watchedOrderId,
  });
}

async function fetchLatestOrder() {
  if (!watchedOrderId) {
    return;
  }

  const token = tokenInput.value.trim();

  try {
    logEvent(`Fetching latest information for order ${watchedOrderId}...`);

    const response = await fetch(
      `${window.location.origin}/api/v1/orders/${watchedOrderId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const order = await response.json();

    if (!response.ok) {
      logEvent('Could not fetch the latest order:', order);
      return;
    }

    logEvent('Latest order information from REST API:', order);
  } catch (error) {
    logEvent('Failed to fetch the latest order:', {
      message: error.message,
    });
  }
}

connectButton.addEventListener('click', () => {
  const token = tokenInput.value.trim();

  if (!token) {
    logEvent('Please enter an access token.');
    return;
  }

  if (socket) {
    socket.disconnect();
  }

  updateConnectionStatus('Connecting...');
  updateButtons(false);

  socket = io(`${window.location.origin}/orders`, {
    auth: {
      token,
    },
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', async () => {
    updateConnectionStatus('Connected');
    updateButtons(true);

    logEvent('WebSocket connection established.');

    if (watchedOrderId) {
      watchSelectedOrder();
      await fetchLatestOrder();
    }
  });

  socket.on('connect_error', (error) => {
    updateConnectionStatus('Connection failed');
    updateButtons(false);

    logEvent('Connection error:', {
      message: error.message,
    });
  });

  socket.on('disconnect', (reason) => {
    updateConnectionStatus('Disconnected');
    updateButtons(false);

    logEvent('WebSocket disconnected:', {
      reason,
    });
  });

  socket.on('watchOrder', (response) => {
    logEvent('Order watch response:', response);
  });

  socket.on('exception', (error) => {
    logEvent('Order watch request rejected:', error);
  });

  socket.on('order.status_changed', (event) => {
    logEvent('Order status changed:', event);
  });

  socket.on('order.created', (event) => {
    logEvent('New order received:', event);
  });
});

disconnectButton.addEventListener('click', () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }

  updateConnectionStatus('Disconnected');
  updateButtons(false);
});

watchButton.addEventListener('click', async () => {
  const orderId = Number(orderIdInput.value);

  if (!Number.isSafeInteger(orderId) || orderId <= 0) {
    logEvent('Please enter a valid positive order ID.');
    return;
  }

  if (!socket?.connected) {
    logEvent('Connect before watching an order.');
    return;
  }

  watchedOrderId = orderId;

  watchSelectedOrder();
  await fetchLatestOrder();
});

clearButton.addEventListener('click', () => {
  eventLog.textContent = 'Event log cleared.';
});
