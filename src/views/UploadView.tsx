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
    <section>
      <button className="btn ghost back" type="button" onClick={onBackHome}>
        ← Início
      </button>
      <h1>Enviar sua lista</h1>
      <p className="src">
        A IA lê um PDF, uma foto ou um arquivo .txt e separa nome, marca, quantidade e
        valor de cada item.
      </p>

      <ApiKeyConfig onKeyChanged={() => setErrorMessage(null)} />

      {!busyMessage ? (
        <div>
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
            <b>Escolher arquivo</b>
            <span>ou arraste para cá. Aceita PDF, foto da lista (JPG ou PNG) e .txt.</span>
          </label>
        </div>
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
          className="btn ghost"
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
