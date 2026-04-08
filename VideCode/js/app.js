/* =========================================
   VideCode 日報文章支援AI — Application Logic
   ========================================= */

// ── State ──
const state = {
  currentStep: 0,
  totalSteps: 7,
  fields: {
    goal:        { input: '', output: '' },
    todo:        { input: '', output: '' },
    done:        { input: '', output: '' },
    notdone:     { input: '', output: '' },
    reason:      { input: '', output: '' },
    achievement: { input: '', output: '' },
    reflection:  { input: '', output: '' },
  },
  settings: {
    provider: 'gemini',
    geminiModel: 'gemini-1.5-flash',
    apiKey: '',
    userName: '',
    reportDate: new Date().toISOString().slice(0, 10),
  },
};

const fieldKeys = ['goal', 'todo', 'done', 'notdone', 'reason', 'achievement', 'reflection'];
const fieldLabels = {
  goal: '今回の目標',
  todo: 'やること',
  done: '出来たこと',
  notdone: '出来なかったこと',
  reason: 'その理由',
  achievement: '達成度',
  reflection: '今回の気づき・反省・次回やること',
};

// ── DOM References ──
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ── Init ──
document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  bindEvents();
  updateProgressUI();
  setDateDefault();
});

function setDateDefault() {
  const dateInput = $('#report-date');
  if (dateInput && !state.settings.reportDate) {
    state.settings.reportDate = new Date().toISOString().slice(0, 10);
  }
  if (dateInput) {
    dateInput.value = state.settings.reportDate;
  }
}

// ── Settings Persistence ──
function loadSettings() {
  try {
    const saved = localStorage.getItem('videcode_settings');
    if (saved) {
      const parsed = JSON.parse(saved);
      Object.assign(state.settings, parsed);
      $('#api-provider').value = state.settings.provider;
      $('#gemini-model').value = state.settings.geminiModel || 'gemini-1.5-flash';
      $('#api-key').value = state.settings.apiKey;
      $('#user-name').value = state.settings.userName;
      $('#report-date').value = state.settings.reportDate;
      updateModelVisibility();
    }
    const savedFields = localStorage.getItem('videcode_fields');
    if (savedFields) {
      const parsedFields = JSON.parse(savedFields);
      Object.assign(state.fields, parsedFields);
      restoreFieldValues();
    }
  } catch (e) {
    console.warn('Settings load failed:', e);
  }
}

function saveSettings() {
  state.settings.provider = $('#api-provider').value;
  state.settings.geminiModel = $('#gemini-model').value;
  state.settings.apiKey = $('#api-key').value;
  state.settings.userName = $('#user-name').value;
  state.settings.reportDate = $('#report-date').value;
  localStorage.setItem('videcode_settings', JSON.stringify(state.settings));
}

function updateModelVisibility() {
  const provider = $('#api-provider').value;
  const modelGroup = $('#gemini-model-group');
  if (modelGroup) {
    modelGroup.style.display = provider === 'gemini' ? '' : 'none';
  }
}

function saveFields() {
  localStorage.setItem('videcode_fields', JSON.stringify(state.fields));
}

