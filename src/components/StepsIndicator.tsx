import type { ViewName } from '../types/shopping';

interface StepsIndicatorProps {
  currentView: ViewName;
}

const STEPS: Array<{ view: ViewName; label: string }> = [
  { view: 'upload', label: 'Enviar PDF' },
  { view: 'review', label: 'Revisar' },
  { view: 'list', label: 'Lista' },
];

export function StepsIndicator({ currentView }: StepsIndicatorProps) {
  const showSteps =
    currentView === 'upload' || currentView === 'review' || currentView === 'list';

  if (!showSteps) return null;

  return (
    <ol className="steps" aria-label="Etapas">
      {STEPS.map((step) => (
        <li key={step.view} className={currentView === step.view ? 'on' : ''}>
          {step.label}
        </li>
      ))}
    </ol>
  );
}
