import { TablePagination as SharedTablePagination } from '@cloudiful/ui/table'
import { useTranslation } from 'react-i18next'
import { PAGE_SIZE } from '@/utils/pagination'

interface TablePaginationProps {
  page: number
  totalPages: number
  pageSize?: number
  onPageChange: (page: number) => void
}

export function TablePagination({
  page,
  totalPages,
  pageSize = PAGE_SIZE,
  onPageChange,
}: TablePaginationProps) {
  const { t } = useTranslation()

  if (totalPages <= 1) return null

  return (
    <SharedTablePagination
      className="px-4 in-[[role=dialog]]:px-0"
      pageIndex={page - 1}
      pageCount={totalPages}
      pageSize={pageSize}
      onPageChange={(index) => onPageChange(index + 1)}
      label={t('shared.paginationLabel')}
      labels={{
        previous: t('shared.paginationPrev'),
        next: t('shared.paginationNext'),
        pageSize: t('shared.paginationSize'),
        page: (page, totalPages) =>
          t('shared.pagination', { page, totalPages }),
        goToPage: (page) => t('shared.paginationGoTo', { page }),
      }}
    />
  )
}
