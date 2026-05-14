const TelegramBot = require('node-telegram-bot-api');
const keyboards = require('../keyboards');
const database = require('../database');
const webhookService = require('../services/webhook');
const autoSender = require('../services/autoSender');

class Handler {
  constructor(bot) {
    this.bot = bot;
    this.userState = {};
    this.selectedWebhooks = new Set();
    this.statusMessageId = null;
    
    autoSender.setCallback((status) => this._updateAutoStatus(status));
    webhookService.setCallback((status) => this._updateSendStatus(status));
  }

  _getState(chatId) {
    if (!this.userState[chatId]) {
      this.userState[chatId] = { step: 'idle', data: {} };
    }
    return this.userState[chatId];
  }

  _setState(chatId, step, data = null) {
    const current = this.userState[chatId] || { data: {} };
    this.userState[chatId] = {
      step,
      data: data !== null ? data : current.data
    };
  }

  _clearState(chatId) {
    delete this.userState[chatId];
  }

  async handleCallbackQuery(callbackQuery) {
    const chatId = callbackQuery.message.chat.id;
    const data = callbackQuery.data;
    const msgId = callbackQuery.message.message_id;

    try {
      await this.bot.answerCallbackQuery(callbackQuery.id);
    } catch (e) {}

    if (data === 'back_main') {
      return this.sendMainMenu(chatId, msgId);
    }

    if (data === 'cancel') {
      this._clearState(chatId);
      this.selectedWebhooks.delete(chatId);
      return this.bot.editMessageText('❌ Cancelled', {
        chat_id: chatId,
        message_id: msgId,
        reply_markup: keyboards.backKeyboard.reply_markup
      });
    }

    if (data === 'add_webhook') {
      this._setState(chatId, 'awaiting_webhook_url');
      return this.bot.editMessageText('➕ *Add New Webhook*\n\nPlease send the Discord webhook URL:', {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.cancelKeyboard.reply_markup
      });
    }

    if (data === 'manage_webhooks') {
      return this._showManageWebhooks(chatId, msgId, 0);
    }

    if (data.startsWith('wh_page_')) {
      const page = parseInt(data.split('_')[2]);
      return this._showManageWebhooks(chatId, msgId, page);
    }

    if (data.startsWith('wh_show_')) {
      const webhookId = data.split('_')[2];
      return this._showWebhookDetail(chatId, msgId, webhookId);
    }

    if (data.startsWith('wh_toggle_')) {
      const webhookId = data.split('_')[2];
      const newState = database.toggleWebhook(chatId, webhookId);
      const wh = database.getWebhook(chatId, webhookId);
      return this.bot.editMessageText(`Webhook "${wh.name}" is now ${newState ? 'active' : 'inactive'}`, {
        chat_id: chatId,
        message_id: msgId,
        reply_markup: keyboards.webhookItemKeyboard(wh).reply_markup
      });
    }

    if (data.startsWith('wh_delete_')) {
      const webhookId = data.split('_')[2];
      const wh = database.getWebhook(chatId, webhookId);
      return this.bot.editMessageText(`Delete webhook "${wh.name}"?`, {
        chat_id: chatId,
        message_id: msgId,
        reply_markup: keyboards.confirmKeyboard(`delete_${webhookId}`).reply_markup
      });
    }

    if (data.startsWith('confirm_delete_')) {
      const webhookId = data.split('_')[2];
      database.removeWebhook(chatId, webhookId);
      return this._showManageWebhooks(chatId, msgId, 0);
    }

    if (data === 'send_message') {
      const webhooks = database.getUserWebhooks(chatId);
      const activeCount = webhooks.filter(w => w.active).length;
      if (activeCount === 0) {
        return this.bot.editMessageText('❌ No active webhooks. Add one first!', {
          chat_id: chatId,
          message_id: msgId,
          reply_markup: keyboards.backKeyboard.reply_markup
        });
      }
      this._setState(chatId, 'awaiting_message');
      this.selectedWebhooks.delete(chatId);
      return this.bot.editMessageText('🚀 *Send Message*\n\nEnter the message you want to send to webhooks:', {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.cancelKeyboard.reply_markup
      });
    }

    if (data === 'send_all') {
      const webhooks = database.getActiveWebhooks(chatId);
      if (webhooks.length === 0) return;
      
      const state = this._getState(chatId);
      const message = state.data.message;
      
      this.bot.sendMessage(chatId, '📤 Sending to all webhooks...');
      const results = await webhookService.sendToMultiple(webhooks.map(w => w.url), message);
      
      const success = results.filter(r => r.success).length;
      const failed = results.filter(r => !r.success).length;
      
      return this.bot.sendMessage(chatId, `✅ *Results*\n\nTotal: ${webhooks.length}\nSuccess: ${success}\nFailed: ${failed}`, {
        parse_mode: 'Markdown',
        reply_markup: keyboards.backKeyboard.reply_markup
      });
    }

    if (data.startsWith('send_select_')) {
      const webhookId = data.split('_')[2];
      if (!this.selectedWebhooks.has(chatId)) {
        this.selectedWebhooks.set(chatId, new Set());
      }
      this.selectedWebhooks.get(chatId).add(webhookId);
      
      const wh = database.getWebhook(chatId, webhookId);
      return this.bot.answerCallbackQuery(callbackQuery.id, { text: `Selected: ${wh.name}` });
    }

    if (data === 'send_selected') {
      const state = this._getState(chatId);
      const selected = this.selectedWebhooks.get(chatId);
      if (!selected || selected.size === 0) {
        return this.bot.answerCallbackQuery(callbackQuery.id, { text: 'No webhooks selected!' });
      }
      
      const allWebhooks = database.getUserWebhooks(chatId);
      const selectedWebhooks = allWebhooks.filter(w => selected.has(w.id));
      const message = state.data.message;
      
      this.bot.sendMessage(chatId, '📤 Sending to selected webhooks...');
      const results = await webhookService.sendToMultiple(selectedWebhooks.map(w => w.url), message);
      
      const success = results.filter(r => r.success).length;
      const failed = results.filter(r => !r.success).length;
      
      this.selectedWebhooks.delete(chatId);
      
      return this.bot.sendMessage(chatId, `✅ *Results*\n\nTotal: ${selectedWebhooks.length}\nSuccess: ${success}\nFailed: ${failed}`, {
        parse_mode: 'Markdown',
        reply_markup: keyboards.backKeyboard.reply_markup
      });
    }

    if (data === 'auto_sender') {
      const running = autoSender.isRunning();
      const delay = autoSender.getDelay();
      const state = this._getState(chatId);
      const message = state.data.autoMessage || '';
      const customName = state.data.autoName || '';
      const customAvatar = state.data.autoAvatar || '';
      return this.bot.editMessageText(autoSender.getFormattedStatus(), {
        chat_id: chatId,
        message_id: msgId,
        reply_markup: keyboards.autoSenderKeyboard(running, delay, message, customName, customAvatar).reply_markup
      });
    }

    if (data === 'auto_set_message') {
      this._setState(chatId, 'awaiting_auto_message');
      return this.bot.editMessageText('📝 *Set Auto Message*\n\nEnter the message to send repeatedly:', {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.cancelKeyboard.reply_markup
      });
    }

    if (data === 'auto_set_name') {
      this._setState(chatId, 'awaiting_auto_name');
      return this.bot.editMessageText('👤 *Set Custom Username*\n\nEnter the name to display on Discord:', {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.cancelKeyboard.reply_markup
      });
    }

    if (data === 'auto_set_avatar') {
      this._setState(chatId, 'awaiting_auto_avatar');
      return this.bot.editMessageText('🖼️ *Set Avatar URL*\n\nEnter an image URL for the avatar:', {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.cancelKeyboard.reply_markup
      });
    }

    if (data === 'auto_start') {
      const state = this._getState(chatId);
      if (!state.data.autoMessage) {
        return this.bot.answerCallbackQuery(callbackQuery.id, { text: 'Please set a message first!' });
      }
      const webhooks = database.getUserWebhooks(chatId);
      if (webhooks.filter(w => w.active).length === 0) {
        return this.bot.answerCallbackQuery(callbackQuery.id, { text: 'No active webhooks!' });
      }
      
      const result = autoSender.start(chatId, webhooks, state.data.autoMessage, state.data.delay || 1000, state.data.autoName, state.data.autoAvatar);
      if (result.success) {
        return this.bot.editMessageText(autoSender.getFormattedStatus(), {
          chat_id: chatId,
          message_id: msgId,
          reply_markup: keyboards.autoSenderKeyboard(true, result.delay, state.data.autoMessage, state.data.autoName, state.data.autoAvatar).reply_markup
        });
      } else {
        return this.bot.answerCallbackQuery(callbackQuery.id, { text: result.error });
      }
    }

    if (data === 'auto_stop') {
      const result = autoSender.stop();
      const state = this._getState(chatId);
      return this.bot.editMessageText(autoSender.getFormattedStatus(), {
        chat_id: chatId,
        message_id: msgId,
        reply_markup: keyboards.autoSenderKeyboard(false, 1000, state.data.autoMessage, state.data.autoName, state.data.autoAvatar).reply_markup
      });
    }

    if (data === 'auto_set_delay') {
      const currentDelay = autoSender.getDelay();
      return this.bot.editMessageText('⏱️ *Select Delay*\n\nDelay between message batches (lower = faster):', {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.autoDelayKeyboard(currentDelay).reply_markup
      });
    }

    if (data.startsWith('auto_delay_')) {
      const delay = parseInt(data.split('_')[2]);
      const state = this._getState(chatId);
      state.data.delay = delay;
      
      const running = autoSender.isRunning();
      return this.bot.editMessageText(autoSender.getFormattedStatus(), {
        chat_id: chatId,
        message_id: msgId,
        reply_markup: keyboards.autoSenderKeyboard(running, delay, state.data.autoMessage, state.data.autoName, state.data.autoAvatar).reply_markup
      });
    }

    if (data === 'stats') {
      const stats = database.getStats();
      const userWebhooks = database.getUserWebhooks(chatId);
      const activeCount = userWebhooks.filter(w => w.active).length;
      
      const total = stats.totalSent + stats.totalFailed;
      const successRate = total > 0 ? ((stats.totalSent / total) * 100).toFixed(1) : 0;
      
      const text = `📊 *Statistics*\n\n` +
        `🌐 Global Stats:\n` +
        `• Total Sent: ${stats.totalSent}\n` +
        `• Total Failed: ${stats.totalFailed}\n` +
        `• Active Webhooks: ${stats.activeWebhooks}\n` +
        `• Success Rate: ${successRate}%\n\n` +
        `👤 Your Stats:\n` +
        `• Webhooks: ${userWebhooks.length}\n` +
        `• Active: ${activeCount}`;
      
      return this.bot.editMessageText(text, {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.backKeyboard.reply_markup
      });
    }

    if (data === 'settings') {
      return this.bot.editMessageText('⚙️ *Settings*\n\nChoose an option:', {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.settingsKeyboard().reply_markup
      });
    }

    if (data === 'settings_stop_auto') {
      if (autoSender.isRunning()) {
        autoSender.stop();
        return this.bot.answerCallbackQuery(callbackQuery.id, { text: 'Auto sender stopped!' });
      }
      return this.bot.answerCallbackQuery(callbackQuery.id, { text: 'Auto sender not running' });
    }

    if (data === 'settings_reset') {
      return this.bot.editMessageText('⚠️ *Reset Data*\n\nThis will delete all your webhooks. Are you sure?', {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.confirmKeyboard('reset').reply_markup
      });
    }

    if (data.startsWith('confirm_reset')) {
      database.resetAll(chatId);
      return this.bot.editMessageText('✅ Data has been reset!', {
        chat_id: chatId,
        message_id: msgId,
        reply_markup: keyboards.backKeyboard.reply_markup
      });
    }

    if (data === 'settings_export') {
      const dataStr = database.exportData(chatId);
      return this.bot.sendDocument(chatId, Buffer.from(dataStr), {
        caption: '📤 Your webhook data export',
        reply_markup: keyboards.backKeyboard.reply_markup
      });
    }

    if (data === 'settings_import') {
      this._setState(chatId, 'awaiting_import');
      return this.bot.editMessageText('📥 *Import Webhooks*\n\nSend me a JSON file or paste JSON data:', {
        chat_id: chatId,
        message_id: msgId,
        parse_mode: 'Markdown',
        reply_markup: keyboards.cancelKeyboard.reply_markup
      });
    }
  }

