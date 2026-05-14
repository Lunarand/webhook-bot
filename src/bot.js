const TelegramBot = require('node-telegram-bot-api');
const config = require('./config');
const Handler = require('./handlers');

if (!config.BOT_TOKEN) {
  console.error('❌ TELEGRAM_BOT_TOKEN not set!');
  process.exit(1);
}

const bot = new TelegramBot(config.BOT_TOKEN, { polling: true });
const handler = new Handler(bot);

console.log('🤖 Webhook Sender Bot started...');

bot.on('message', (msg) => {
  if (msg.text && msg.text.startsWith('/')) {
    handler.handleMessage(msg);
  }
});

bot.on('callback_query', (callbackQuery) => {
  handler.handleCallbackQuery(callbackQuery);
});

bot.on('polling_error', (error) => {
  console.error('Polling error:', error.code, error.message);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err.message);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('SIGINT', () => {
  console.log('Bot shutting down...');
  bot.stopPolling();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Bot shutting down...');
  bot.stopPolling();
  process.exit(0);
});