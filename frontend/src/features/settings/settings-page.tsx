import { useTranslation } from 'react-i18next'
import { SettingsSection, FormField } from '@cloudiful/ui/form'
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
      <SettingsSection>
        <FormField layout="row" htmlFor="language" label={t('shell.language')}>
          <Select
            value={i18n.language}
            onValueChange={(value) => setLocale(value as Locale)}
          >
            <SelectTrigger
              id="language"
              aria-label={t('shell.language')}
              className="w-full max-w-48"
            >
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
        </FormField>
      </SettingsSection>
    </div>
  )
}
