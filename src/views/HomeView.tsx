import type { ShoppingList, ViewName } from '../types/shopping';
import { monthKey } from '../utils/format';

interface HomeViewProps {
  lists: ShoppingList[];
  userName?: string;
  onNavigate: (view: ViewName) => void;
}

export function HomeView({ lists, userName, onNavigate }: HomeViewProps) {
  const totalLists = lists.length;
  const totalMonths = new Set(lists.map((list) => monthKey(list.criada))).size;
  const firstName = userName?.trim().split(/\s+/)[0] || '';

  const summaryText = totalLists
    ? `${totalLists} ${totalLists === 1 ? 'lista' : 'listas'} em ${totalMonths} ${
        totalMonths === 1 ? 'mês' : 'meses'
      }`
    : 'Nenhuma lista criada ainda';

  return (
    <section className="home">
      <header className="home-header">
        <span className="home-eyebrow">
          {firstName ? `Ambiente de ${firstName}` : 'Compras mensais'}
        </span>
        <h1>Lista de compras</h1>
        <p className="home-subtitle">
          Envie uma lista para a IA organizar ou abra uma que você já fez.
        </p>
      </header>

      <hr className="home-divider" />

      <div className="home-cards">
        <button
          className="notion-card notion-card--primary"
          type="button"
          onClick={() => onNavigate('upload')}
        >
          <div className="notion-card-top">
            <span className="notion-icon" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <path d="M12 18v-6" />
                <path d="m9 15 3-3 3 3" />
              </svg>
            </span>
            <span className="notion-arrow" aria-hidden="true">
              →
            </span>
          </div>

          <div className="notion-card-body">
            <b className="notion-card-title">Enviar PDF, foto ou .txt</b>
            <span className="notion-card-desc">
              A IA lê o arquivo e monta a lista automaticamente.
            </span>
          </div>

          <div className="notion-card-footer">
            <span className="notion-pill">PDF</span>
            <span className="notion-pill">Foto</span>
            <span className="notion-pill">.txt</span>
          </div>
        </button>

        <button
          className="notion-card"
          type="button"
          onClick={() => onNavigate('listas')}
        >
          <div className="notion-card-top">
            <span className="notion-icon" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="9" y1="6" x2="20" y2="6" />
                <line x1="9" y1="12" x2="20" y2="12" />
                <line x1="9" y1="18" x2="20" y2="18" />
                <polyline points="4 6 5 7 7 5" />
                <polyline points="4 12 5 13 7 11" />
                <polyline points="4 18 5 19 7 17" />
              </svg>
            </span>
            <span className="notion-arrow" aria-hidden="true">
              →
            </span>
          </div>

          <div className="notion-card-body">
            <b className="notion-card-title">Minhas listas</b>
            <span className="notion-card-desc">{summaryText}</span>
          </div>

          <div className="notion-card-footer">
            <span className="notion-pill">Por mês</span>
          </div>
        </button>
      </div>
    </section>
  );
}
