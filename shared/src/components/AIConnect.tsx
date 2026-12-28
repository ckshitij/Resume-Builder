import { useState } from 'react';
import { verifyClaudeKey } from '../ai/claude';
import { listModels } from '../ai/openaiCompatible';
import {
  type AIConnection, CLAUDE_MODEL, normalizeBaseUrl, type ProviderId, PROVIDERS,
} from '../ai/providers';
import { FreeSignIn } from './FreeSignIn';

const MIN_PASSPHRASE = 12;

interface Props {
  /** passphrase is null when the key should be forgotten once the browser closes. */
  onConnect: (connection: AIConnection, passphrase: string | null) => Promise<void>;
  /** Opens the free AI's sign-in. Without it only the user's own key is offered. */
  onFreeSignIn?: () => Promise<AIConnection>;
  /** Opens the form for the user's own key straight away. */
  ownKeyFirst?: boolean;
}

export function AIConnect({ onConnect, onFreeSignIn, ownKeyFirst = false }: Props) {
  const [provider, setProvider] = useState<ProviderId>('anthropic');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  /** Set once the key has been checked; the user then picks a model. */
  const [models, setModels] = useState<string[] | null>(null);
  const [remember, setRemember] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { company, keyUrl } = PROVIDERS[provider];
  const custom = provider === 'custom';

  /** Any change to the service or key means it has to be checked again. */
  const reset = () => {
    setModels(null);
    setModel('');
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setError(null);
    try {
      const connection: AIConnection = {
        provider,
        apiKey: apiKey.trim(),
        model: model.trim(),
        baseUrl: custom ? normalizeBaseUrl(baseUrl) : PROVIDERS[provider].baseUrl,
      };
      if (provider === 'anthropic') {
        await verifyClaudeKey(connection.apiKey);
        await onConnect({ ...connection, model: CLAUDE_MODEL }, remember ? passphrase : null);
      } else if (models === null) {
        setModels(await listModels(connection));
      } else {
        await onConnect(connection, remember ? passphrase : null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect');
    } finally {
      setChecking(false);
    }
  };

  const ready = (models === null
    ? (custom ? baseUrl.trim() : apiKey.trim())
    : model.trim()) && (!remember || passphrase.length >= MIN_PASSPHRASE);

  return (
    <>
      {!ownKeyFirst && (
        <div className="ai-block free-ai">
          <h3>AI assistant (optional)</h3>
          <p className="panel-hint">
            Improves your resume, answers questions about it, and builds versions for specific jobs. Everything else in the app works without it.
          </p>
          {onFreeSignIn && <FreeSignIn onSignIn={onFreeSignIn} onConnect={onConnect} />}
        </div>
      )}
      <details className="ai-block" open={!onFreeSignIn || ownKeyFirst}>
        <summary>Use your own AI key instead</summary>
        <form onSubmit={submit}>
          <p className="panel-hint">For stronger results. The service you choose bills you for usage.</p>
          <fieldset className="ai-fields" disabled={checking}>
            <label className="ai-field">
              AI service
              <select value={provider} onChange={(e) => {
                setProvider(e.target.value as ProviderId);
                setApiKey('');
                reset();
              }}>
                {Object.entries(PROVIDERS).filter(([id]) => id !== 'free').map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {custom && (
              <label className="ai-field">
                API address
                <input
                  value={baseUrl}
                  onChange={(e) => { setBaseUrl(e.target.value); reset(); }}
                  placeholder="https://api.example.com/v1"
                />
              </label>
            )}
            <label className="ai-field">
              {custom ? 'API key (if the service needs one)' : 'API key'}
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(e) => { setApiKey(e.target.value); reset(); }}
              />
            </label>
            {models !== null && (
              <label className="ai-field">
                Model
                <input
                  autoFocus
                  list="ai-models"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={models.length ? `Choose or type one of ${models.length} models` : 'Type the model name'}
                />
                <datalist id="ai-models">{models.map((id) => <option key={id} value={id} />)}</datalist>
              </label>
            )}
            <label className="ai-remember">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              Remember the key on this device
            </label>
            {remember && (
              <label className="ai-field">
                Passphrase (at least {MIN_PASSPHRASE} characters)
                <input
                  type="password"
                  autoComplete="off"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                />
              </label>
            )}
          </fieldset>
          {error && <p className="ai-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary btn-sm" disabled={!ready || checking}>
            {checking ? 'Checking…' : provider === 'anthropic' || models !== null ? 'Connect' : 'Check and choose model'}
          </button>
          {keyUrl && (
            <p className="panel-hint">
              <a href={keyUrl} target="_blank" rel="noopener noreferrer">Get a key from {company}</a>
            </p>
          )}
          <p className="panel-hint">
            {remember
              ? 'The key is encrypted with your passphrase, which is never stored. You enter it once each time you start Chrome.'
              : 'The key is kept in memory and forgotten when Chrome closes.'}{' '}
            It is sent only to {company || 'the address you enter'}. Use a key with a spend limit.
          </p>
        </form>
      </details>
    </>
  );
}
