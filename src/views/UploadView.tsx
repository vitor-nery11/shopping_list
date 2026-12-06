import { useRef, useState, type DragEvent } from 'react';
import { ApiKeyConfig } from '../components/ApiKeyConfig';
import { ScanAnimation } from '../components/ScanAnimation';
import { createBlankDraftItem, createDemoDraftItems } from '../constants/shopping';
import {
  analyzeShoppingFile,
  getFriendlyErrorMessage,
} from '../services/geminiService';
import type { DraftItem } from '../types/shopping';

interface UploadViewProps {
  onBackHome: () => void;
  onExtracted: (items: DraftItem[], sourceName: string) => void;
}

export function UploadView({ onBackHome, onExtracted }: UploadViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFile = async (file: File | undefined | null) => {
    if (!file) return;

    setErrorMessage(null);
    setBusyMessage('Lendo o conteúdo…');

    try {
      const items = await analyzeShoppingFile(file, {
        onStatus: (status) => setBusyMessage(status),
      });
      setBusyMessage(null);
      onExtracted(items, file.name);
    } catch (err) {
      console.error(err);
      setBusyMessage(null);
      setErrorMessage(getFriendlyErrorMessage(err));
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDragOver = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0];
    void handleFile(droppedFile);
  };

  return (
    <section className="page-section">
      <button className="btn ghost back" type="button" onClick={onBackHome}>
        ← Início
      </button>

      <header className="page-header">
        <span className="home-eyebrow">Leitura por IA</span>
        <h1>Enviar sua lista</h1>
        <p className="src">
          A IA lê um PDF, uma foto ou um arquivo .txt e separa nome, marca, quantidade e
          valor de cada item.
        </p>
      </header>

      <hr className="page-divider" />

      <ApiKeyConfig onKeyChanged={() => setErrorMessage(null)} />

      {!busyMessage ? (
        <label
          className={`drop ${isDragging ? 'over' : ''}`}
          onDragEnter={handleDragOver}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf,text/plain,.txt,.md,image/*"
            disabled={Boolean(busyMessage)}
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <span className="drop-icon" aria-hidden="true">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </span>
          <b>Escolher arquivo</b>
          <span>ou arraste para cá para iniciar a leitura.</span>
          <div className="drop-pills" aria-hidden="true">
            <span className="notion-pill">PDF</span>
            <span className="notion-pill">JPG / PNG</span>
            <span className="notion-pill">.txt</span>
          </div>
        </label>
      ) : (
        <ScanAnimation message={busyMessage} />
      )}

      {errorMessage && (
        <div className="msg" role="status">
          {errorMessage}
        </div>
      )}

      <div className="alts">
        <button
          className="btn line"
          type="button"
          disabled={Boolean(busyMessage)}
          onClick={() => onExtracted(createDemoDraftItems(), 'lista-exemplo.pdf')}
        >
          Testar com lista de exemplo
        </button>
        <button
          className="btn ghost"
          type="button"
          disabled={Boolean(busyMessage)}
          onClick={() => onExtracted([createBlankDraftItem()], 'lista em branco')}
        >
          Começar lista em branco
        </button>
      </div>
    </section>
  );
}
