const nodemailer = require('nodemailer');

// All mail settings come from environment variables (see notification-service/.env.example)
const host = process.env.SMTP_HOST || 'mailpit';
const port = Number(process.env.SMTP_PORT || 1025);
const user = process.env.SMTP_USER || '';
const pass = process.env.SMTP_PASS || '';
const secure = process.env.SMTP_SECURE
  ? process.env.SMTP_SECURE === 'true'
  : port === 465; // 465 = implicit TLS, 587/25/1025 = STARTTLS or plain
const from = process.env.MAIL_FROM || user || 'orders@cakedelight.local';

const transporter = nodemailer.createTransport({
  host,
  port,
  secure,
  auth: user ? { user, pass } : undefined,
  connectionTimeout: 10000,
  socketTimeout: 15000,
});

// Log once at startup whether the SMTP settings work (does not stop the service)
transporter
  .verify()
  .then(() => console.log(`[notification] SMTP ready: ${host}:${port} as "${from}"`))
  .catch((err) => console.error(`[notification] SMTP check failed for ${host}:${port}: ${err.message}`));

function buildMessage(order) {
  const lines = order.items.map((i) => `  - ${i.name} x${i.quantity}  ₹${(i.price * i.quantity).toFixed(2)}`);
  return [
    'Thank you for your order at Cake Delight!',
    '',
    `Order #${order.orderId}`,
    ...lines,
    '',
    `Total: ₹${Number(order.total).toFixed(2)}`,
  ].join('\n');
}

async function sendOrderConfirmation(order) {
  const text = buildMessage(order);
  const info = await transporter.sendMail({
    from: `Cake Delight <${from}>`,
    to: order.email,
    subject: `Your Cake Delight order is confirmed (#${order.orderId.slice(-6)})`,
    text,
  });
  // What the SMTP server said about each recipient (helps when "sent" mail does not arrive)
  console.log(
    `[notification] order ${order.orderId}: accepted=${JSON.stringify(info.accepted)} rejected=${JSON.stringify(info.rejected)} response="${info.response}"`
  );
  if (info.rejected && info.rejected.length > 0) {
    throw new Error(`Recipient rejected by SMTP server: ${info.rejected.join(', ')}`);
  }
  return text;
}

async function sendPasswordReset(email, resetUrl) {
  const text = [
    'We received a request to reset your Cake Delight password.',
    '',
    'Use this link within 30 minutes to choose a new password:',
    resetUrl,
    '',
    'If you did not request this change, you can ignore this email.',
  ].join('\n');
  await transporter.sendMail({
    from: 'Cake Delight <' + from + '>',
    to: email,
    subject: 'Reset your Cake Delight password',
    text,
  });
}

async function sendAccountCreatedEmail(email) {
  const text = [
    'Welcome to Cake Delight! Your account has been created successfully.',
    '',
    `Created: ${new Date().toISOString()} (UTC)`,
    '',
    'You can now browse cakes, place orders, and track them from your account.',
  ].join('\n');
  await transporter.sendMail({
    from: 'Cake Delight <' + from + '>',
    to: email,
    subject: 'Welcome to Cake Delight',
    text,
  });
}

module.exports = { sendOrderConfirmation, sendPasswordReset, sendAccountCreatedEmail };