  async handleMessage(msg) {
    const chatId = msg.chat.id;
    const text = msg.text;
    const state = this._getState(chatId);

    if (text === '/start') {
      this._clearState(chatId);
      return this.sendMainMenu(chatId);
    }

    if (text === '/menu') {
      this._clearState(chatId);
      return this.sendMainMenu(chatId);
    }

    if (state.step === 'awaiting_webhook_url') {
      if (!text.startsWith('http')) {
        return this.bot.sendMessage(chatId, '❌ Invalid URL. Please send a valid webhook URL starting with http:// or https://');
      }
      const result = database.addWebhook(chatId, text);
      if (result.success) {
        this._clearState(chatId);
        return this.bot.sendMessage(chatId, '✅ Webhook added successfully!', {
          reply_markup: keyboards.mainMenuKeyboard.reply_markup
        });
      } else {
        return this.bot.sendMessage(chatId, `❌ Error: ${result.error}`);
      }
    }

    if (state.step === 'awaiting_message') {
      state.data.message = text;
      const webhooks = database.getUserWebhooks(chatId);
      const activeWebhooks = webhooks.filter(w => w.active);
      
      this._clearState(chatId);
      return this.bot.sendMessage(chatId, `📝 Message: "${text}"\n\nSend to:`, {
        reply_markup: keyboards.sendOptionKeyboard(webhooks).reply_markup
      });
    }

    if (state.step === 'awaiting_import') {
      this._clearState(chatId);
      let jsonStr = text;
      if (msg.document) {
        return this.bot.sendMessage(chatId, '📥 Please send JSON as text, not a file');
      }
      const result = database.importData(chatId, jsonStr);
      if (result.success) {
        return this.bot.sendMessage(chatId, `✅ Imported ${result.count} webhooks!`, {
          reply_markup: keyboards.mainMenuKeyboard.reply_markup
        });
      } else {
        return this.bot.sendMessage(chatId, `❌ Import failed: ${result.error}`);
      }
    }

    if (state.step === 'awaiting_auto_delay') {
      const delay = parseInt(text);
      if (isNaN(delay) || delay < 10 || delay > 1000) {
        return this.bot.sendMessage(chatId, '❌ Invalid delay. Enter a number between 10 and 1000 (ms)');
      }
      state.data.delay = delay;
      const running = autoSender.isRunning();
      return this.bot.sendMessage(chatId, autoSender.getFormattedStatus(), {
        reply_markup: keyboards.autoSenderKeyboard(running, delay, state.data.autoMessage).reply_markup
      });
    }

    if (state.step === 'awaiting_auto_message') {
      state.data.autoMessage = text;
      const running = autoSender.isRunning();
      const delay = autoSender.getDelay();
      return this.bot.sendMessage(chatId, autoSender.getFormattedStatus(), {
        reply_markup: keyboards.autoSenderKeyboard(running, delay, text, state.data.autoName, state.data.autoAvatar).reply_markup
      });
    }

    if (state.step === 'awaiting_auto_name') {
      state.data.autoName = text;
      const running = autoSender.isRunning();
      const delay = autoSender.getDelay();
      return this.bot.sendMessage(chatId, autoSender.getFormattedStatus(), {
        reply_markup: keyboards.autoSenderKeyboard(running, delay, state.data.autoMessage, text, state.data.autoAvatar).reply_markup
      });
    }

    if (state.step === 'awaiting_auto_avatar') {
      if (!text.startsWith('http')) {
        return this.bot.sendMessage(chatId, '❌ Invalid URL. Must start with http:// or https://');
      }
      state.data.autoAvatar = text;
      const running = autoSender.isRunning();
      const delay = autoSender.getDelay();
      return this.bot.sendMessage(chatId, autoSender.getFormattedStatus(), {
        reply_markup: keyboards.autoSenderKeyboard(running, delay, state.data.autoMessage, state.data.autoName, text).reply_markup
      });
    }
  }

