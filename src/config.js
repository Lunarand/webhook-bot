module.exports = {
  BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || '',
  
  REQUEST_DELAY: 200,
  
  AUTO_SENDER_MIN_DELAY: 10,
  AUTO_SENDER_MAX_DELAY: 1000,
  
  MAX_WEBHOOKS_PER_USER: 50,
  
  DB_PATH: './data/webhooks.json',
  STATS_PATH: './data/stats.json'
};