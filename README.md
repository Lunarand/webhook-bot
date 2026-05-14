# Webhook Sender Telegram Bot

A Telegram bot to manage Discord webhooks and send messages with automation features.

## Features

- **Multiple Webhook Management** - Add, enable/disable, delete webhooks
- **Send Messages** - Send to all or selected webhooks
- **Auto Sender** - Automated messaging with configurable delay (1-100 messages per second per webhook)
- **Statistics** - Track sent/failed messages
- **Import/Export** - Backup and restore webhooks

## Setup

### 1. Get Telegram Bot Token
- Open @BotFather on Telegram
- Create a new bot with `/newbot`
- Copy the bot token

### 2. Set GitHub Secrets
- Go to your GitHub repository Settings
- Add secret: `TELEGRAM_BOT_TOKEN` with your bot token

### 3. Deploy
Push to main branch - GitHub Actions will run the bot automatically.

## Usage

Send `/start` to your bot to see the main menu.

## Auto Sender Speed

- **Min delay**: 10ms = ~100 messages/sec per webhook
- **Max delay**: 1000ms = ~1 message/sec per webhook
- Set any value between 10-1000ms

## Local Development

```bash
npm install
export TELEGRAM_BOT_TOKEN=your_token
node src/bot.js
```