  async _showManageWebhooks(chatId, msgId, page = 0) {
    const webhooks = database.getUserWebhooks(chatId);
    if (webhooks.length === 0) {
      return this.bot.editMessageText('📋 No webhooks yet. Add one!', {
        chat_id: chatId,
        message_id: msgId,
        reply_markup: keyboards.backKeyboard.reply_markup
      });
    }
    return this.bot.editMessageText(`📋 *Manage Webhooks* (${webhooks.length})`, {
      chat_id: chatId,
      message_id: msgId,
      parse_mode: 'Markdown',
      reply_markup: keyboards.webhookListKeyboard(webhooks, page).reply_markup
    });
  }

  async _showWebhookDetail(chatId, msgId, webhookId) {
    const wh = database.getWebhook(chatId, webhookId);
    if (!wh) return;
    
    const text = `🔗 *Webhook Details*\n\n` +
      `Name: ${wh.name}\n` +
      `URL: \`${wh.url.substring(0, 40)}...\`\n` +
      `Status: ${wh.active ? '✅ Active' : '❌ Inactive'}\n` +
      `Created: ${new Date(wh.createdAt).toLocaleDateString()}`;
    
    return this.bot.editMessageText(text, {
      chat_id: chatId,
      message_id: msgId,
      parse_mode: 'Markdown',
      reply_markup: keyboards.webhookItemKeyboard(wh).reply_markup
    });
  }

  async sendMainMenu(chatId, msgId = null) {
    const text = '👋 *Webhook Sender Bot*\n\nManage Discord webhooks and send messages with automation.';
    const options = {
      parse_mode: 'Markdown',
      reply_markup: keyboards.mainMenuKeyboard.reply_markup
    };
    
    if (msgId) {
      return this.bot.editMessageText(text, { chat_id: chatId, message_id: msgId, ...options });
    }
    return this.bot.sendMessage(chatId, text, options);
  }

  async _updateAutoStatus(status) {
  }

  async _updateSendStatus(status) {
  }
}

module.exports = Handler;