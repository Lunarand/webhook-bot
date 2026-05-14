const TelegramBot = require('node-telegram-bot-api');

const mainMenuKeyboard = {
  reply_markup: {
    inline_keyboard: [
      [{ text: '➕ Add Webhook', callback_data: 'add_webhook' }],
      [{ text: '📋 Manage Webhooks', callback_data: 'manage_webhooks' }],
      [{ text: '🚀 Send Message', callback_data: 'send_message' }],
      [{ text: '⚡ Auto Sender', callback_data: 'auto_sender' }],
      [{ text: '📊 Stats', callback_data: 'stats' }],
      [{ text: '⚙️ Settings', callback_data: 'settings' }]
    ]
  }
};

const backKeyboard = {
  reply_markup: {
    inline_keyboard: [
      [{ text: '🔙 Back', callback_data: 'back_main' }]
    ]
  }
};

const cancelKeyboard = {
  reply_markup: {
    inline_keyboard: [
      [{ text: '❌ Cancel', callback_data: 'cancel' }]
    ]
  }
};

function webhookListKeyboard(webhooks, page = 0, perPage = 5) {
  const start = page * perPage;
  const end = start + perPage;
  const pageWebhooks = webhooks.slice(start, end);
  const totalPages = Math.ceil(webhooks.length / perPage);

  const keyboard = [];
  
  pageWebhooks.forEach(w => {
    const status = w.active ? '✅' : '❌';
    keyboard.push([{ text: `${status} ${w.name}`, callback_data: `wh_show_${w.id}` }]);
  });

  const navRow = [];
  if (page > 0) navRow.push({ text: '◀ Prev', callback_data: `wh_page_${page - 1}` });
  if (page < totalPages - 1) navRow.push({ text: 'Next ▶', callback_data: `wh_page_${page + 1}` });
  if (navRow.length > 0) keyboard.push(navRow);

  keyboard.push([{ text: '🔙 Back', callback_data: 'back_main' }]);

  return { reply_markup: { inline_keyboard: keyboard } };
}

function webhookItemKeyboard(webhook) {
  const keyboard = [];
  
  const toggleText = webhook.active ? '❌ Disable' : '✅ Enable';
  keyboard.push([{ text: toggleText, callback_data: `wh_toggle_${webhook.id}` }]);
  keyboard.push([{ text: '🗑️ Delete', callback_data: `wh_delete_${webhook.id}` }]);
  keyboard.push([{ text: '🔙 Back', callback_data: 'manage_webhooks' }]);

  return { reply_markup: { inline_keyboard: keyboard } };
}

function sendOptionKeyboard(webhooks) {
  const activeWebhooks = webhooks.filter(w => w.active);
  const keyboard = [];

  if (activeWebhooks.length > 0) {
    keyboard.push([{ text: '📤 Send to ALL', callback_data: 'send_all' }]);
    
    if (activeWebhooks.length <= 10) {
      activeWebhooks.forEach(w => {
        keyboard.push([{ text: `☑️ ${w.name}`, callback_data: `send_select_${w.id}` }]);
      });
      keyboard.push([{ text: '📤 Send Selected', callback_data: 'send_selected' }]);
    }
  }

  keyboard.push([{ text: '🔙 Back', callback_data: 'back_main' }]);

  return { reply_markup: { inline_keyboard: keyboard } };
}

function autoSenderKeyboard(running, delay = 1000, message = '', customName = '', customAvatar = '') {
  const keyboard = [];

  if (!running) {
    keyboard.push([{ text: '▶️ Start Auto', callback_data: 'auto_start' }]);
  } else {
    keyboard.push([{ text: '⏹️ Stop Auto', callback_data: 'auto_stop' }]);
  }

  const msgText = message ? (message.length > 15 ? message.substring(0, 15) + '...' : message) : '📝 Set Message';
  keyboard.push([{ text: msgText, callback_data: 'auto_set_message' }]);

  const nameText = customName ? customName.substring(0, 15) : '👤 Set Name';
  keyboard.push([{ text: nameText, callback_data: 'auto_set_name' }]);

  const avatarText = customAvatar ? '✅ Avatar Set' : '🖼️ Set Avatar';
  keyboard.push([{ text: avatarText, callback_data: 'auto_set_avatar' }]);

  keyboard.push([{ text: `⏱️ ${delay}ms`, callback_data: 'auto_set_delay' }]);
  keyboard.push([{ text: '🔙 Back', callback_data: 'back_main' }]);

  return { reply_markup: { inline_keyboard: keyboard } };
}

function settingsKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: '🛑 Stop All Auto', callback_data: 'settings_stop_auto' }],
        [{ text: '🗑️ Reset My Data', callback_data: 'settings_reset' }],
        [{ text: '📤 Export Webhooks', callback_data: 'settings_export' }],
        [{ text: '📥 Import Webhooks', callback_data: 'settings_import' }],
        [{ text: '🔙 Back', callback_data: 'back_main' }]
      ]
    }
  };
}

function confirmKeyboard(action) {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: '✅ Confirm', callback_data: `confirm_${action}` }],
        [{ text: '❌ Cancel', callback_data: 'cancel' }]
      ]
    }
  };
}

function autoDelayKeyboard(currentDelay) {
  const delays = [
    { val: 5, label: '⚡ 5ms (200/s)' },
    { val: 10, label: '⚡ 10ms (100/s)' },
    { val: 50, label: '50ms (20/s)' },
    { val: 100, label: '100ms (10/s)' },
    { val: 250, label: '250ms (4/s)' },
    { val: 500, label: '500ms (2/s)' },
    { val: 1000, label: '1000ms (1/s)' }
  ];
  const keyboard = [];
  
  for (let i = 0; i < delays.length; i += 2) {
    const row = [];
    const d1 = delays[i];
    const d2 = delays[i + 1];
    row.push({ text: d1.label, callback_data: `auto_delay_${d1.val}` });
    if (d2) {
      row.push({ text: d2.label, callback_data: `auto_delay_${d2.val}` });
    }
    keyboard.push(row);
  }
  
  keyboard.push([{ text: '🔙 Back', callback_data: 'auto_sender' }]);
  
  return { reply_markup: { inline_keyboard: keyboard } };
}

module.exports = {
  mainMenuKeyboard,
  backKeyboard,
  cancelKeyboard,
  webhookListKeyboard,
  webhookItemKeyboard,
  sendOptionKeyboard,
  autoSenderKeyboard,
  settingsKeyboard,
  confirmKeyboard,
  autoDelayKeyboard
};