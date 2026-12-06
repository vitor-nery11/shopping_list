import { useState } from 'react';
import {
  getSavedApiKey,
  isApiKeyFromEnv,
  resolveGeminiApiKey,
  saveApiKey,
} from '../services/storage';

interface ApiKeyConfigProps {
  onKeyChanged?: () => void;
}

export function ApiKeyConfig({ onKeyChanged }: ApiKeyConfigProps) {
  const fromEnv = isApiKeyFromEnv();
  const [hasKey, setHasKey] = useState<boolean>(() => Boolean(resolveGeminiApiKey()));
  const [expanded, setExpanded] = useState<boolean>(() => !resolveGeminiApiKey());
  const [inputKey, setInputKey] = useState<string>(() => getSavedApiKey());

  if (fromEnv) {
    return (
      <div className="api-box">
        <div className="api-head">
          <span className="api-status">
            <span className="api-dot ok" aria-hidden="true" />
            API do Gemini conectada via arquivo <code>.env</code>
          </span>
        </div>
      </div>
    );
  }

  const handleSave = () => {
    saveApiKey(inputKey);
    const active = Boolean(resolveGeminiApiKey());
    setHasKey(active);
    if (active) setExpanded(false);
    onKeyChanged?.();
  };

  const handleClear = () => {
    setInputKey('');
    saveApiKey('');
    setHasKey(false);
    setExpanded(true);
    onKeyChanged?.();
  };

  return (
    <div className="api-box">
      <div className="api-head">
        <span className="api-status">
          <span className={`api-dot ${hasKey ? 'ok' : ''}`} aria-hidden="true" />
          {hasKey
            ? 'Chave da API do Gemini configurada'
            : 'Chave da API do Gemini necessária para leitura por IA'}
        </span>
        <button
          type="button"
          className="btn ghost"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? 'Ocultar' : 'Configurar'}
        </button>
      </div>

      {expanded && (
        <div className="api-form">
          <input
            type="password"
            value={inputKey}
            onChange={(e) => setInputKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSave();
            }}
            placeholder="Cole sua chave AIza... do Google AI Studio"
            aria-label="Chave da API do Gemini"
            autoComplete="off"
          />
          <p className="api-hint">
            Salva apenas no seu navegador (ou defina <code>VITE_GEMINI_API_KEY</code> no{' '}
            <code>.env</code>).
          </p>
          <div className="api-actions">
            <button type="button" className="btn" onClick={handleSave}>
              Salvar chave
            </button>
            {hasKey && (
              <button type="button" className="btn ghost" onClick={handleClear}>
                Remover
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