function restoreFieldValues() {
  fieldKeys.forEach(key => {
    if (key === 'achievement') {
      const val = state.fields.achievement.input;
      if (val) {
        const btn = $(`.rating-btn[data-value="${val}"]`);
        if (btn) {
          $$('.rating-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          $('#input-achievement').value = val;
        }
      }
    } else {
      const input = $(`#input-${key}`);
      if (input && state.fields[key].input) {
        input.value = state.fields[key].input;
      }
    }
    if (state.fields[key].output) {
      const outputBox = $(`#output-${key}`);
      const outputSection = outputBox?.closest('.output-section');
      if (outputBox && outputSection) {
        outputBox.textContent = state.fields[key].output;
        outputSection.hidden = false;
      }
    }
  });
}

// ── Event Bindings ──
function bindEvents() {
  // Settings modal
  $('#btn-settings').addEventListener('click', () => {
    $('#settings-modal').hidden = false;
  });
  $('#btn-close-settings').addEventListener('click', () => {
    $('#settings-modal').hidden = true;
  });
  $('#settings-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) $('#settings-modal').hidden = true;
  });
  $('#btn-save-settings').addEventListener('click', () => {
    saveSettings();
    $('#settings-modal').hidden = true;
    showToast('設定を保存しました');
  });

  // Provider change toggles model selector visibility
  $('#api-provider').addEventListener('change', () => {
    updateModelVisibility();
  });

  // Step navigation
  $$('.step-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      goToStep(parseInt(dot.dataset.step));
    });
  });

  $$('.btn-next').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.next !== undefined) {
        goToStep(parseInt(btn.dataset.next));
      }
    });
  });

  $$('.btn-prev').forEach(btn => {
    btn.addEventListener('click', () => {
      goToStep(parseInt(btn.dataset.prev));
    });
  });

  // Generate buttons
  $$('.btn-generate, .btn-regenerate').forEach(btn => {
    btn.addEventListener('click', () => {
      generateForField(btn.dataset.field);
    });
  });

  // Copy buttons
  $$('.btn-copy').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.target;
      const text = $(`#${targetId}`).textContent;
      copyToClipboard(text, btn);
    });
  });

  // Rating buttons
  $$('.rating-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.rating-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      const val = btn.dataset.value;
      $('#input-achievement').value = val;
      state.fields.achievement.input = val;
      saveFields();
    });
  });

  // Auto-save inputs on change
  $$('.field-input').forEach(input => {
    input.addEventListener('input', () => {
      const fieldKey = input.id.replace('input-', '');
      state.fields[fieldKey].input = input.value;
      saveFields();
    });
  });

  // Template show
  $('#btn-show-template').addEventListener('click', () => {
    showTemplate();
  });
  $('#btn-copy-template').addEventListener('click', () => {
    const text = $('#template-output').textContent;
    copyToClipboard(text);
  });
  $('#btn-back-to-fields').addEventListener('click', () => {
    $('#template-section').hidden = true;
    $('#fields-container').style.display = '';
    $('.progress-bar').style.display = '';
  });
}

// ── Navigation ──
function goToStep(step) {
  if (step < 0 || step >= state.totalSteps) return;
  state.currentStep = step;

  $$('.field-card').forEach((card, i) => {
    card.classList.toggle('active', i === step);
  });

  updateProgressUI();
}

function updateProgressUI() {
  const pct = (state.currentStep / (state.totalSteps - 1)) * 100;
  $('#progress-fill').style.width = `${pct}%`;

  $$('.step-dot').forEach((dot, i) => {
    dot.classList.remove('active', 'completed');
    if (i === state.currentStep) {
      dot.classList.add('active');
    } else if (i < state.currentStep) {
      dot.classList.add('completed');
    }
  });
}

// ── AI Generation ──
async function generateForField(fieldKey) {
  const btn = $(`.btn-generate[data-field="${fieldKey}"]`);
  const outputSection = $(`#output-${fieldKey}`).closest('.output-section');

  // Validate input
  let userInput;
  if (fieldKey === 'achievement') {
    userInput = $('#input-achievement').value;
    if (!userInput) {
      showToast('達成度を選択してください', 'warning');
      return;
    }
  } else {
    userInput = $(`#input-${fieldKey}`).value.trim();
    if (!userInput) {
      showToast('テキストを入力してください', 'warning');
      return;
    }
  }

  // Check API key
  if (!state.settings.apiKey) {
    showToast('APIキーを設定してください（右上の⚙️ボタン）', 'warning');
    return;
  }

  // Save input
  state.fields[fieldKey].input = userInput;
  saveFields();

  // Loading state
  btn.classList.add('loading');
  btn.innerHTML = '<span class="btn-generate-icon">⏳</span> 生成中<span class="loading-dots"></span>';

  try {
    const prompt = buildPrompt(fieldKey, userInput);
    const result = await callAI(prompt);
    state.fields[fieldKey].output = result;
    saveFields();

    $(`#output-${fieldKey}`).textContent = result;
    outputSection.hidden = false;
  } catch (err) {
    console.error('AI generation error:', err);
    showToast(`エラー: ${err.message}`, 'danger');
  } finally {
    btn.classList.remove('loading');
    btn.innerHTML = '<span class="btn-generate-icon">✨</span> AI支援で生成';
    if (fieldKey === 'achievement') {
      btn.innerHTML = '<span class="btn-generate-icon">✨</span> AI支援で補足生成';
    }
  }
}

