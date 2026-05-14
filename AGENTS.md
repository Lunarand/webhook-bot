# Agent Instructions

## Running the Bot

```bash
npm start
```

## Testing

No test framework configured yet.

## Project Structure

```
src/
├── bot.js           # Main entry point
├── config.js        # Configuration
├── handlers/        # Telegram command handlers
├── keyboards/        # Inline keyboard layouts
├── services/        # Webhook & Auto sender services
└── database/        # JSON file storage
```

## Key Files

- `src/bot.js:1` - Bot initialization and polling
- `src/handlers/index.js:1` - Message and callback handlers
- `src/services/webhook.js:1` - Discord webhook HTTP requests
- `src/services/autoSender.js:1` - Automated message sending
- `.github/workflows/bot.yml:1` - GitHub Actions deployment