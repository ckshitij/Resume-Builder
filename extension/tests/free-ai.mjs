// Checks the free AI sign-in and what is sent, with OpenRouter replaced. Run `npm run build` first.
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const free = (id, price = '0') => ({
  id, context_length: 128000, supported_parameters: ['structured_outputs'], pricing: { prompt: price, completion: price },
});

const context = await chromium.launchPersistentContext('', {
  channel: 'chromium', headless: true,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
try {
  let exchange;
  let chat;
  await context.route('https://openrouter.ai/**', (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const reply = (json) => route.fulfill({ json, headers });
    if (pathname.endsWith('/auth/keys')) {
      exchange = request.postDataJSON();
      return reply({ key: 'test-key' });
    }
    if (pathname.endsWith('/models')) return reply({ data: [free('a/one:free'), free('b/charged:free', '0.1'), free('c/paid', '0.1')] });
    if (pathname.endsWith('/key')) return reply({ data: { free_model_daily_requests: { remaining: 50, limit: 50 } } });
    chat = request.postDataJSON();
    const content = JSON.stringify({ reply: 'A free answer.', draft: null, gaps: [] });
    const events = [{ delta: { content } }, { delta: {}, finish_reason: 'stop' }]
      .map((choice) => `data: ${JSON.stringify({ choices: [choice] })}\n\n`).join('');
    return route.fulfill({ body: `${events}data: [DONE]\n\n`, headers: { ...headers, 'content-type': 'text/event-stream' } });
  });

  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html`);
  await page.getByRole('tab', { name: 'AI', exact: true }).click();

  const signIn = async (forged) => {
    await page.evaluate((forge) => {
      chrome.identity.launchWebAuthFlow = async ({ url }) => {
        window.authUrl = url;
        const { searchParams } = new URL(url);
        return `${searchParams.get('callback_url')}?code=test-code&state=${forge ? 'forged' : searchParams.get('state')}`;
      };
    }, forged);
    await page.getByRole('button', { name: 'Turn on free AI' }).click();
  };

  await signIn(true);
  await page.getByText('Sign-in was not completed').waitFor();
  assert.equal(exchange, undefined, 'a reply with the wrong state must not be used');

  await signIn(false);
  await page.getByText('50 of 50 free requests left today').waitFor();
  const authUrl = await page.evaluate(() => window.authUrl);
  const challenge = createHash('sha256').update(exchange.code_verifier).digest('base64url');
  assert.equal(new URL(authUrl).searchParams.get('code_challenge'), challenge);
  assert(!authUrl.includes(exchange.code_verifier), 'the verifier must not be in the address');
  const stored = await page.evaluate(async () => JSON.stringify([await chrome.storage.local.get(), await chrome.storage.session.get()]));
  assert(!stored.includes('test-key'), 'the key must be saved encrypted');

  const box = page.getByLabel('Message the assistant');
  await box.fill('Hello');
  await box.press('Enter');
  await page.getByText('A free answer.').waitFor();
  assert.equal(chat.model, 'a/one:free', 'only free models may be requested');
  assert.deepEqual(chat.reasoning, { enabled: false }, 'thinking makes free models very slow');
  assert.equal(chat.provider.data_collection, 'deny');
  const sent = JSON.stringify(chat.messages);
  assert(!sent.includes('jane.doe@') && !sent.includes('Jane Doe'), 'contact details must not be sent');
  console.log('ok   free AI');
} finally {
  await context.close();
}