// ── Prompt Builder ──
function buildPrompt(fieldKey, userInput) {
  // Gather context from other fields
  const ctx = {};
  fieldKeys.forEach(k => {
    const val = state.fields[k].output || state.fields[k].input;
    if (val) ctx[fieldLabels[k]] = val;
  });
  const contextStr = Object.entries(ctx)
    .filter(([label]) => label !== fieldLabels[fieldKey])
    .map(([label, val]) => `【${label}】\n${val}`)
    .join('\n\n');

  const contextBlock = contextStr
    ? `\n\n参考情報（他のフィールドの入力内容）:\n${contextStr}`
    : '';

  const achievementLabels = {
    '1': '未着手/未達成',
    '2': 'やや不足',
    '3': '半分達成',
    '4': 'ほぼ達成',
    '5': '完全達成',
  };

  const prompts = {
    goal: `あなたは日報作成を支援するAIアシスタントです。
以下のユーザーのメモ・キーワードから、「今回の目標」としてふさわしい文章を生成してください。

ルール:
- 動詞で終わる目標文にする（〜する、〜させる、〜を完了する）
- 具体的かつ計測可能な表現を推奨する
- 1〜2文程度に収める
- 余計な前置きや説明は不要。生成されたテキストのみ出力してください

ユーザーの入力: ${userInput}${contextBlock}`,

    todo: `あなたは日報作成を支援するAIアシスタントです。
以下のユーザーのメモ・キーワードから、「やること」として具体的なタスクリストを生成してください。

ルール:
- 箇条書き形式で出力（各行「・」で始める）
- 各項目はアクション動詞（〜する、〜を行う）で終わる
- タスクの粒度が大きい場合はサブタスクに分割する
- 余計な前置きや説明は不要。箇条書きのみ出力してください

ユーザーの入力: ${userInput}${contextBlock}`,

    done: `あなたは日報作成を支援するAIアシスタントです。
以下のユーザーのメモ・キーワードから、「出来たこと」を記述してください。

ルール:
- 箇条書き形式で出力（各行「・」で始める）
- 過去形で記述（〜した、〜を完了した）
- 可能な限り定量的な表現を含める（数値、個数、割合）
- 成果が明確に伝わる具体的な文にする
- 余計な前置きや説明は不要。箇条書きのみ出力してください

ユーザーの入力: ${userInput}${contextBlock}`,

    notdone: `あなたは日報作成を支援するAIアシスタントです。
以下のユーザーのメモ・キーワードから、「出来なかったこと」を記述してください。

ルール:
- 事実ベースの客観的な記述にする
- 否定的すぎない中立的な表現を使用する
- 「やること」との対応関係が分かるように記述する
- 箇条書き形式で出力（各行「・」で始める）
- 余計な前置きや説明は不要。生成テキストのみ出力してください

ユーザーの入力: ${userInput}${contextBlock}`,

    reason: `あなたは日報作成を支援するAIアシスタントです。
以下のユーザーのメモ・キーワードから、「出来なかった理由」を構造的に記述してください。

ルール:
- 原因を構造化して記述する（技術的要因/時間的要因/知識不足/外部要因 など）
- 言い訳にならない客観的な分析を心がける
- 「出来なかったこと」との因果関係を明示する
- 余計な前置きや説明は不要。生成テキストのみ出力してください

ユーザーの入力: ${userInput}${contextBlock}`,

    achievement: `あなたは日報作成を支援するAIアシスタントです。
ユーザーは達成度として5段階中「${userInput}（${achievementLabels[userInput] || ''}）」を選択しました。
他のフィールドの内容を踏まえて、この達成度の根拠となる補足説明を生成してください。

ルール:
- 「${userInput}（${achievementLabels[userInput] || ''}）」という評価に合った簡潔な補足説明を書く
- 具体的な根拠（完了タスク数、達成内容）を含める
- 1〜2文程度に収める
- 出力形式: 「${userInput}（${achievementLabels[userInput] || ''}）— [補足説明]」
- 余計な前置きや説明は不要。生成テキストのみ出力してください
${contextBlock}`,

    reflection: `あなたは日報作成を支援するAIアシスタントです。
以下のユーザーのメモ・キーワードから、「今回の気づき・反省・次回やること」を3セクションに構造化して記述してください。

ルール:
- 以下の3セクションに分けて記述する:
  【気づき】学びや発見を記述
  【反省】改善点を建設的に記述
  【次回やること】具体的なアクションアイテムを箇条書きで記述
- 各セクションのヘッダーは【】で囲む
- 次回やることは箇条書き（「・」で始める）にする
- 余計な前置きや説明は不要。構造化テキストのみ出力してください

ユーザーの入力: ${userInput}${contextBlock}`,
  };

  return prompts[fieldKey];
}

