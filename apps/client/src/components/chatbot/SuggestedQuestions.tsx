interface SuggestedQuestionsProps {
  onSelect: (question: string) => void;
  disabled?: boolean;
}

const SUGGESTED_QUESTIONS = [
  'Who is Choyon Dhor?',
  'Tell me about his projects.',
  'What are his technical skills?',
  'Tell me about ROOFTOP REBELS.',
  'What are his career interests?'
];

export function SuggestedQuestions({ onSelect, disabled }: SuggestedQuestionsProps) {
  return (
    <div className="chatbot-suggestions" aria-label="Suggested questions">
      <span className="chatbot-suggestions__label">Suggested questions</span>
      <div className="chatbot-suggestions__list">
        {SUGGESTED_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            className="chatbot-suggestion-chip"
            onClick={() => onSelect(question)}
            disabled={disabled}
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  );
}
