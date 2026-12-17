import { Search, X } from 'lucide-react';
import { useRef } from 'react';
import { t } from '../i18n';

export function CatalogSearch({
  label,
  value,
  onChange,
  onResult,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onResult: (activate: boolean) => void;
  disabled?: boolean;
}) {
  const field = useRef<HTMLInputElement>(null);
  function clear() {
    onChange('');
    field.current?.focus({ preventScroll: true });
  }
  return (
    <div className="catalog-filter catalog-search">
      <Search size={15} aria-hidden="true" />
      <input
        ref={field}
        aria-label={label}
        placeholder={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.nativeEvent.isComposing ||
            event.keyCode === 229 ||
            event.altKey ||
            event.metaKey ||
            event.ctrlKey
          )
            return;
          if (event.key === 'Escape' && value) clear();
          else if (event.key === 'ArrowDown' || event.key === 'Enter')
            onResult(event.key === 'Enter');
          else return;
          event.preventDefault();
          event.stopPropagation();
        }}
      />
      {value && (
        <button
          type="button"
          className="icon-button catalog-clear"
          aria-label={t('Effacer la recherche')}
          disabled={disabled}
          onClick={clear}
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