// ── AI API Call ──
async function callAI(prompt) {
  const { provider, apiKey } = state.settings;

  if (provider === 'gemini') {
    return await callGemini(prompt, apiKey);
  } else if (provider === 'openai') {
    return await callOpenAI(prompt, apiKey);
  }
  throw new Error('不明なプロバイダーです');
}

async function callGemini(prompt, apiKey) {
  const model = state.settings.geminiModel || 'gemini-1.5-flash';

  // Try v1beta first, fallback to v1 if location error
  const apiVersions = ['v1beta', 'v1'];
  let lastError = null;

  for (const apiVersion of apiVersions) {
    const url = `https://generativelanguage.googleapis.com/${apiVersion}/models/${model}:generateContent?key=${apiKey}`;
    const body = {
      contents: [{
        parts: [{ text: prompt }]
      }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1024,
      },
    };

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.error?.message || '';

        // If location not supported, try next API version
        if (errMsg.toLowerCase().includes('location') || errMsg.toLowerCase().includes('not supported') || errMsg.toLowerCase().includes('not available')) {
          lastError = new Error(`${errMsg}（${apiVersion}/${model}）`);
          continue;
        }
        throw new Error(errMsg || `API Error: ${res.status}`);
      }

      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('AIからの応答が空でした');
      return text.trim();
    } catch (fetchErr) {
      if (fetchErr.message.toLowerCase().includes('location') || fetchErr.message.toLowerCase().includes('not supported')) {
        lastError = fetchErr;
        continue;
      }
      throw fetchErr;
    }
  }

  // All API versions failed — throw with guidance
  throw new Error(
    `${lastError?.message || 'Location not supported'}\n` +
    '→ 設定画面でモデルを「Gemini 1.5 Flash」または「Gemini Pro」に変更してください'
  );
}

async function callOpenAI(prompt, apiKey) {
  const url = 'https://api.openai.com/v1/chat/completions';
  const body = {
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: 'あなたは日報作成を支援するAIアシスタントです。' },
      { role: 'user', content: prompt },
    ],
    temperature: 0.7,
    max_tokens: 1024,
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error?.message || `API Error: ${res.status}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('AIからの応答が空でした');
  return text.trim();
}

// ── Template Output ──
function showTemplate() {
  const date = state.settings.reportDate || new Date().toISOString().slice(0, 10);
  const name = state.settings.userName || '（未設定）';

  const achievementLabels = {
    '1': '未着手/未達成',
    '2': 'やや不足',
    '3': '半分達成',
    '4': 'ほぼ達成',
    '5': '完全達成',
  };

  const getOutput = (key) => {
    return state.fields[key].output || state.fields[key].input || '（未入力）';
  };

  const achievementInput = state.fields.achievement.input;
  const achievementText = state.fields.achievement.output
    || (achievementInput ? `${achievementInput}（${achievementLabels[achievementInput] || ''}）` : '（未入力）');

  const template = `===== 日報テンプレート =====
日付: ${date}
名前: ${name}

【今回の目標】
${getOutput('goal')}

【やること】
${getOutput('todo')}

【出来たこと】
${getOutput('done')}

【出来なかったこと】
${getOutput('notdone')}

【その理由】
${getOutput('reason')}

【達成度】
${achievementText}

【今回の気づき・反省・次回やること】
${getOutput('reflection')}
===========================`;

  $('#template-output').textContent = template;
  $('#template-section').hidden = false;
  $('#fields-container').style.display = 'none';
  $('.progress-bar').style.display = 'none';

  // Scroll to top
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Utilities ──
function copyToClipboard(text, btn) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('コピーしました！');
    if (btn) {
      btn.classList.add('copied');
      setTimeout(() => btn.classList.remove('copied'), 2000);
    }
  }).catch(() => {
    showToast('コピーに失敗しました', 'danger');
  });
}

function showToast(message, type = 'success') {
  const toast = $('#toast');
  const msgEl = $('#toast-message');
  msgEl.textContent = message;
  toast.hidden = false;

  if (type === 'warning') {
    toast.style.background = 'var(--warning)';
  } else if (type === 'danger') {
    toast.style.background = 'var(--danger)';
  } else {
    toast.style.background = 'var(--success)';
  }

  // Force reflow
  toast.offsetHeight;
  toast.classList.add('show');

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => { toast.hidden = true; }, 300);
  }, 2500);
}
