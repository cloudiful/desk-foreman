import { useTranslation } from 'react-i18next'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SUPPORTED_LOCALES, setLocale, type Locale } from '@/i18n'

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  return (
    <div className="max-w-lg space-y-6">
      <div className="flex items-center justify-between gap-4">
        <span id="language-label" className="text-sm font-medium">
          {t('shell.language')}
        </span>
        <Select
          value={i18n.language}
          onValueChange={(value) => setLocale(value as Locale)}
        >
          <SelectTrigger aria-labelledby="language-label" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SUPPORTED_LOCALES.map((locale) => (
              <SelectItem key={locale} value={locale}>
                {t(`shell.languages.${locale === 'en-US' ? 'enUS' : 'zhCN'}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
